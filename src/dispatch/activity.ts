// The build-turn activity probes: the evidence, beyond process output, that a provider is still working. Each probe is sampled once per
// poll round by the watchdog in `src/util/exec.ts`. They are read-only: git is run with `--no-optional-locks`, session logs are only
// stat'ed (never read), and the process table is a snapshot. Output alone is not enough because Claude Code's JSON output mode prints only
// at the end, and a silent provider waiting on a long test suite is working, not stalled.

import { createHash } from "node:crypto";
import { readdir, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import type { ProviderId } from "../domain/run.ts";
import { runProcess, trustTrackedPids } from "../util/exec.ts";
import type { ActivityProbe, ProbeSample } from "../util/exec.ts";
import { descendantsOf, listProcessTable } from "../util/process-tree.ts";

/** What the default probes need to know about one build turn. */
export interface ActivityProbeInput {
  readonly provider: ProviderId;
  readonly repoDir: string;
  readonly cwd: string;
  /** The turn's merged spawn environment (session-log locations are resolved from it). */
  readonly env: Readonly<Record<string, string>>;
  readonly now?: () => number;
  readonly homeDir?: string;
  /** The turn's caller-chosen provider session id, when it has one; narrows Claude Code's session-log watch to that session's file and its subagent logs. */
  readonly sessionId?: string;
}

const GIT_TIMEOUT_MS = 10_000;
const MAX_TRACKED_FILES = 2000;
const MAX_LOG_FILES = 500;
const MAX_LISTED_PIDS = 5;

function errText(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

function isEnoent(err: unknown): boolean {
  return typeof err === "object" && err !== null && (err as NodeJS.ErrnoException).code === "ENOENT";
}

/** A new commit: HEAD's oid changed. An unborn branch fingerprints as `(no commits)`. */
export function commitProbe(repoDir: string): ActivityProbe {
  return {
    kind: "commit",
    async sample(): Promise<ProbeSample> {
      const raw = await runProcess({
        command: "git",
        args: ["--no-optional-locks", "rev-parse", "--verify", "-q", "HEAD"],
        cwd: repoDir,
        timeoutMs: GIT_TIMEOUT_MS,
      });
      if (raw.exitCode === null) return { error: `git rev-parse: ${raw.stderr.trim() || (raw.timedOut ? "timed out" : "could not be started")}` };
      const oid = raw.stdout.trim();
      if (raw.exitCode !== 0) {
        if (oid === "") return { fingerprint: "(no commits)", detail: "no commits yet" };
        return { error: `git rev-parse exited ${String(raw.exitCode)}` };
      }
      return { fingerprint: oid, detail: `new commit ${oid.slice(0, 12)}` };
    },
  };
}

/**
 * A change in the path, size or mtime of a modified or untracked, non-ignored file. OSA's own `.osa/` and `node_modules/` are excluded, so
 * OSA's writes cannot keep a stalled turn alive. Capped at the first 2000 sorted paths.
 */
export function fileChangeProbe(repoDir: string): ActivityProbe {
  let previous = new Map<string, string>();
  return {
    kind: "file_change",
    async sample(): Promise<ProbeSample> {
      const raw = await runProcess({
        command: "git",
        args: ["--no-optional-locks", "ls-files", "--modified", "--others", "--exclude-standard", "-z", "--", ":(top)", ":(exclude,top).osa", ":(exclude,top)node_modules"],
        cwd: repoDir,
        timeoutMs: GIT_TIMEOUT_MS,
      });
      if (raw.exitCode !== 0 || raw.timedOut) {
        return { error: `git ls-files: ${raw.exitCode === null ? raw.stderr.trim() || "could not be started" : `exited ${String(raw.exitCode)}`}` };
      }
      const paths = [...new Set(raw.stdout.split("\0").filter((p) => p !== ""))].sort().slice(0, MAX_TRACKED_FILES);
      const current = new Map<string, string>();
      await Promise.all(
        paths.map(async (p) => {
          try {
            const s = await stat(join(repoDir, p));
            current.set(p, `${String(s.size)}\0${String(s.mtimeMs)}`);
          } catch {
            current.set(p, "gone");
          }
        }),
      );
      const hash = createHash("sha256");
      for (const p of paths) hash.update(`${p}\0${current.get(p) ?? "gone"}\n`);
      const changed: string[] = [];
      for (const p of paths) {
        if (previous.get(p) !== current.get(p)) changed.push(p);
      }
      for (const p of previous.keys()) {
        if (!current.has(p)) changed.push(p);
      }
      previous = current;
      return { fingerprint: hash.digest("hex"), detail: `files changed: ${changed.slice(0, 3).join(", ")}` };
    },
  };
}

/** One watched session-log location. */
export interface WatchTarget {
  readonly path: string;
  readonly type: "file" | "dir";
  /** Directory walk depth, default 1 (the directory's own entries). */
  readonly depth?: number;
  /** Only files whose name ends with this count. */
  readonly suffix?: string;
}

interface DirSummary {
  count: number;
  size: number;
  maxMtime: number;
}

async function walkDir(dir: string, depth: number, suffix: string | undefined, acc: DirSummary): Promise<void> {
  if (depth <= 0 || acc.count >= MAX_LOG_FILES) return;
  const entries = await readdir(dir, { withFileTypes: true });
  for (const e of entries) {
    if (acc.count >= MAX_LOG_FILES) return;
    const full = join(dir, e.name);
    if (e.isDirectory()) {
      try {
        await walkDir(full, depth - 1, suffix, acc);
      } catch (err) {
        if (!isEnoent(err)) throw err;
      }
    } else if (e.isFile() && (suffix === undefined || e.name.endsWith(suffix))) {
      try {
        const s = await stat(full);
        acc.count += 1;
        acc.size += s.size;
        acc.maxMtime = Math.max(acc.maxMtime, s.mtimeMs);
      } catch (err) {
        if (!isEnoent(err)) throw err;
      }
    }
  }
}

async function targetPart(t: WatchTarget): Promise<string> {
  try {
    if (t.type === "file") {
      const s = await stat(t.path);
      return `${String(s.size)}:${String(s.mtimeMs)}`;
    }
    const acc: DirSummary = { count: 0, size: 0, maxMtime: 0 };
    await walkDir(t.path, t.depth ?? 1, t.suffix, acc);
    return `${String(acc.count)}:${String(acc.size)}:${String(acc.maxMtime)}`;
  } catch (err) {
    if (isEnoent(err)) return "absent";
    throw err;
  }
}

/** Growth of the provider's own session log or event store: sizes and mtimes only, contents are never read. */
export function sessionLogProbe(targets: () => readonly WatchTarget[]): ActivityProbe {
  let previous: readonly string[] = [];
  let rounds = 0;
  let absentRounds = 0;
  let firstTarget: string | null = null;
  return {
    summary: () => (rounds > 0 && rounds === absentRounds && firstTarget !== null ? `no provider session log was found (${firstTarget})` : null),
    kind: "session_log",
    async sample(): Promise<ProbeSample> {
      const list = targets();
      let parts: string[];
      try {
        parts = await Promise.all(list.map((t) => targetPart(t)));
      } catch (err) {
        return { error: `session log: ${errText(err)}` };
      }
      rounds += 1;
      firstTarget ??= list[0]?.path ?? null;
      if (parts.length > 0 && parts.every((p) => p === "absent")) absentRounds += 1;
      const changedIndex = parts.findIndex((p, i) => previous[i] !== p);
      const changed = changedIndex >= 0 ? list[changedIndex]?.path ?? "" : "";
      previous = parts;
      return { fingerprint: parts.join("|"), detail: `session log grew (${changed})` };
    },
  };
}

/** Claude Code's project directory name: the absolute cwd with every non-alphanumeric character replaced by `-`. */
export function encodeClaudeProjectDir(cwd: string): string {
  return resolve(cwd).replace(/[^A-Za-z0-9]/g, "-");
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function dayDir(root: string, d: Date): string {
  return join(root, "sessions", String(d.getFullYear()), pad2(d.getMonth() + 1), pad2(d.getDate()));
}

/** Where each provider writes its session log or event store, resolved from the turn's environment. Best effort; Antigravity has none. */
export function sessionLogTargets(input: ActivityProbeInput): readonly WatchTarget[] {
  const home = input.homeDir ?? homedir();
  const env = input.env;
  switch (input.provider) {
    case "claude-code": {
      const base = env["CLAUDE_CONFIG_DIR"] || join(home, ".claude");
      const enc = encodeClaudeProjectDir(input.cwd);
      // A subagent's transcript is <session-id>/subagents/*.jsonl, one level below the session's own file. With the id known, that folder is
      // watched next to the file; without it, the project folder is walked down to those files (depth 3 from the project, 4 from `projects`).
      if (enc.length <= 200 && input.sessionId !== undefined) {
        const project = join(base, "projects", enc);
        return [
          { type: "file", path: join(project, `${input.sessionId}.jsonl`) },
          { type: "dir", path: join(project, input.sessionId, "subagents"), depth: 1, suffix: ".jsonl" },
        ];
      }
      if (enc.length <= 200) return [{ type: "dir", path: join(base, "projects", enc), depth: 3, suffix: ".jsonl" }];
      return [{ type: "dir", path: join(base, "projects"), depth: 4, suffix: ".jsonl" }];
    }
    case "opencode-cli": {
      // OpenCode keeps its data under XDG_DATA_HOME or ~/.local/share on every platform, Windows included (`opencode debug paths` on 2.1.1
      // reports C:\Users\<user>\.local\share\opencode), not under %LOCALAPPDATA%. OPENCODE_DATA overrides it.
      const data = env["OPENCODE_DATA"] || join(env["XDG_DATA_HOME"] || join(home, ".local", "share"), "opencode");
      return [
        { type: "file", path: join(data, "opencode.db") },
        { type: "file", path: join(data, "opencode.db-wal") },
        { type: "dir", path: join(data, "log"), depth: 1, suffix: ".log" },
      ];
    }
    case "codex-cli": {
      const root = env["CODEX_HOME"] || join(home, ".codex");
      const nowMs = (input.now ?? Date.now)();
      const today = new Date(nowMs);
      const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
      return [
        { type: "dir", path: dayDir(root, today), depth: 1, suffix: ".jsonl" },
        { type: "dir", path: dayDir(root, yesterday), depth: 1, suffix: ".jsonl" },
      ];
    }
    case "copilot-cli": {
      const root = env["COPILOT_HOME"] || join(home, ".copilot");
      return [
        { type: "dir", path: join(root, "session-state"), depth: 2 },
        { type: "dir", path: join(root, "logs"), depth: 1 },
      ];
    }
    case "antigravity-cli":
      return [];
    case "kiro-cli":
      // Kiro's session store location was not verified on this machine, so no session-log growth is watched; file and output activity still are.
      return [];
  }
}

/**
 * Running descendants of the provider process: a silent long command (a test suite) is work, not a stall. Through the `cmd.exe` shim the
 * provider is itself a child of `cmd.exe`, so only depth 2 and below counts there. The PIDs seen in the latest snapshot are remembered so
 * the stop can kill any that outlive the tree kill.
 */
export function processTreeProbe(list: typeof listProcessTable = listProcessTable): ActivityProbe {
  let tracked: readonly number[] = [];
  return trustTrackedPids({
    kind: "child_process",
    async sample(ctx): Promise<ProbeSample> {
      if (ctx.pid === undefined) return null;
      const snap = await list();
      if ("error" in snap) return { error: snap.error };
      const all = descendantsOf(ctx.pid, snap.rows, 1);
      tracked = all.map((d) => d.pid).filter((pid) => pid !== process.pid);
      const working = all.filter((d) => d.depth >= (ctx.viaCmdShim ? 2 : 1));
      if (working.length === 0) return null;
      const pids = working.slice(0, MAX_LISTED_PIDS).map((d) => String(d.pid)).join(", ");
      return { busy: true, detail: `${String(working.length)} running child process(es) (pids ${pids})` };
    },
    trackedPids: () => tracked,
  });
}

/** The default probes of a build turn: commits, repo file changes, the provider's session log, and running child processes. */
export function defaultActivityProbes(input: ActivityProbeInput): readonly ActivityProbe[] {
  return [commitProbe(input.repoDir), fileChangeProbe(input.repoDir), sessionLogProbe(() => sessionLogTargets(input)), processTreeProbe()];
}
