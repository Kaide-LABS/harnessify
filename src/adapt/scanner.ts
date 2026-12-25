// SkillSpector as an optional second layer (A7). It is a program we call, never a part we load. Nothing here installs it. Its words are quoted data for the person;
// its verdict "SAFE" is never used and never shown.

import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { basename, delimiter, dirname, isAbsolute, join } from "node:path";
import { sha256 } from "../hash.ts";
import { DEPENDENCY_FILE } from "./check.ts";
import { looksLikeFile, mentions } from "./mentions.ts";
import { FarAway, door, inside, realOwn, type Door } from "./place.ts";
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
/** `shown`: the program as the person should see it, with the place it really lies in. */
export type Scanner = { readonly program: Program; readonly shown?: string } | { readonly missing: string };

// ---- mapping an answer to an outcome ---------------------------------------------------------------------------------------

const KNOWN: ReadonlySet<string> = new Set(["LOW", "MEDIUM", "HIGH", "CRITICAL"]);
type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : {});
const notRun = (reason: string): ScannerOutcome => ({ status: "not_run", reason });

/** Names what a line speaks of, when the scanner says only that "a named file is missing" there. An empty answer: it cannot be named, so the look does not count as whole. */
export type Namer = (path: string, line: number) => { readonly names: readonly string[]; readonly guess: string | null };

/** Every condition of A4 has to hold for "complete". One is relaxed by the owner's decision of 24 December 2026: a file that the text names and that is not in the folder is no gap,
 * as long as it is the ONLY kind of gap and every such file can be named to the person. `code` is the exit code, null when it was ended by a signal. */
export function mapReport(code: number | null, stdout: string, nameAt: Namer = () => ({ names: [], guess: null })): ScannerOutcome {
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
  const absent = new Set<string>();
  const guessed = new Set<string>();
  if (whole.is_complete !== true || whole.status !== "complete") {
    const gaps = Array.isArray(whole.ledger_exceptions) ? whole.ledger_exceptions.map(obj) : [];
    const only = gaps.length > 0 && gaps.every((g) => g.reason_code === "reference_missing");
    if (!only || whole.is_complete !== true || whole.status !== "complete_with_caveats") return partial("SkillSpector could check only a part of it");
    for (const g of gaps) {
      const at = typeof g.path === "string" && typeof g.start_line === "number" ? nameAt(g.path, g.start_line) : { names: [], guess: null };
      if (at.names.length === 0 && at.guess === null) return partial("its text names a file that is not in its folder, and these checks cannot say which");
      for (const n of at.names) absent.add(show(n, 200));
      if (at.names.length === 0) guessed.add(show(at.guess as string, 200));
    }
  }
  if (!Array.isArray(whole.scope_exclusions) || whole.scope_exclusions.length > 0) return partial("SkillSpector left some files out");
  if (r.suppressed_count !== 0) return partial("SkillSpector left some findings out");
  const serious = findings.some((f) => aboveLow(f.severity));
  if (!serious && (code !== 0 || !["NONE", "LOW"].includes(String(obj(r.risk_assessment).max_issue_severity)))) return partial("SkillSpector's answer contradicts itself");
  return { status: "complete", findings, ...(absent.size > 0 ? { absent: [...absent] } : {}), ...(guessed.size > 0 ? { guessed: [...guessed] } : {}) };
}

/** `mapReport`, and our own rule on top: packages are named and nobody was asked about them, so it is not whole, whatever the scanner says. */
export function judge(code: number | null, stdout: string, files: readonly string[], lookup: boolean, textOf: (path: string) => string | null = () => null): ScannerOutcome {
  const paths = new Set(files);
  const mapped = mapReport(code, stdout, (path, line) => {
    const text = textOf(path);
    if (text === null) return { names: [], guess: null };
    const one = text.split("\n")[line - 1] ?? "";
    const names = mentions(one, path, paths).list.map((m) => m.name);
    return { names, guess: names.length > 0 ? null : looksLikeFile(one, 1) };
  });
  return !lookup && mapped.status !== "not_run" && files.some((f) => DEPENDENCY_FILE.test(f)) ? { status: "partial", reason: NO_LOOKUP, findings: mapped.findings } : mapped;
}

// ---- calling it ------------------------------------------------------------------------------------------------------------

/** The real place, also when the last parts of it do not exist. On another computer nothing is asked for, and the text has to do. */
const real = (path: string, gate: Door): string => {
  try {
    // Windows gives a folder a second, short name (`LONGNA~1`); the system itself says which one is meant. The place is known by now, so nothing else is asked for
    return realpathSync.native(gate.real(path));
  } catch (e) {
    return e instanceof FarAway || dirname(path) === path ? path : join(real(dirname(path), gate), basename(path));
  }
};
type Roots = string | readonly string[];
/** Does it lie in one of the places that are being looked at? Compared as written and by its real place, so neither a link to it nor a link around it helps. */
function within(path: string, roots: Roots, gate: Door): boolean {
  const forms = [path, real(path, gate)];
  return [roots].flat().some((r) => {
    const parents = [r, real(r, gate)];
    return forms.some((f) => parents.some((p) => inside(f, p)));
  });
}
const foldersOf = (path: string): string[] => path.split(delimiter).filter((d) => isAbsolute(d));

/** Folders of PATH that may be used: absolute, and not inside anything that is being looked at (the project, its repository, a named folder, a plug-in), which could plant a program of that name. */
export function trustedPath(path: string, roots: Roots): string[] {
  const all = foldersOf(path);
  const gate = door([...all, homedir()]);
  return all.filter((d) => !within(d, roots, gate));
}

/** The first SkillSpector that lies outside `roots`. `passed`: one that was found inside them and is not used. */
export function lookForProgram(roots: Roots, env: NodeJS.ProcessEnv = process.env, home = homedir()): { readonly program: Program | null; readonly passed: string | null } {
  const name = process.platform === "win32" ? "skillspector.exe" : "skillspector";
  let passed: string | null = null;
  const dirs = [...foldersOf(env.PATH ?? env.Path ?? ""), join(home, ".local", "bin")];
  const gate = door([...dirs, realOwn(home)]);
  for (const dir of dirs) {
    const file = join(dir, name);
    try {
      // a folder of a project may stand on the path, and in it a link may wait that leads to another computer
      if (!statSync(gate.real(file)).isFile()) continue;
      if (within(file, roots, gate) || within(dir, roots, gate)) passed ??= file;
      else return { program: { file, args: [] }, passed };
    } catch {
      /* not here */
    }
  }
  return { program: null, passed };
}
export const findProgram = (roots: Roots, env: NodeJS.ProcessEnv = process.env): Program | null => lookForProgram(roots, env).program;

/** An emptied environment: no keys, no provider choice, no tracing, no proxy can reach the scanner. */
export function emptyEnv(home: string, project: Roots, lookup: boolean): NodeJS.ProcessEnv {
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
export async function prepare(project: Roots, given?: Program | null, limitMs = 30_000): Promise<Scanner> {
  const seen = given === undefined ? lookForProgram(project) : { program: given, passed: null };
  const program = seen.program;
  if (program === null)
    return { missing: seen.passed === null ? "the scanner is not installed on this computer" : `a program of that name lies in a place that is being looked at (${show(seen.passed, 300)}), so it was not started` };
  const a = await withTemp((home) => call(program, ["--version"], emptyEnv(home, project, false), home, limitMs));
  if (a.problem !== undefined || a.code !== 0) return { missing: "the scanner is on this computer but does not start" };
  const v = /\bv?(\d+\.\d+\.\d+\S*)/.exec(a.out)?.[1];
  if (v !== SCANNER_VERSION) return { missing: `the scanner on this computer is not the expected version (SkillSpector ${SCANNER_VERSION} is expected)` };
  const at = realOwn(program.file);
  return { program, shown: show(at === program.file ? at : `${program.file}, which leads to ${at}`, 700) };
}

/** Where a single file goes in the copy, so that the scanner sees it as what it is. */
const placeOf = (p: Piece, path: string): string => (p.shape === "folder" ? path : p.kind === "agent" ? `agents/${path}` : p.kind === "command" ? `commands/${path}` : p.kind === "settings" ? ".claude/settings.json" : path);

/** For an entry cut out of a bigger file: values of variables and headers stay out of the copy. Names are enough for the scanner; our own check 9 has seen the values. */
function withoutValues(text: string): string {
  const hide = (k: string, v: unknown): unknown => (/^(?:env|headers)$/i.test(k) && v !== null && typeof v === "object" ? Object.fromEntries(Object.keys(v).map((n) => [n, "hidden"])) : v);
  return maskSecrets(JSON.stringify(JSON.parse(text), hide));
}

/** Copies what was read into a private folder and lets the scanner look at the copy. The caller has compared the fingerprint. */
export async function scanRaw(piece: Piece, tree: Tree, program: Program, project: Roots, limitMs: number): Promise<Answer> {
  return withTemp(async (dir) => {
    const copy = join(dir, "piece");
    const home = join(dir, "home");
    mkdirSync(copy);
    mkdirSync(home);
    for (const f of tree.read) {
      if (f.bytes === null || f.large === true) continue;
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

export async function scan(piece: Piece, hash: string | null, scanner: Scanner, project: Roots, limitMs = SCAN_LIMIT_MS): Promise<ScannerOutcome> {
  if ("missing" in scanner) return notRun(scanner.missing);
  if (hash === null) return notRun("SkillSpector was not asked, because no fingerprint of its files could be made");
  try {
    const tree = readTree(piece);
    if (tree.hash !== hash) return notRun("it changed while it was being checked");
    const a = await scanRaw(piece, tree, scanner.program, project, limitMs);
    return a.problem !== undefined ? notRun(a.problem) : judge(a.code, a.out, tree.files.map((f) => f.path), piece.publicSource, (p) => tree.read.find((f) => placeOf(piece, f.path) === p)?.bytes?.toString("utf8") ?? null);
  } catch {
    return notRun("the copy for the scanner could not be made");
  }
}
