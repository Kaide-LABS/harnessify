// Shared by the tests: throw-away homes and projects, session files in the shape that Claude Code 2.1.358 gives them, and our commands as a person starts them. Every name, key and session is made up.
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { appendFileSync, closeSync, existsSync, mkdirSync, mkdtempSync, openSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import type { Envelope } from "./types.ts";
import { idOf } from "./seal.ts";
import { typed } from "./transcript.ts";

/** A record, and for the tests alone the words behind it, looked up in the made-up session files: none of them is in our files. */
export type Recorded = Envelope & { readonly text: string | null };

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
  // no tidying up in the background: it makes and removes files in .git while a test reads them all
  execFileSync("git", ["-c", "maintenance.auto=false", "-c", "gc.auto=0", "-c", "user.name=t", "-c", "user.email=t@example.invalid", "-c", "core.autocrlf=false", "-c", "commit.gpgsign=false", ...args], { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...when } }).trim();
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
  /** Other folders that Claude Code may work in without asking. */
  readonly trusted: string[] = [];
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
  /** Our number of the project; also when the settings are gone. */
  get id(): string {
    try {
      this.known = Object.keys(this.config().projects)[0] ?? this.known;
    } catch {
      // the last one known
    }
    if (this.known === undefined) throw new Error("no project yet");
    return this.known;
  }
  private known: string | undefined;
  get folder(): string {
    return join(this.store, this.id);
  }
  /** What is recorded, without the small facts that come with every turn. */
  events(more: { cut?: boolean } = {}): Recorded[] {
    return this.all(more).filter((r) => r.kind !== "action.turn" && r.kind !== "session.setup");
  }
  /** `cut`: a hook was killed, so half a line can be there; the program counts it as damaged and passes over it, and so does this. */
  all({ cut = false }: { cut?: boolean } = {}): Recorded[] {
    const words = this.words();
    const f = join(this.folder, "record.jsonl");
    const lines = existsSync(f) ? readFileSync(f, "utf8").split("\n").filter((l) => l !== "") : [];
    return lines.flatMap((l) => {
      try {
        const r = JSON.parse(l) as Envelope;
        return [{ ...r, text: r.kind === "prompt.submitted" && r.author === "person" ? (words.get(r.id) ?? null) : r.by === "about" ? String(r.body.choice) : null }];
      } catch (e) {
        if (cut && l.startsWith('{"v":2,'.slice(0, l.length))) return [];
        throw e;
      }
    });
  }
  /** What was typed in the session files, by the number that its record has. */
  words(): Map<string, string | null> {
    const out = new Map<string, string | null>();
    const top = join(this.claude, "projects");
    let key = "";
    try {
      key = this.config().key;
      this.secret = key;
    } catch {
      key = this.secret; // the last one known
    }
    for (const f of existsSync(top) ? readdirSync(top, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".jsonl")) : [])
      for (const l of readFileSync(join(top, f), "utf8").split("\n")) {
        if (l.length > 1_000_000 || !/"type":"(?:user|attachment)"/.test(l)) continue;
        try {
          const e = JSON.parse(l);
          const content = e.attachment?.prompt ?? e.message?.content;
          const said = typeof content === "string" ? content : Array.isArray(content) ? content.map((c: { text?: string }) => c?.text ?? "").at(-1) ?? "" : "";
          out.set(idOf(key, String(e.attachment?.source_uuid ?? e.uuid)), typed(said).text);
        } catch {
          // damaged on purpose
        }
      }
    return out;
  }
  private secret = "";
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
  /** Somebody else holds the lock of this project, until told to let it go, or dead. */
  async hold(): Promise<{ let: () => Promise<void>; kill: () => Promise<void> }> {
    const lib = pathToFileURL(join(dirname(this.hookFile()), "store.mjs")).href;
    const code = `const { Store } = await import(${JSON.stringify(lib)}); const { readSync } = await import("node:fs"); new Store(${JSON.stringify(this.store)}).alone(${JSON.stringify(this.id)}, 1000, () => { process.stdout.write("x"); try { readSync(0, Buffer.alloc(1)); } catch {} });`;
    const p = spawn(process.execPath, ["--no-warnings", "--input-type=module", "-e", code], { stdio: ["pipe", "pipe", "inherit"] });
    // a test that fails must not leave it standing there for ever
    setTimeout(() => p.kill("SIGKILL"), 120_000).unref(); // long, as a busy machine took 42 seconds for one test
    const over = new Promise<void>((ok) => p.on("exit", () => ok()));
    await new Promise((ok) => p.stdout.once("data", ok));
    return { let: async () => (p.stdin.end("x"), await over), kill: async () => (p.kill("SIGKILL"), await over) };
  }
  /** Waits until somebody stands before the lock. A hook stands there for one second only, so this looks without giving way: tests beside us, that block while they wait for a command, would let us miss it. */
  seenWaiting(): boolean {
    const nap = new Int32Array(new SharedArrayBuffer(4));
    for (const until = Date.now() + 15_000; Date.now() < until; Atomics.wait(nap, 0, 0, 10)) if (readdirSync(this.store).some((f) => /^proj_\w+\.lock\..*\.tmp$/.test(f))) return true;
    return false;
  }
  /** Our hook as Claude Code starts it. */
  hook(name: string, s: Session, more: object = {}, env: NodeJS.ProcessEnv = {}): Ran {
    const r = spawnSync(process.execPath, ["--no-warnings", this.hookFile(), this.store], { encoding: "utf8", cwd: this.project, env: { ...this.env, ...env }, input: this.payload(name, s, more) });
    return { status: r.status, out: r.stdout, err: r.stderr };
  }
  payload = (name: string, s: Session, more: object = {}): string => JSON.stringify({ session_id: s.id, transcript_path: s.file, cwd: this.project, hook_event_name: name, ...more });
  later(name: string, s: Session, more: object = {}): Promise<number | null> {
    return new Promise((done) => {
      // the input lies in a file, so that the hook has all of it at once, also while we look without giving way
      const file = join(tmp(), "input.json");
      writeFileSync(file, this.payload(name, s, more));
      const input = openSync(file, "r");
      const p = spawn(process.execPath, ["--no-warnings", this.hookFile(), this.store], { cwd: this.project, env: this.env, stdio: [input, "ignore", "ignore"] });
      p.on("close", done);
      closeSync(input);
    });
  }
}

/** Writes a session file line by line, as Claude Code does. */
export class Session {
  readonly id = randomUUID();
  readonly file: string;
  readonly desk: Desk;
  turn = "";
  /** The folder the session is in; `/cd` moves it. */
  place: string;
  now: number;
  constructor(desk: Desk, at: Date) {
    this.desk = desk;
    this.place = desk.project;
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
    return this.raw(JSON.stringify({ isSidechain: false, uuid: randomUUID(), timestamp: new Date(this.now).toISOString(), cwd: this.place, sessionId: this.id, version: "2.1.358", entrypoint: "cli", ...e }));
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
