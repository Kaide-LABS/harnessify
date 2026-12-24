// SkillSpector as an optional second layer (A7). It is a program we call, never a part we load. Nothing here installs it. Its words are quoted data for the person;
// its verdict "SAFE" is never used and never shown.

import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { delimiter, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { sha256 } from "../hash.ts";
import { DEPENDENCY_FILE } from "./check.ts";
import { SCANNER_VERSION, aboveLow } from "./states.ts";
import { maskSecrets, show } from "./text.ts";
import { readTree, type Tree } from "./tree.ts";
import type { Finding, Piece, ScannerOutcome, Severity } from "./types.ts";

export const SCAN_LIMIT_MS = 120_000;
const MAX_ANSWER = 32 * 1024 * 1024;
export const NO_LOOKUP = "the dependency check was skipped (no network lookup allowed)";

/** A program with fixed first arguments (tests put a stand-in here). */
export interface Program {
  readonly file: string;
  readonly args: readonly string[];
}
export type Scanner = { readonly program: Program } | { readonly missing: string };

// ---- mapping an answer to an outcome ---------------------------------------------------------------------------------------

const KNOWN: ReadonlySet<string> = new Set(["LOW", "MEDIUM", "HIGH", "CRITICAL"]);
type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : {});
const notRun = (reason: string): ScannerOutcome => ({ status: "not_run", reason });

/** Every condition of A4 has to hold for "complete". `code` is the exit code, null when it was ended by a signal. */
export function mapReport(code: number | null, stdout: string): ScannerOutcome {
  if (code !== 0 && code !== 1) return notRun("SkillSpector ended with an error");
  let r: Obj;
  try {
    r = obj(JSON.parse(stdout));
  } catch {
    return notRun("SkillSpector gave no readable answer");
  }
  const meta = obj(r.metadata);
  const whole = obj(r.analysis_completeness);
  if (Object.keys(meta).length === 0) return notRun("SkillSpector gave no readable answer");
  if (meta.skillspector_version !== SCANNER_VERSION) return notRun(`SkillSpector answered with another version than ${SCANNER_VERSION}`);
  if (meta.llm_requested !== false) return notRun("SkillSpector did not confirm that it ran without AI");
  if (r.execution_successful !== true) return notRun("SkillSpector reported that its run failed");

  const findings: Finding[] = [];
  const count = new Map<string, number>();
  for (const raw of Array.isArray(r.issues) ? r.issues.slice(0, 200) : []) {
    const i = obj(raw);
    const at = obj(i.location);
    // an unknown word for the severity counts as serious
    const severity = (KNOWN.has(String(i.severity)) ? i.severity : "HIGH") as Severity;
    const id = /^[A-Za-z0-9_-]{1,24}$/.test(String(i.id)) ? String(i.id) : "unknown rule";
    const file = typeof at.file === "string" ? at.file : "";
    const line = typeof at.start_line === "number" ? at.start_line : 0;
    const base = `0|${id}|${file}|${line}`;
    const n = (count.get(base) ?? 0) + 1;
    count.set(base, n);
    findings.push({ check: 0, severity, message: `SkillSpector ${id}: ${show(typeof i.pattern === "string" ? i.pattern : "no description", 200)}`, file: show(file, 300), line, fingerprint: sha256(`${base}|${n}`).slice(0, 12) });
  }
  const partial = (reason: string): ScannerOutcome => ({ status: "partial", reason, findings });
  if (!Array.isArray(r.issues) || r.issues.length > 200) return partial("the list of SkillSpector's findings is not whole");
  if (whole.is_complete !== true || whole.status !== "complete") {
    const gaps = Array.isArray(whole.ledger_exceptions) ? whole.ledger_exceptions.map((g) => obj(g).reason_code) : [];
    return partial(gaps.length > 0 && gaps.every((g) => g === "reference_missing") ? "its text names a file that is not in its folder, so SkillSpector does not count its look as whole" : "SkillSpector could check only a part of it");
  }
  if (!Array.isArray(whole.scope_exclusions) || whole.scope_exclusions.length > 0) return partial("SkillSpector left some files out");
  if (r.suppressed_count !== 0) return partial("SkillSpector left some findings out");
  const serious = findings.some((f) => aboveLow(f.severity));
  if (!serious && (code !== 0 || !["NONE", "LOW"].includes(String(obj(r.risk_assessment).max_issue_severity)))) return partial("SkillSpector's answer contradicts itself");
  return { status: "complete", findings };
}

/** `mapReport`, and our own rule on top: packages are named and nobody was asked about them, so it is not whole, whatever the scanner says. */
export function judge(code: number | null, stdout: string, files: readonly string[], lookup: boolean): ScannerOutcome {
  const mapped = mapReport(code, stdout);
  return !lookup && mapped.status !== "not_run" && files.some((f) => DEPENDENCY_FILE.test(f)) ? { status: "partial", reason: NO_LOOKUP, findings: mapped.findings } : mapped;
}

// ---- calling it ------------------------------------------------------------------------------------------------------------

const inside = (child: string, parent: string): boolean => {
  const r = relative(resolve(parent), resolve(child));
  return r === "" || (!r.startsWith(`..${sep}`) && r !== ".." && !isAbsolute(r));
};

/** Folders of PATH that may be used: absolute, and not inside the project that is being looked at, which could plant a program of that name. */
export const trustedPath = (path: string, project: string): string[] => path.split(delimiter).filter((d) => isAbsolute(d) && !inside(d, project));

export function findProgram(project: string, env: NodeJS.ProcessEnv = process.env): Program | null {
  const name = process.platform === "win32" ? "skillspector.exe" : "skillspector";
  for (const dir of [...trustedPath(env.PATH ?? env.Path ?? "", project), join(homedir(), ".local", "bin")]) {
    const file = join(dir, name);
    try {
      if (statSync(file).isFile() && !inside(realpathSync(file), project)) return { file, args: [] };
    } catch {
      /* not here */
    }
  }
  return null;
}

/** An emptied environment: no keys, no provider choice, no tracing, no proxy can reach the scanner. */
export function emptyEnv(home: string, project: string, lookup: boolean): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { PATH: trustedPath(process.env.PATH ?? process.env.Path ?? "", project).join(delimiter), HOME: home, PYTHONUTF8: "1", NO_COLOR: "1" };
  // Pointed at a database that does not exist, the scanner asks nobody and reports its dependency check as failed.
  if (!lookup) env.SKILLSPECTOR_OSV_DB_PATH = join(home, "no-database");
  if (process.platform === "win32") Object.assign(env, { USERPROFILE: home, APPDATA: home, LOCALAPPDATA: home, TEMP: home, TMP: home, SystemRoot: process.env.SystemRoot ?? "C:\\Windows" });
  return env;
}

export interface Answer {
  readonly code: number | null;
  readonly out: string;
  readonly problem?: string;
}

function call(program: Program, args: readonly string[], env: NodeJS.ProcessEnv, cwd: string, limitMs: number): Promise<Answer> {
  return new Promise((done) => {
    const posix = process.platform !== "win32";
    const child = spawn(program.file, [...program.args, ...args], { cwd, env, shell: false, windowsHide: true, detached: posix, stdio: ["ignore", "pipe", "ignore"] });
    const parts: Buffer[] = [];
    let size = 0;
    let problem: string | undefined;
    let over = false;
    const end = (code: number | null): void => {
      if (over) return;
      over = true;
      clearTimeout(timer);
      done({ code, out: Buffer.concat(parts).toString("utf8"), ...(problem === undefined ? {} : { problem }) });
    };
    const stop = (why: string): void => {
      problem ??= why;
      try {
        if (posix && child.pid !== undefined) process.kill(-child.pid, "SIGKILL");
        else child.kill("SIGKILL");
      } catch {
        child.kill("SIGKILL");
      }
      child.stdout.destroy();
      end(null);
    };
    const timer = setTimeout(() => stop(`SkillSpector took longer than ${Math.round(limitMs / 1000)} seconds`), limitMs);
    child.stdout.on("data", (b: Buffer) => {
      size += b.length;
      if (size > MAX_ANSWER) stop("SkillSpector's answer was too large");
      else parts.push(b);
    });
    child.on("error", () => {
      problem ??= "SkillSpector could not be started";
      end(null);
    });
    child.on("close", (code) => end(code));
  });
}

const temps = new Set<string>();
process.on("exit", () => {
  for (const t of temps) rmSync(t, { recursive: true, force: true });
});
/** A private folder that is gone afterwards, also when the command is ended early. */
async function withTemp<T>(fn: (dir: string) => Promise<T>): Promise<T> {
  const dir = mkdtempSync(join(tmpdir(), "adapt-"));
  temps.add(dir);
  try {
    return await fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
    temps.delete(dir);
  }
}

/** Is the pinned version here? Asked once per run. */
export async function prepare(project: string, program = findProgram(project), limitMs = 30_000): Promise<Scanner> {
  if (program === null) return { missing: "the scanner is not installed on this computer" };
  const a = await withTemp((home) => call(program, ["--version"], emptyEnv(home, project, false), home, limitMs));
  if (a.problem !== undefined || a.code !== 0) return { missing: "the scanner is on this computer but does not start" };
  const v = /\bv?(\d+\.\d+\.\d+\S*)/.exec(a.out)?.[1];
  if (v !== SCANNER_VERSION) return { missing: `the scanner on this computer is not the expected version (SkillSpector ${SCANNER_VERSION} is expected)` };
  return { program };
}

/** Where a single file goes in the copy, so that the scanner sees it as what it is. */
const placeOf = (p: Piece, path: string): string => (p.shape === "folder" ? path : p.kind === "agent" ? `agents/${path}` : p.kind === "command" ? `commands/${path}` : p.kind === "settings" ? ".claude/settings.json" : path);

/** For an entry cut out of a bigger file: values of variables and headers stay out of the copy. Names are enough for the scanner; our own check 9 has seen the values. */
function withoutValues(text: string): string {
  const hide = (k: string, v: unknown): unknown => (/^(?:env|headers)$/i.test(k) && v !== null && typeof v === "object" ? Object.fromEntries(Object.keys(v).map((n) => [n, "hidden"])) : v);
  return maskSecrets(JSON.stringify(JSON.parse(text), hide));
}

/** Copies what was read into a private folder and lets the scanner look at the copy. The caller has compared the fingerprint. */
export async function scanRaw(piece: Piece, tree: Tree, program: Program, project: string, limitMs: number): Promise<Answer> {
  return withTemp(async (dir) => {
    const copy = join(dir, "piece");
    const home = join(dir, "home");
    mkdirSync(copy);
    mkdirSync(home);
    for (const f of tree.read) {
      if (f.bytes === null) continue;
      const to = join(copy, ...placeOf(piece, f.path).split("/"));
      if (!inside(to, copy) || existsSync(to)) return { code: null, out: "", problem: "a file name does not allow a copy for the scanner" };
      mkdirSync(dirname(to), { recursive: true });
      const text = piece.shape === "inline" ? withoutValues(f.bytes.toString("utf8")) : piece.kind === "settings" ? maskSecrets(f.bytes.toString("utf8")) : null;
      writeFileSync(to, text ?? f.bytes, { flag: "wx", mode: 0o600 });
    }
    if (piece.extra !== undefined) writeFileSync(join(copy, "marketplace-entry.json"), piece.extra, { flag: "wx", mode: 0o600 });
    return call(program, ["scan", "--no-llm", "--format", "json", "--fail-on-incomplete", "--", copy], emptyEnv(home, project, piece.publicSource), home, limitMs);
  });
}

export async function scan(piece: Piece, hash: string | null, scanner: Scanner, project: string, limitMs = SCAN_LIMIT_MS): Promise<ScannerOutcome> {
  if ("missing" in scanner) return notRun(scanner.missing);
  if (hash === null) return notRun("SkillSpector was not asked, because no fingerprint of its files could be made");
  try {
    const tree = readTree(piece);
    if (tree.hash !== hash) return notRun("it changed while it was being checked");
    const a = await scanRaw(piece, tree, scanner.program, project, limitMs);
    return a.problem !== undefined ? notRun(a.problem) : judge(a.code, a.out, tree.files.map((f) => f.path), piece.publicSource);
  } catch {
    return notRun("the copy for the scanner could not be made");
  }
}
