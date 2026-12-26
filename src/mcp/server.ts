// `hfy mcp`: the search as two read-only tools for other AI tools. JSON-RPC 2.0, one message a line, on stdin and stdout.
// Requests are handled one after another. The index is open only during a tool call, so that `hfy remove --data` can delete it on Windows too.

import { chmodSync, lstatSync, mkdirSync, readFileSync, realpathSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fetchEvidence } from "../fetch.ts";
import { short } from "../hash.ts";
import { HfyIndex } from "../index.ts";
import { buildPack } from "../pack.ts";
import { indexFolder } from "../setup/saved.ts";

const VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"]; // the newest first: it answers a version that is not known
const BUDGET = { usual: 4000, most: 16000 };
const annotations = { readOnlyHint: true };
const TOOLS = [
  {
    name: "search",
    description: "Search this project and get the exact current lines that fit, each piece with an evidence id.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "A question, or words and names from the code" },
        budget: { type: "integer", minimum: 1, maximum: BUDGET.most, description: "Most tokens in the answer; 4000 if left out" },
      },
      required: ["query"],
      additionalProperties: false,
    },
    annotations,
  },
  {
    name: "fetch",
    description: "Get the exact current lines of an evidence id from search, or of a path with a line range.",
    inputSchema: { type: "object", properties: { ref: { type: "string", description: "E1a2b3c4d or path:10-40" } }, required: ["ref"], additionalProperties: false },
    annotations,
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
  const text = name === "search" ? "query" : "ref";
  const unknown = Object.keys(args).find((k) => k !== text && !(name === "search" && k === "budget"));
  if (unknown !== undefined) return `${name} has no argument ${JSON.stringify(unknown)}.`;
  const value = args[text];
  if (typeof value !== "string" || value.trim() === "") return `${name} needs "${text}", a text that is not blank.`;
  const budget = args.budget;
  if (budget !== undefined && !(Number.isInteger(budget) && (budget as number) >= 1 && (budget as number) <= BUDGET.most)) return `"budget" must be a whole number from 1 to ${BUDGET.most}.`;
  return "";
}

const same = (a: string, b: string): boolean => {
  const [x, y] = [a, b].map((p) => statSync(p, { bigint: true, throwIfNoEntry: false }));
  return x !== undefined && y !== undefined && x.dev === y.dev && x.ino === y.ino;
};
/** The real folder of the project. Chosen anew at each call. */
function project(repo: string | undefined): string {
  const asked = repo ?? (process.env.CLAUDE_PROJECT_DIR || process.cwd());
  let real: string;
  try {
    real = realpathSync.native(asked);
    if (!statSync(real).isDirectory()) throw new Error();
  } catch {
    throw new Error(`There is no folder ${JSON.stringify(asked)}.`);
  }
  // by device and number too, so that another spelling of the home folder does not get through
  if (dirname(real) === real || same(real, homedir())) throw new Error(`${real} is ${dirname(real) === real ? "the root of a disk" : "your home folder"}, which is not searched; name the folder of one project with --repo.`);
  return real;
}

/** The index of the project, in the person's state folder and never in the project. */
function open(real: string): HfyIndex {
  const folder = indexFolder();
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  if (lstatSync(folder).isDirectory()) chmodSync(folder, 0o700); // it may have been there; a link of the person's is left as it is
  return new HfyIndex(real, join(folder, `${short(real)}.db`), { strict: true });
}

function call(repo: string | undefined, name: string, args: unknown): Json {
  const answer = (text: string, isError = false): Json => ({ content: [{ type: "text", text }], ...(isError ? { isError } : {}) });
  const problem = wrong(name, args);
  if (problem !== "") return answer(problem, true);
  const { query, budget, ref } = args as { query: string; budget?: number; ref: string };
  try {
    const ix = open(project(repo));
    try {
      if (name === "fetch") return answer(fetchEvidence(ix, ref).text);
      ix.update();
      return answer(buildPack(ix, query, { budget: budget ?? BUDGET.usual }).text);
    } finally {
      ix.close();
    }
  } catch (e) {
    // one sentence: what follows in a refusal of the index is about options that the server does not have. Not cut at any ". ": a folder can be called "J. Smith"
    const said = String((e as Error).message).replace(/ Nothing was opened or written\. .*$/s, "").replace(/\s*[\r\n]+\s*/g, " ");
    return answer(/[.?!]$/.test(said) ? said : `${said}.`, true);
  }
}

function result(repo: string | undefined, method: string, params: Json): Json {
  if (method === "initialize") {
    const asked = params.protocolVersion;
    const { version } = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")) as { version: string };
    return { protocolVersion: VERSIONS.includes(asked as string) ? asked : VERSIONS[0], capabilities: { tools: {} }, serverInfo: { name: "harnessify", version } };
  }
  if (method === "ping") return {};
  if (method === "tools/list") return { tools: TOOLS };
  if (method !== "tools/call") throw new Refused(-32601, "Method not found");
  if (!TOOLS.some((t) => t.name === params.name)) throw new Refused(-32602, "Unknown tool");
  return call(repo, params.name as string, params.arguments ?? {});
}

/** The answer to one line, or null if it gets none. */
function reply(repo: string | undefined, line: string): Json | null {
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
    return { jsonrpc: "2.0", id, result: result(repo, got.method, isObject(got.params) ? got.params : {}) };
  } catch (e) {
    return e instanceof Refused ? error(e.code, e.message) : error(-32603, "Internal error");
  }
}

/** Answers MCP on stdin and stdout until stdin closes. `repo`: what --repo gave. */
export function serve(repo?: string): Promise<void> {
  return new Promise((done) => {
    process.stdout.on("error", () => process.exit(0)); // the reader is gone: nothing is left to do
    let rest = "";
    const answer = (line: string): void => {
      const text = line.endsWith("\r") ? line.slice(0, -1) : line;
      const message = text === "" ? null : reply(repo, text);
      if (message !== null) process.stdout.write(`${JSON.stringify(message)}\n`);
    };
    // split at "\n" only: JSON may hold U+2028 and U+2029 as they are, where `readline` would cut
    process.stdin.setEncoding("utf8"); // a character that a chunk cuts in two is put together
    process.stdin.on("data", (chunk: string) => {
      const lines = (rest + chunk).split("\n");
      rest = lines.pop() as string;
      lines.forEach(answer);
    });
    const end = (): void => {
      answer(rest);
      rest = "";
      process.stdout.write("", () => done()); // all is written out before the process ends
    };
    process.stdin.once("end", end);
    process.stdin.once("error", end);
  });
}
