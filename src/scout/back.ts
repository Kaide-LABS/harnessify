// The scout's back ends (SPEC 5.7): one question in, one text out, for any provider. A back end gets a finished prompt; it never sees the project. Which one is used is
// set by the person in ~/.config/hfy/config.json; without that file it is Claude Code itself on its cheap model.

import { spawn, spawnSync } from "node:child_process";
import type { ChildProcess, ChildProcessWithoutNullStreams } from "node:child_process";
import { mkdtempSync, readFileSync, realpathSync, rmSync, statSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { delimiter, isAbsolute, join } from "node:path";
import { within } from "../git.ts";
import { why } from "./why.ts";

export interface Config {
  readonly kind: "command" | "anthropic" | "openai-compatible";
  /** The program and its arguments. The prompt goes to its standard input. */
  readonly command: readonly string[];
  readonly model: string;
  readonly baseUrl: string;
  /** The environment variable that holds the key; "" for a local server without one. */
  readonly keyEnv: string;
  /** Seconds for one call. */
  readonly timeout: number;
  /** Dollars for one day and repository. */
  readonly dailyCap: number;
  /** Dollars for a million tokens. */
  readonly price: { readonly input: number; readonly output: number };
  /** On trial, both off: a table of contents beside less code, and a list twice as long (contents.ts). */
  readonly contents: boolean;
  readonly list: 1 | 2;
}
export interface Answer {
  readonly text: string;
  /** What the call cost, if the provider says so. */
  readonly usd: number | null;
  /** What Claude Code says of the call: milliseconds until the model had answered, tokens written, and how many of them were thinking; null if the version does not say that. */
  readonly model?: { readonly ms: number; readonly out: number; readonly thinking: number | null };
}
export type Ask = (prompt: string, ms: number) => Promise<Answer>;

/** Claude Code without tools, servers, settings of a project, hooks or a record of the session. */
const CLAUDE = ["claude", "-p", "--model", "haiku", "--output-format", "json", "--tools", "", "--strict-mcp-config", "--safe-mode", "--no-session-persistence"];
/** Whether these settings start Claude Code just as hfy does by itself, whatever stands in front of it: only then hfy knows how it can be made faster. */
export const isOurs = (command: readonly string[]): boolean => command.length >= CLAUDE.length && CLAUDE.slice(1).every((a, i) => command.at(i - CLAUDE.length + 1) === a);
/** The same command for several questions one after the other. */
export const forTurns = (command: readonly string[]): string[] => [...command.slice(0, 1 - CLAUDE.length), ...CLAUDE.slice(1).flatMap((a) => (a === "--output-format" ? ["--input-format", "stream-json", a] : a === "json" ? ["stream-json", "--verbose"] : [a]))];
const HAIKU = "claude-haiku-5-5";
const HAIKU_PRICE = { input: 0.1, output: 0.5 };
const ANSWER_TOKENS = 4000; // thinking counts too
export const ANSWER_BYTES = 1 << 20;

export const configFile = (): string => {
  const xdg = process.env.XDG_CONFIG_HOME ?? "";
  return join(isAbsolute(xdg) ? xdg : join(homedir(), ".config"), "hfy", "config.json");
};

/** The settings, or an error that names the key that is wrong. Nothing is guessed and nothing is passed over. */
export function config(file = configFile()): Config {
  let data: unknown = {};
  try {
    data = JSON.parse(readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw new Error(`${file} can not be read as JSON`);
  }
  const wrong = (key: string, want: string): never => {
    throw new Error(`${file}: \`${key}\` ${want}`);
  };
  const table = (v: unknown, key: string, known: readonly string[]): Record<string, unknown> => {
    if (typeof v !== "object" || v === null || Array.isArray(v)) return wrong(key, "must be a table");
    for (const k of Object.keys(v)) if (!known.includes(k)) wrong(key === "the file" ? k : `${key}.${k}`, "is not a setting");
    return v as Record<string, unknown>;
  };
  const s = table(table(data, "the file", ["scout"]).scout ?? {}, "scout", ["kind", "command", "model", "baseUrl", "keyEnv", "timeout", "dailyCap", "price", "contents", "list"]);
  const text = (k: string, fallback: string): string => (s[k] === undefined ? fallback : typeof s[k] === "string" ? s[k] : wrong(`scout.${k}`, "must be a text"));
  const number = (v: unknown, k: string, fallback: number, most: number): number => (v === undefined ? fallback : typeof v === "number" && v >= 0 && v <= most ? v : wrong(`scout.${k}`, `must be a number from 0 to ${most}`));

  const kind = text("kind", "command");
  if (kind !== "command" && kind !== "anthropic" && kind !== "openai-compatible") return wrong("scout.kind", 'must be "command", "anthropic" or "openai-compatible"');
  // a setting of another kind would look as if it did something
  const own = { command: ["command"], anthropic: ["model", "keyEnv"], "openai-compatible": ["model", "keyEnv", "baseUrl"] }[kind];
  for (const k of ["command", "model", "baseUrl", "keyEnv"]) if (s[k] !== undefined && !own.includes(k)) wrong(`scout.${k}`, `is not used by the kind "${kind}"`);
  const command = s.command ?? CLAUDE;
  if (!Array.isArray(command) || command.length === 0 || !command.every((a) => typeof a === "string") || command[0] === "") return wrong("scout.command", "must be a list of texts, the program first");
  const model = text("model", kind === "anthropic" ? HAIKU : "");
  if (kind === "openai-compatible" && model === "") wrong("scout.model", "is needed for this kind");
  const baseUrl = text("baseUrl", "").replace(/\/+$/, "");
  if (kind === "openai-compatible") {
    const url = URL.canParse(baseUrl) ? new URL(baseUrl) : wrong("scout.baseUrl", "must be an address such as https://host/v1");
    const local = /^(localhost|127\.\d+\.\d+\.\d+|\[::1\])$/.test(url.hostname);
    if (url.protocol !== "https:" && !(url.protocol === "http:" && local)) wrong("scout.baseUrl", "must be https (http only for this computer)");
    if (url.username !== "" || url.password !== "" || url.search !== "" || url.hash !== "") wrong("scout.baseUrl", "must hold no key, name or query");
  }
  const keyEnv = text("keyEnv", kind === "anthropic" ? "ANTHROPIC_API_KEY" : "");
  if (keyEnv !== "" && !/^[A-Za-z_]\w*$/.test(keyEnv)) wrong("scout.keyEnv", "must be the name of an environment variable, not the key itself");
  // without a price the daily cap would count nothing
  if (s.price === undefined && !(kind === "command" ? s.command === undefined : model === HAIKU)) wrong("scout.price", 'is needed for this model: {"input": dollars, "output": dollars} for a million tokens, 0 for a local one');
  const price = table(s.price ?? HAIKU_PRICE, "scout.price", ["input", "output"]);
  for (const k of ["input", "output"]) if (price[k] === undefined) wrong(`scout.price.${k}`, "is missing");
  const timeout = number(s.timeout, "timeout", 20, 40);
  if (timeout < 1) wrong("scout.timeout", "must be a number from 1 to 40");
  const { contents = false, list = 1 } = s;
  if (typeof contents !== "boolean") return wrong("scout.contents", "must be true or false");
  if (list !== 1 && list !== 2) return wrong("scout.list", "must be 1 or 2");
  if (contents && list === 2) return wrong("scout.list", "can not be 2 together with `contents`: choose one of them");
  return {
    kind, command, model, baseUrl, keyEnv, timeout, contents, list,
    dailyCap: number(s.dailyCap, "dailyCap", 1, 1000),
    price: { input: number(price.input, "price.input", 0, 10_000), output: number(price.output, "price.output", 0, 10_000) },
  };
}

/** The person's settings, for the commands: an error also says what to do. */
export function settings(): Config {
  try {
    return config();
  } catch (e) {
    throw new Error(`${(e as Error).message}. Correct it, or delete the file for the usual settings. \`hfy find --no-scout\` works without it`);
  }
}

/** Where the scout sends what. The person agrees to these words with `hfy scout on`; if they change, the scout is off until the person agrees again. */
export function destination(c: Config): string {
  if (c.kind === "command") return `the program \`${c.command.map((a) => (/^[\w./:=@,+-]+$/.test(a) ? a : JSON.stringify(a))).join(" ")}\`, and through it to the provider that it is signed in to`;
  return c.kind === "anthropic" ? `api.anthropic.com, model ${c.model}, key from $${c.keyEnv}` : `${c.baseUrl}, model ${c.model}, ${c.keyEnv === "" ? "no key" : `key from $${c.keyEnv}`}`;
}

/** The most one call can cost by the set price. Claude Code adds a few thousand tokens of its own, stored at twice the price. */
export const most = (c: Config, prompt: string): number => ((Buffer.byteLength(prompt) / 3 + (c.kind === "command" ? 8000 : 0)) * c.price.input + ANSWER_TOKENS * c.price.output) / 1e6;

/** The back end of these settings. `project`: a program that lies in there is never started. Errors are in hfy's own words: nothing a provider said is passed on, and of a program that failed only its cleaned first line (why.ts). */
export function back(c: Config, project: string, quick = true): Ask {
  if (c.kind === "command") return (prompt, ms) => run(c.command, project, prompt, ms, quick && isOurs(c.command));
  const key = c.keyEnv === "" ? "" : (process.env[c.keyEnv] ?? "");
  return async (prompt, ms) => {
    if (c.keyEnv !== "" && key === "") throw new Error(`$${c.keyEnv} is not set`);
    const messages = [{ role: "user", content: prompt }];
    const r = c.kind === "anthropic"
      ? await post("https://api.anthropic.com/v1/messages", { "x-api-key": key, "anthropic-version": "2023-06-01" }, { model: c.model, max_tokens: ANSWER_TOKENS, messages }, ms)
      : await post(`${c.baseUrl}/chat/completions`, key === "" ? {} : { authorization: `Bearer ${key}` }, { model: c.model, messages }, ms);
    const text = c.kind === "anthropic" ? (Array.isArray(r?.content) ? r.content : []).filter((b: any) => b?.type === "text").map((b: any) => b.text).join("") : r?.choices?.[0]?.message?.content;
    const [input, output] = c.kind === "anthropic" ? [r?.usage?.input_tokens, r?.usage?.output_tokens] : [r?.usage?.prompt_tokens, r?.usage?.completion_tokens];
    return { text: typeof text === "string" ? text : "", usd: price(typeof input === "number" && typeof output === "number" ? (input * c.price.input + output * c.price.output) / 1e6 : null) };
  };
}
export const price = (usd: unknown): number | null => (typeof usd === "number" && Number.isFinite(usd) && usd >= 0 ? usd : null);
const model = (r: any): Pick<Answer, "model"> => {
  const [ms, out, thinking] = [r.duration_api_ms, r.usage?.output_tokens, r.usage?.output_tokens_details?.thinking_tokens].map(price);
  return typeof ms === "number" && typeof out === "number" ? { model: { ms, out, thinking: thinking ?? null } } : {};
};
/** A failed call of the scout's program. `usd`: what the program says it cost, null if it says nothing. `status`: what the provider answered, if the program says it. */
export class Failed extends Error {
  readonly usd: number | null;
  readonly status: unknown;
  constructor(message: string, usd: number | null, status?: unknown) {
    super(message);
    this.usd = usd;
    this.status = status;
  }
}
export const late = (ms: number): Error => new Error(`no answer within ${Math.round(ms / 1000)} s`);

async function post(url: string, headers: Record<string, string>, body: object, ms: number): Promise<any> {
  const signal = AbortSignal.timeout(ms);
  try {
    const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body), redirect: "error", signal });
    if (!r.ok) throw new Error(`the provider answered with HTTP ${r.status}`);
    const parts: Uint8Array[] = [];
    let size = 0;
    for await (const part of r.body ?? []) {
      if ((size += part.length) > ANSWER_BYTES) throw new Error("the answer is too long");
      parts.push(part);
    }
    const text = Buffer.concat(parts).toString("utf8");
    try {
      return JSON.parse(text);
    } catch {
      throw new Error("the provider did not answer in JSON");
    }
  } catch (e) {
    if (signal.aborted) throw late(ms);
    throw e instanceof TypeError ? new Error("the provider can not be reached") : e;
  }
}

/** A program by its full path, as git is looked up: never from the project, never by a relative entry of the PATH. */
function locate(name: string, project: string): string {
  const windows = process.platform === "win32";
  const plain = (path: string): string => (windows ? realpathSync.native(path).toLowerCase() : realpathSync.native(path));
  const usable = (file: string): boolean => {
    try {
      return statSync(file).isFile() && !within(plain(project), plain(file)) && (windows || (statSync(file).mode & 0o111) !== 0);
    } catch {
      return false;
    }
  };
  const ends = windows && !/\.(exe|cmd|bat|com)$/i.test(name) ? [".exe", ".cmd", ".bat", ".com"] : [""];
  const folders = isAbsolute(name) ? [""] : /[\\/]/.test(name) ? [] : (process.env.PATH ?? "").replaceAll('"', "").split(delimiter).filter((f) => isAbsolute(f));
  for (const folder of folders) for (const end of ends) if (usable(join(folder, name + end))) return join(folder, name + end);
  throw new Error("the scout's program was not found on the PATH outside the project");
}

/** Stops a program and all that it started. */
export function stop(child: ChildProcess): void {
  if (child.pid === undefined) return;
  try {
    if (process.platform === "win32") spawnSync(join(process.env.SystemRoot ?? "C:\\Windows", "System32", "taskkill.exe"), ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore", timeout: 5000, windowsHide: true });
    else process.kill(-child.pid, "SIGKILL");
  } catch {
    // it has ended by itself
  }
}

const ENDS = ["SIGINT", "SIGTERM", "SIGHUP"] as const;
/** How to stop each program that runs now. The server's worker needs it: signals do not reach a worker. */
const running = new Set<() => void>();
let over = false;
/** Stops them, and lets no other start. */
export const stopAll = (): void => ((over = true), running.forEach((halt) => halt()));
/**
 * Thinking off, for our own call of Claude Code. The cheap model answers at once then: choosing lines is recognising them. The first two are the switches of Claude Code; with
 * a model that thinks unless it is told not to (Haiku 5.5) the first only leaves the word about thinking out, and the second does nothing. So the request itself says it.
 * What the person set is not changed: it only does not reach this one program, except for other fields of the request, which a gateway may need.
 */
export function unthinking(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const ours = /^(?:CLAUDE_CODE_DISABLE_THINKING|MAX_THINKING_TOKENS|CLAUDE_CODE_EXTRA_BODY)$/i; // on Windows a name counts in any case
  const out: NodeJS.ProcessEnv = { ...Object.fromEntries(Object.entries(env).filter(([k]) => !ours.test(k))), CLAUDE_CODE_DISABLE_THINKING: "1", MAX_THINKING_TOKENS: "0" };
  if (/^(?:xhigh|max)$/i.test(env.CLAUDE_CODE_EFFORT_LEVEL ?? "")) out.CLAUDE_CODE_EFFORT_LEVEL = "high"; // above it the provider refuses a request without thinking
  let more: unknown = {};
  try {
    more = JSON.parse(env.CLAUDE_CODE_EXTRA_BODY || "{}");
  } catch {
    // Claude Code can not read it either
  }
  out.CLAUDE_CODE_EXTRA_BODY = JSON.stringify({ ...(typeof more === "object" && !Array.isArray(more) ? more : {}), thinking: { type: "disabled" } });
  return out;
}

export interface Started { readonly child: ChildProcessWithoutNullStreams; /** Forgets it and takes its folder away; it must have ended or been stopped. */ readonly done: () => void }
/** Starts the program in an empty folder of its own. Until `done`, a signal to hfy and `stopAll` stop it with all that it started. */
export function start(command: readonly string[], project: string, quick: boolean): Started {
  if (over) throw new Error("the search is being stopped");
  let file = locate(command[0] as string, project);
  let args = command.slice(1);
  let verbatim = false;
  if (process.platform === "win32" && /\.(cmd|bat)$/i.test(file)) {
    // such a file runs only in cmd.exe, which reads these signs even between quotes
    if ([file, ...args].some((a) => /["%\r\n]/.test(a))) throw new Error('the scout\'s command holds " or %, which a .cmd file can not be given');
    args = ["/d", "/s", "/c", `"${[file, ...args].map((a) => `"${a}"`).join(" ")}"`];
    file = join(process.env.SystemRoot ?? "C:\\Windows", "System32", "cmd.exe");
    verbatim = true;
  }
  const env = quick ? unthinking(process.env) : { ...process.env };
  delete env.CLAUDECODE; // set inside a session of Claude Code
  delete env.CLAUDE_PROJECT_DIR;
  // without a network or with a wrong key Claude Code tries for longer than the scout waits, and then the reason is never heard.
  // Four times take about 8 s, so a fault of the service that lasts a few seconds is still got over
  env.CLAUDE_CODE_MAX_RETRIES ??= "4";
  const cwd = mkdtempSync(join(tmpdir(), "hfy-scout-"));
  const clear = (): void => {
    try {
      rmSync(cwd, { recursive: true, force: true, maxRetries: 3, retryDelay: 50 });
    } catch {
      // an empty folder that a stopped program still holds
    }
  };
  const child = spawn(file, args, { cwd, env, stdio: ["pipe", "pipe", "pipe"], detached: process.platform !== "win32", windowsHide: true, windowsVerbatimArguments: verbatim });
  const halt = (): void => (stop(child), clear());
  const cut = (): void => (halt(), process.exit(130));
  running.add(halt);
  for (const s of ENDS) process.once(s, cut);
  child.stdin.on("error", () => {}); // it ended without reading
  return {
    child,
    done() {
      for (const s of ENDS) process.off(s, cut);
      running.delete(halt);
      if (process.platform !== "win32") stop(child); // what it started and left behind
      child.stdout.destroy();
      child.stderr.destroy();
      clear();
    },
  };
}

/** One question, one start of the program, with the prompt on its standard input. */
async function run(command: readonly string[], project: string, prompt: string, ms: number, quick: boolean): Promise<Answer> {
  const { child, done: tidy } = start(command, project, quick);
  return new Promise<Answer>((resolve, reject) => {
    const parts: Buffer[] = [];
    let size = 0;
    let errors = ""; // the beginning of what it wrote on stderr
    let over = false;
    const end = (done: () => void): void => {
      if (over) return;
      over = true;
      clearTimeout(timer);
      tidy();
      done();
    };
    const fail = (why: Error): void => (stop(child), end(() => reject(why)));
    const timer = setTimeout(() => fail(late(ms)), ms);
    child.on("error", () => fail(new Error("the scout's program could not be started")));
    child.stdout.on("data", (b: Buffer) => {
      parts.push(b);
      if ((size += b.length) > ANSWER_BYTES) fail(new Error("the answer is too long"));
      else if (child.exitCode !== null) whole(child.exitCode);
    });
    child.stderr.setEncoding("utf8").on("data", (t: string) => {
      if (errors.length < 8000) errors += t;
    });
    child.stdin.end(prompt);
    // Something that the program started and left behind may hold its output open for as long as it lives; a whole answer does not wait for that.
    const whole = (code: number): void => {
      try {
        if (typeof JSON.parse(Buffer.concat(parts).toString("utf8")) === "object") finish(code);
      } catch {
        // not all is read yet, or it is plain text: "close" tells
      }
    };
    child.on("exit", (code) => {
      if (code !== null) whole(code);
      // the same for stderr, and for a program that fails in plain text: its output is at an end, only stderr is still held
      setTimeout(() => child.stdout.readableEnded && finish(code), 500).unref();
    });
    child.on("close", (code) => finish(code));
    const finish = (code: number | null): void => {
      if (over) return;
      const text = Buffer.concat(parts).toString("utf8");
      let r: any = null;
      try {
        r = JSON.parse(text);
      } catch {
        // plain text
      }
      // Claude Code wraps its answer: {"result": text, "is_error": ..., "total_cost_usd": ...}
      const wrapped = typeof r?.result === "string";
      const json = typeof r === "object" ? r : null;
      if (code !== 0 || json?.is_error === true) end(() => reject(new Failed(why(code, json, text, errors, prompt), price(json?.total_cost_usd), json?.api_error_status)));
      else end(() => resolve(wrapped ? { text: r.result, usd: price(r.total_cost_usd), ...model(r) } : { text, usd: null }));
    };
  });
}
