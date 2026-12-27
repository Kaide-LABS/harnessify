// Reads the person's own session records on this computer: which tools were called lately, how often a tool that is off was missed, and how large the first request
// of a session was. Only counts leave this file; nothing is sent anywhere.

import { closeSync, openSync, readSync, readdirSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { within } from "../git.ts";
import { COUNTED, LEAN, MARK } from "./list.mjs";

export const claudeFolder = (): string => process.env.CLAUDE_CONFIG_DIR || join(homedir(), ".claude");
export const DAYS = 30;
const since = (): number => Date.now() - DAYS * 86_400_000;

/** The records written to in the last days, of all projects. A folder or file that can not be read is left out. */
function files(): string[] {
  const look = (dir: string): string[] => {
    try {
      return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
        const path = join(dir, e.name);
        if (e.isDirectory()) return look(path);
        return e.isFile() && e.name.endsWith(".jsonl") && (statSync(path, { throwIfNoEntry: false })?.mtimeMs ?? 0) >= since() ? [path] : [];
      });
    } catch {
      return [];
    }
  };
  return look(join(claudeFolder(), "projects"));
}

/** The lines of a file that hold one of these texts, all lines without any. Read in pieces: a record can be larger than memory allows. */
function* lines(path: string, texts: readonly string[] = []): Generator<any> {
  const wanted = texts.map((t) => Buffer.from(t));
  let fd: number;
  try {
    fd = openSync(path, "r");
  } catch {
    return;
  }
  try {
    const piece = Buffer.allocUnsafe(1 << 22);
    let rest: Buffer[] = [];
    for (let n = 1; n > 0; ) {
      try {
        n = readSync(fd, piece);
      } catch {
        return;
      }
      const cut = n === 0 ? 0 : piece.lastIndexOf(10, n - 1) + 1; // with what came before, whole lines end here
      if (n > 0 && cut === 0) {
        rest.push(Buffer.from(piece.subarray(0, n)));
        continue;
      }
      const block = Buffer.concat([...rest, piece.subarray(0, cut)]);
      rest = [Buffer.from(piece.subarray(cut, n))];
      if (wanted.length > 0 && !wanted.some((w) => block.includes(w))) continue;
      for (let from = 0; from < block.length; ) {
        const end = block.indexOf(10, from);
        const line = block.subarray(from, end < 0 ? block.length : end);
        from += line.length + 1;
        if (line.length === 0 || (wanted.length > 0 && !wanted.some((w) => line.includes(w)))) continue;
        try {
          const record: unknown = JSON.parse(line.toString("utf8"));
          if (typeof record === "object" && record !== null) yield record;
        } catch {
          // half a line, or not a record
        }
      }
    }
  } finally {
    closeSync(fd);
  }
}

const recent = (r: any): boolean => Date.parse(r.timestamp) >= since();
const blocks = (r: any): any[] => (r.type === "assistant" && Array.isArray(r.message?.content) ? r.message.content : []);

/** Which of these tools were called in the last days, in any project, also by a helper. */
export function used(tools: readonly string[]): Set<string> {
  const found = new Set<string>();
  for (const file of files()) {
    const open = tools.filter((t) => !found.has(t));
    if (open.length === 0) break;
    for (const r of lines(file, open.map((t) => `"name":"${t}"`)))
      if (recent(r)) for (const b of blocks(r)) if (b?.type === "tool_use" && open.includes(b.name)) found.add(b.name);
  }
  return found;
}

/** The size of the first request of a session, in tokens. `lean`: our note stood before it. */
interface Start { readonly tokens: number; readonly lean: boolean }
function start(file: string, root: string): Start | null {
  let lean = false;
  const same = (cwd: string): boolean => (process.platform === "win32" ? within(root.toLowerCase(), cwd.toLowerCase()) : within(root, cwd));
  for (const r of lines(file)) {
    if (r.isSidechain === true || (typeof r.cwd === "string" && !same(r.cwd))) return null;
    if (r.type === "attachment" && r.attachment?.hookEvent === "SessionStart" && String(r.attachment.content ?? r.attachment.stdout).startsWith(MARK)) lean = true;
    const u = r.type === "assistant" ? r.message?.usage : undefined;
    const tokens = [u?.input_tokens, u?.cache_creation_input_tokens, u?.cache_read_input_tokens].reduce((n: number, x) => n + (Number.isFinite(x) ? x : 0), 0);
    if (tokens > 0) return recent(r) ? { tokens, lean } : null;
  }
  return null;
}

export interface Seen {
  /** How often Claude said that a tool is off, by tool. */
  readonly missed: ReadonlyMap<string, number>;
  /** First requests of the sessions in this folder, with lean and without. */
  readonly starts: { readonly lean: readonly number[]; readonly plain: readonly number[] };
}
export function seen(root: string): Seen {
  const missed = new Map<string, number>();
  const told = new Set<string>(); // a session that goes on in another file brings its old answers along
  const starts = { lean: [] as number[], plain: [] as number[] };
  for (const file of files()) {
    for (const r of lines(file, ["Harnessify lean has switched off"])) {
      if (!recent(r)) continue;
      for (const b of blocks(r)) {
        if (b?.type !== "text") continue;
        for (const [, tool = ""] of String(b.text).matchAll(COUNTED)) {
          const key = `${r.message.id ?? r.uuid} ${tool}`;
          if (!LEAN.includes(tool) || told.has(key)) continue;
          told.add(key);
          missed.set(tool, (missed.get(tool) ?? 0) + 1);
        }
      }
    }
    const s = /[\\/]subagents[\\/]/.test(file) ? null : start(file, root);
    if (s !== null) starts[s.lean ? "lean" : "plain"].push(s.tokens);
  }
  return { missed, starts };
}

/** The version of Claude Code that wrote the newest record, or null. Read, not asked: no program is started. */
export function version(): string | null {
  const times = files().map((f) => [f, statSync(f, { throwIfNoEntry: false })?.mtimeMs ?? 0] as const).sort((a, b) => b[1] - a[1]);
  for (const [file] of times.slice(0, 5)) for (const r of lines(file, ['"version":"'])) if (typeof r.version === "string") return r.version.slice(0, 40);
  return null;
}
