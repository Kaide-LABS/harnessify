// `hfy mcp`: the search as two read-only tools for AI tools. JSON-RPC 2.0, one message a line, on stdin and stdout. This thread only speaks the protocol; the search
// runs in worker.ts, which is started at the first call. So the handshake is answered at once, whatever the size of the project, and an unused server costs little.

import { readFileSync } from "node:fs";
import { SHARE_ENV, Worker } from "node:worker_threads";
import type { Call, Said } from "./worker.ts";

const VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"]; // the newest first: it answers a version that is not known
/** The longest a call may take. Claude Code waits longer (it moves a call to the background after 2 minutes), but other tools give up after 60 seconds. */
const LONGEST_MS = 50_000;
const QUESTION_CHARS = 2000;
const AROUND = 200;
// Every sign here is paid for in every session. "alwaysLoad": Claude Code would otherwise show only the names, and the model would have to look the tool up before it can use it.
const more = { annotations: { readOnlyHint: true }, _meta: { "anthropic/alwaysLoad": true } };
export const TOOLS = [
  {
    name: "find",
    description: "Find code in this project: ask in plain words, by name or \"what calls X\", get the exact current lines. Use it first, before Grep, Glob or Read. Not for a file whose path you know. Its last line says what was searched and which words of the question found no place: if the lines answer you, search no further; if a part is missing, ask once more with other words or search for that part yourself. It can miss places.",
    inputSchema: { type: "object", properties: { question: { type: "string" }, words: { type: "array", items: { type: "string" }, description: "up to 10 words or names that this code may use, if you know some" } }, required: ["question"], additionalProperties: false },
    ...more,
  },
  {
    name: "get",
    description: "Lines again, by a key from find or path:10-40.",
    inputSchema: { type: "object", properties: { ref: { type: "string" }, around: { type: "integer", minimum: 0, maximum: AROUND, description: "more lines on both sides" } }, required: ["ref"], additionalProperties: false },
    ...more,
  },
];

type Json = Record<string, unknown>;
const isObject = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);
/** A refusal that goes back as the code of the protocol. */
class Refused extends Error {
  readonly code: number;
  constructor(code: number, message: string) {
    super(message);
    this.code = code;
  }
}

/** Why the arguments of a tool are wrong, or "". */
function wrong(name: string, args: unknown): string {
  if (!isObject(args)) return "The arguments must be an object.";
  const text = name === "find" ? "question" : "ref";
  const unknown = Object.keys(args).find((k) => k !== text && k !== (name === "get" ? "around" : "words"));
  if (unknown !== undefined) return `${name} has no argument ${JSON.stringify(unknown)}.`;
  const value = args[text];
  if (typeof value !== "string" || value.trim() === "") return `${name} needs "${text}", a text that is not blank.`;
  if (value.length > QUESTION_CHARS) return `"${text}" has at most ${QUESTION_CHARS} characters.`;
  const { around } = args;
  if (around !== undefined && !(Number.isInteger(around) && (around as number) >= 0 && (around as number) <= AROUND)) return `"around" must be a whole number from 0 to ${AROUND}.`;
  return "";
}

// ---- the search, on its own thread ------------------------------------------------------------------------------------------------------

const BUILDING = "The index of this project is not ready yet; a large project takes a while the first time. It goes on in the background: ask again in a minute, and search yourself until then.";
const LATE = `No answer within ${LONGEST_MS / 1000} seconds. Search yourself this time.`;
const BROKEN = "The search stopped unexpectedly. Search yourself this time; the next question starts it anew.";
type Answer = { text: string; isError: boolean };
const waiting = new Map<number, { ready: boolean; done(a: Answer): void }>();
let worker: Worker | null = null;
let calls = 0;

function started(): Worker {
  // installed, this code lies below node_modules, where Node does not take types out by itself
  // SHARE_ENV: on Windows a copy of the variables tells "Path" from "PATH", and then neither git nor the scout's program is found
  const w = new Worker(new URL("./worker.ts", import.meta.url), { env: SHARE_ENV, execArgv: ["--no-warnings", "--import", new URL("../../bin/hook.mjs", import.meta.url).href], stdout: true, stderr: false });
  w.on("message", (m: Said) => {
    if (m === "stopped") return;
    const it = waiting.get(m.n);
    if (it === undefined) return; // too late: it was answered
    if ("ready" in m) it.ready = true;
    else it.done(m);
  });
  w.on("error", (e) => process.stderr.write(`hfy: ${e.message}\n`));
  w.on("exit", () => {
    if (worker === w) worker = null;
    for (const it of [...waiting.values()]) it.done({ text: BROKEN, isError: true });
  });
  return w;
}

function call(repo: string | undefined, name: string, args: unknown, longest: number): Promise<Json> {
  const problem = wrong(name, args);
  const shown = ({ text, isError }: Answer): Json => ({ content: [{ type: "text", text }], ...(isError ? { isError } : {}) });
  if (problem !== "") return Promise.resolve(shown({ text: problem, isError: true }));
  const n = ++calls;
  return new Promise((resolve) => {
    const it = { ready: false, done: (a: Answer): void => (clearTimeout(timer), waiting.delete(n), resolve(shown(a))) };
    const timer = setTimeout(() => it.done({ text: it.ready || name === "get" ? LATE : BUILDING, isError: true }), longest);
    waiting.set(n, it);
    worker ??= started();
    worker.postMessage({ n, repo, name, args: args as Call["args"], until: Date.now() + longest } satisfies Call);
  });
}

/** Ends what a call has started, above all a scout that still runs. Claude Code gives the server 0.3 to 0.5 seconds for this. */
function stopped(): Promise<void> {
  const w = worker;
  if (w === null) return Promise.resolve(); // without a call too: the scout of the last one may just be ending
  return new Promise((done) => {
    w.on("message", (m: Said) => m === "stopped" && done());
    setTimeout(done, 250);
    w.postMessage("stop");
  });
}

// ---- the protocol -----------------------------------------------------------------------------------------------------------------------

function result(repo: string | undefined, method: string, params: Json, longest: number): Json | Promise<Json> {
  if (method === "initialize") {
    const asked = params.protocolVersion;
    const { version } = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")) as { version: string };
    return { protocolVersion: VERSIONS.includes(asked as string) ? asked : VERSIONS[0], capabilities: { tools: {} }, serverInfo: { name: "harnessify", version } };
  }
  if (method === "ping") return {};
  if (method === "tools/list") return { tools: TOOLS };
  if (method !== "tools/call") throw new Refused(-32601, "Method not found");
  if (!TOOLS.some((t) => t.name === params.name)) throw new Refused(-32602, "Unknown tool");
  return call(repo, params.name as string, params.arguments ?? {}, longest);
}

/** The answer to one line, or null if it gets none. */
async function reply(repo: string | undefined, line: string, longest: number): Promise<Json | null> {
  let id: unknown;
  const error = (code: number, message: string): Json => ({ jsonrpc: "2.0", ...(typeof id === "string" || typeof id === "number" ? { id } : {}), error: { code, message } });
  let got: unknown;
  try {
    got = JSON.parse(line);
  } catch {
    return error(-32700, "Parse error");
  }
  if (!isObject(got)) return error(-32600, "Invalid request");
  if (got.method === undefined && ("result" in got || "error" in got)) return null; // an answer to us, who asked nothing
  id = got.id;
  if (got.jsonrpc !== "2.0" || typeof got.method !== "string" || ("id" in got && typeof id !== "string" && typeof id !== "number")) return error(-32600, "Invalid request");
  if (!("id" in got)) return null; // a notification
  try {
    return { jsonrpc: "2.0", id, result: await result(repo, got.method, isObject(got.params) ? got.params : {}, longest) };
  } catch (e) {
    return e instanceof Refused ? error(e.code, e.message) : error(-32603, "Internal error");
  }
}

/** Answers MCP on stdin and stdout until stdin closes or a signal comes. `repo`: what --repo gave. */
export function serve(repo?: string, longest = LONGEST_MS): Promise<void> {
  return new Promise((done) => {
    process.stdout.on("error", () => void stopped().then(done)); // the reader is gone: nothing is left to do
    let rest = "";
    const answer = async (line: string): Promise<void> => {
      const text = line.endsWith("\r") ? line.slice(0, -1) : line;
      const message = text === "" ? null : await reply(repo, text, longest);
      if (message !== null) process.stdout.write(`${JSON.stringify(message)}\n`);
    };
    // split at "\n" only: JSON may hold U+2028 and U+2029 as they are, where `readline` would cut
    process.stdin.setEncoding("utf8"); // a character that a chunk cuts in two is put together
    process.stdin.on("data", (chunk: string) => {
      const lines = (rest + chunk).split("\n");
      rest = lines.pop() as string;
      for (const line of lines) void answer(line);
    });
    const end = async (): Promise<void> => {
      const last = rest;
      rest = "";
      await Promise.race([answer(last), new Promise((ok) => setImmediate(ok))]); // a call has nobody left to answer to
      await stopped();
      process.stdout.write("", () => done()); // all is written out before the process ends
    };
    process.stdin.once("end", end);
    process.stdin.once("error", end);
    for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"] as const) process.once(signal, () => void stopped().then(done));
  });
}
