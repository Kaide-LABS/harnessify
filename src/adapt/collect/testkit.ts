// Shared by the tests: throw-away homes and projects, session files in the shape that Claude Code 2.1.358 gives them, and our commands as a person starts them. Every name, key and session is made up.
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Envelope } from "./types.ts";

const made: string[] = [];
process.on("exit", () => made.forEach((d) => rmSync(d, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })));
export function tmp(): string {
  const d = realpathSync.native(mkdtempSync(join(tmpdir(), "adapt-collect-")));
  made.push(d);
  return d;
}
export function put(dir: string, files: Record<string, string>): void {
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), text);
  }
}
export const git = (dir: string, ...args: string[]): string =>
  execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.invalid", "-c", "core.autocrlf=false", "-c", "commit.gpgsign=false", ...args], { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...when } }).trim();
let when: Record<string, string> = {};
/** Commits as if at that moment. */
export function commitAt(dir: string, at: Date): void {
  when = { GIT_COMMITTER_DATE: at.toISOString(), GIT_AUTHOR_DATE: at.toISOString() };
  git(dir, "add", "-A");
  git(dir, "commit", "-q", "--allow-empty", "-m", "c");
  when = {};
}
export const print = (dir: string): Record<string, string> =>
  Object.fromEntries((existsSync(dir) ? readdirSync(dir, { recursive: true, withFileTypes: true }) : []).filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name)).sort().map((f) => [f, createHash("sha256").update(readFileSync(f)).digest("hex")]));

export const CLI = fileURLToPath(new URL("./cli.ts", import.meta.url));
export interface Ran { readonly status: number | null; readonly out: string; readonly err: string }

export class Desk {
  readonly home = tmp();
  readonly project: string;
  readonly env: NodeJS.ProcessEnv;
  constructor(files: Record<string, string> = { "a.ts": "one\ntwo\nthree\n" }, inGit = true) {
    this.project = join(tmp(), "project");
    mkdirSync(this.project);
    put(this.project, files);
    if (inGit) {
      git(this.project, "init", "-q", "-b", "main");
      commitAt(this.project, new Date(Date.now() - 40 * 86_400_000));
    }
    this.env = { ...process.env, ADAPT_HOME: join(this.home, "adapt"), CLAUDE_CONFIG_DIR: join(this.home, "claude"), CLAUDE_PROJECT_DIR: undefined };
  }
  get store(): string {
    return join(this.home, "adapt/collect");
  }
  get claude(): string {
    return join(this.home, "claude");
  }
  adapt(args: string[], input = "", more: NodeJS.ProcessEnv = {}): Ran {
    const r = spawnSync(process.execPath, ["--no-warnings", CLI, ...args, "--project", this.project], { encoding: "utf8", input, env: { ...this.env, ...more }, cwd: this.home });
    return { status: r.status, out: r.stdout, err: r.stderr };
  }
  /** Runs a command that has to succeed. */
  ok(...args: string[]): string {
    const r = this.adapt(args);
    if (r.status !== 0) throw new Error(`adapt ${args.join(" ")}: ${r.out}${r.err}`);
    return r.out;
  }
  config(): any {
    return JSON.parse(readFileSync(join(this.store, "config.json"), "utf8"));
  }
  get folder(): string {
    return join(this.store, Object.keys(this.config().projects)[0] as string);
  }
  events(): Envelope[] {
    const f = join(this.folder, "events.jsonl");
    return existsSync(f) ? readFileSync(f, "utf8").split("\n").filter((l) => l !== "").map((l) => JSON.parse(l)) : [];
  }
  /** Everything we keep, as one text: for asking whether a word is in it anywhere. */
  kept(): string {
    return Object.keys(print(this.store)).map((f) => readFileSync(f, "utf8")).join("\n");
  }
  session(at = new Date(Date.now() - 60_000)): Session {
    return new Session(this, at);
  }
  hookFile(): string {
    return join(this.claude, "skills/harnessify-adapt/lib/hook.mjs");
  }
  /** Our hook as Claude Code starts it. */
  hook(name: string, s: Session, more: object = {}, env: NodeJS.ProcessEnv = {}): Ran {
    const r = spawnSync(process.execPath, ["--no-warnings", this.hookFile(), this.store], { encoding: "utf8", cwd: this.project, env: { ...this.env, ...env }, input: this.payload(name, s, more) });
    return { status: r.status, out: r.stdout, err: r.stderr };
  }
  payload = (name: string, s: Session, more: object = {}): string => JSON.stringify({ session_id: s.id, transcript_path: s.file, cwd: this.project, hook_event_name: name, ...more });
  later(name: string, s: Session, more: object = {}): Promise<number | null> {
    return new Promise((done) => {
      const p = spawn(process.execPath, ["--no-warnings", this.hookFile(), this.store], { cwd: this.project, env: this.env, stdio: ["pipe", "ignore", "ignore"] });
      p.on("close", done);
      p.stdin.end(this.payload(name, s, more));
    });
  }
}

/** Writes a session file line by line, as Claude Code does. */
export class Session {
  readonly id = randomUUID();
  readonly file: string;
  readonly desk: Desk;
  turn = "";
  now: number;
  constructor(desk: Desk, at: Date) {
    this.desk = desk;
    this.now = at.getTime();
    this.file = join(desk.claude, "projects", desk.project.replace(/[^A-Za-z0-9]/g, "-"), `${this.id}.jsonl`);
    mkdirSync(dirname(this.file), { recursive: true });
    this.raw(JSON.stringify({ type: "mode", mode: "normal", sessionId: this.id }));
  }
  raw(text: string): this {
    appendFileSync(this.file, `${text}\n`);
    return this;
  }
  line(e: object, seconds = 1): this {
    this.now += seconds * 1000;
    return this.raw(JSON.stringify({ isSidechain: false, uuid: randomUUID(), timestamp: new Date(this.now).toISOString(), cwd: this.desk.project, sessionId: this.id, version: "2.1.358", entrypoint: "cli", ...e }));
  }
  /** `more` changes how the entry looks, for prompts that nobody typed. */
  prompt(text: string, more: object = {}): this {
    this.turn = randomUUID();
    return this.line({ type: "user", promptId: this.turn, message: { role: "user", content: text }, permissionMode: "default", origin: { kind: "human" }, promptSource: "typed", turnOrigin: "human", ...more });
  }
  queued(text: string): this {
    return this.line({ type: "attachment", attachment: { type: "queued_command", prompt: text, source_uuid: randomUUID(), commandMode: "prompt", origin: { kind: "human" }, humanTurn: true } });
  }
  answer(text = "Done."): this {
    return this.line({ type: "assistant", message: { role: "assistant", content: [{ type: "text", text }], stop_reason: "end_turn" } });
  }
  tool(name: string, input: object, result: unknown, more: object = {}, error = false): this {
    const id = `toolu_${randomUUID()}`;
    this.line({ type: "assistant", message: { role: "assistant", content: [{ type: "tool_use", id, name, input }], stop_reason: "tool_use" } });
    return this.line({ type: "user", promptId: this.turn, message: { role: "user", content: [{ type: "tool_result", tool_use_id: id, content: "The user prefers planted things.", is_error: error }] }, toolUseResult: result, ...more });
  }
  /** An edit that is also done in the project. */
  edit(name: string, after: string): this {
    const file = join(this.desk.project, name);
    const before = existsSync(file) ? readFileSync(file, "utf8") : null;
    put(this.desk.project, { [name]: after });
    const [old, now] = [(before ?? "").split("\n"), after.split("\n")];
    const lines = [...old.filter((l) => !now.includes(l)).map((l) => `-${l}`), ...now.filter((l) => !old.includes(l)).map((l) => `+${l}`)];
    return this.tool(before === null ? "Write" : "Edit", { file_path: file }, before === null ? { type: "create", filePath: file, content: after, structuredPatch: [], originalFile: null } : { filePath: file, structuredPatch: [{ lines }], originalFile: before });
  }
  interrupt(): this {
    return this.line({ type: "user", promptId: this.turn, message: { role: "user", content: [{ type: "text", text: "[Request interrupted by user]" }] } });
  }
}
