// Reads session records (JSON lines) as a stream. Keeps numbers, ids and flags; no text is kept after its line is read.
import { createReadStream, readdirSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { resultTokens } from "./blocks.js";

const EDIT = new Set(["Edit", "Write", "MultiEdit", "NotebookEdit"]);
const LOOK = new Set(["Read", "Grep", "Glob", "LS", "NotebookRead", "WebFetch", "WebSearch", "ToolSearch"]);
const SHELL = new Set(["Bash", "PowerShell"]);
const CODE_FIELDS = new Set(["new_string", "old_string", "content", "new_source"]);
const READ_ONLY = new Set("ls cat head tail grep rg find wc pwd tree stat file dir type echo cd get-content get-childitem select-string".split(" "));
const GIT_READ = new Set("status log diff show blame grep ls-files".split(" "));
const TEST = /\b(npm (run )?test|pnpm (run )?test|yarn (run )?test|pytest|node [^\n]*--test|go test|cargo test|make test|mvn test|gradle test|dotnet test|vitest|jest)\b/;
const COMMIT = /\bgit\b[^\n;&|]*\bcommit\b/;
const RISKY = /auth|crypt|secret|password|payment|billing|migration|schema|deploy|\.github\/|infra\//i;
const NAMED = /`[^`\n]+`|[\w./\\-]*\w\.[A-Za-z]{1,5}\b|\b\w+\(\)|\b[a-z]+[A-Z]\w*\b|\b[A-Za-z]+_\w+\b/g;

export function listFiles(root, sub = "") {
  let entries;
  try {
    entries = readdirSync(join(root, sub), { withFileTypes: true });
  } catch (e) {
    if (sub === "") throw e;
    return [];
  }
  return entries.flatMap((e) => {
    const rel = sub === "" ? e.name : `${sub}/${e.name}`;
    if (e.isDirectory()) return listFiles(root, rel);
    return e.isFile() && e.name.endsWith(".jsonl") ? [rel] : [];
  }).sort();
}

/** Calls onLine(line, ended) for every line; ended is false for a last line with no line end. */
export async function eachLine(path, onLine) {
  let parts = [];
  for await (const chunk of createReadStream(path, { encoding: "utf8", highWaterMark: 1 << 20 })) {
    let from = 0;
    for (let at = chunk.indexOf("\n"); at >= 0; at = chunk.indexOf("\n", from)) {
      parts.push(chunk.slice(from, at));
      onLine(parts.join(""), true);
      parts = [];
      from = at + 1;
    }
    if (from < chunk.length) parts.push(chunk.slice(from));
  }
  if (parts.length > 0) onLine(parts.join(""), false);
}

export function shellLooksOnly(command) {
  if (command.includes(">")) return false;
  const pieces = command.split(/&&|\|\||[;|\n]/).map((s) => s.trim()).filter((s) => s !== "");
  return pieces.length > 0 && pieces.every((piece) => {
    const [first, ...rest] = piece.split(/\s+/);
    const name = first.toLowerCase();
    if (name === "git") return GIT_READ.has(rest[0]);
    if (name === "sed") return rest.includes("-n") && !rest.includes("-i");
    if (name === "find") return !rest.some((w) => w === "-delete" || w === "-exec");
    return READ_ONLY.has(name);
  });
}

const object = (v) => typeof v === "object" && v !== null && !Array.isArray(v);
const count = (v) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : 0);
const hash = (s) => createHash("sha1").update(s).digest("base64");

/** Length of all strings inside the input of a call, which the model wrote itself. */
function textLength(v) {
  if (typeof v === "string") return v.length;
  if (Array.isArray(v)) return v.reduce((n, x) => n + textLength(x), 0);
  if (!object(v)) return 0;
  return Object.values(v).reduce((n, x) => n + textLength(x), 0);
}

/** The same input gives the same text, whatever the order of its fields. */
const canonical = (v) =>
  Array.isArray(v) ? `[${v.map(canonical).join(",")}]`
    : object(v) ? `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canonical(v[k])}`).join(",")}}`
      : JSON.stringify(v);

function codeLength(v, key = "") {
  if (typeof v === "string") return CODE_FIELDS.has(key) ? v.length : 0;
  if (Array.isArray(v)) return v.reduce((n, x) => n + codeLength(x, key), 0);
  if (!object(v)) return 0;
  return Object.entries(v).reduce((n, [k, x]) => n + codeLength(x, k), 0);
}

export function usageOf(u) {
  const made = object(u.cache_creation) ? u.cache_creation : {};
  const w1 = count(made.ephemeral_1h_input_tokens);
  let w5 = count(made.ephemeral_5m_input_tokens);
  w5 += Math.max(0, count(u.cache_creation_input_tokens) - w1 - w5);
  return { input: count(u.input_tokens), read: count(u.cache_read_input_tokens), w5, w1, output: count(u.output_tokens) };
}

function addBlock(req, block, ids) {
  if (!object(block)) return;
  if (block.type === "text" || block.type === "thinking") {
    const text = typeof block[block.type] === "string" ? block[block.type] : "";
    const key = hash(`${block.type}\n${text}`);
    if (req.blocks.has(key)) return;
    req.blocks.add(key);
    if (block.type === "text") req.noteChars += text.length;
    return;
  }
  if (block.type !== "tool_use") return;
  const key = typeof block.id === "string" ? block.id : hash(canonical(block));
  if (req.blocks.has(key)) return;
  req.blocks.add(key);
  ids.set(key, req);
  const name = String(block.name);
  const input = object(block.input) ? block.input : {};
  const command = SHELL.has(name) && typeof input.command === "string" ? input.command : "";
  const tool = EDIT.has(name) ? "edit" : LOOK.has(name) || (command !== "" && shellLooksOnly(command)) ? "look" : SHELL.has(name) ? "run" : "other";
  req.tools.add(tool);
  const code = tool === "edit" ? codeLength(input) : 0;
  req.codeChars += code;
  req.noteChars += textLength(input) - code;
  if (tool === "look") req.lookCalls.push(hash(`${name}\n${canonical(input)}`));
  if (TEST.test(command)) req.test = true;
  if (COMMIT.test(command)) req.commit = true;
}

/** The kind of a step: what the most weighty tool call in it does. */
export const kindOf = (tools) => ["edit", "other", "run", "look"].find((k) => tools.has(k)) ?? "talk";

function taskOf(text) {
  // the length comes first: on a long unbroken string the search for names takes minutes
  return { easy: text.length <= 1200 && !RISKY.test(text) && new Set(text.match(NAMED) ?? []).size <= 3 };
}

/** The text a person typed, or undefined if the record is something else. */
function personText(rec) {
  if (rec.isMeta === true || rec.isCompactSummary === true || !object(rec.message)) return undefined;
  const c = rec.message.content;
  if (Array.isArray(c) && c.some((b) => b?.type === "tool_result")) return undefined;
  const text = typeof c === "string" ? c : Array.isArray(c) ? c.filter((b) => b?.type === "text").map((b) => String(b.text)).join("\n") : "";
  return text === "" || /^(<local-command-stdout>|\[Request interrupted)/.test(text) ? undefined : text;
}

export async function readFile(root, rel) {
  const parts = rel.split("/");
  const under = parts.indexOf("subagents");
  const stem = parts.at(-1).slice(0, -".jsonl".length);
  const file = {
    rel,
    project: parts.slice(0, under >= 1 ? under - 1 : -1).join("/"),
    requests: [],
    lines: 0,
    broken: 0,
    cutOff: 0,
    first: Infinity,
    last: -Infinity,
  };
  const byId = new Map();
  const toolIds = new Map();
  const answered = new Set();
  const chains = new Map();
  let lineNo = 0;

  const chainOf = (rec) => {
    const side = rec.isSidechain === true;
    const name = side ? `side:${typeof rec.agentId === "string" ? rec.agentId : ""}` : "main";
    let chain = chains.get(name);
    if (chain === undefined) chains.set(name, (chain = { name, sub: side || under >= 0 || stem.startsWith("agent-"), person: false, compacted: false, task: null }));
    return chain;
  };

  const assistant = (rec) => {
    const m = rec.message;
    if (!object(m) || !object(m.usage)) return;
    const usage = usageOf(m.usage);
    if (usage.input + usage.read + usage.w5 + usage.w1 + usage.output === 0) return;
    const id = [m.id, rec.requestId, rec.uuid].find((x) => typeof x === "string" && x !== "") ?? `${rel}:${lineNo}`;
    let req = byId.get(id);
    if (req === undefined) {
      const chain = chainOf(rec);
      const time = Date.parse(rec.timestamp);
      req = {
        id,
        chain: chain.name,
        sub: chain.sub,
        session: under >= 1 ? parts[under - 1] : typeof rec.sessionId === "string" ? rec.sessionId : stem,
        model: typeof m.model === "string" ? m.model : "",
        time: Number.isNaN(time) ? null : time,
        person: chain.person,
        compacted: chain.compacted,
        task: chain.task,
        blocks: new Set(),
        tools: new Set(),
        lookCalls: [],
        codeChars: 0,
        noteChars: 0,
        resultTokens: 0,
        test: false,
        commit: false,
      };
      chain.person = false;
      chain.compacted = false;
      byId.set(id, req);
      file.requests.push(req);
    }
    req.usage = usage; // several lines for one answer: the last usage counts
    if (Array.isArray(m.content)) for (const block of m.content) addBlock(req, block, toolIds);
  };

  const user = (rec) => {
    const c = rec.message?.content;
    if (Array.isArray(c)) {
      for (const b of c) {
        if (b?.type !== "tool_result" || answered.has(b.tool_use_id)) continue;
        answered.add(b.tool_use_id);
        const req = toolIds.get(b.tool_use_id);
        if (req !== undefined) req.resultTokens += resultTokens(b.content);
      }
    }
    if (rec.isCompactSummary === true) chainOf(rec).compacted = true;
    const text = personText(rec);
    if (text === undefined) return;
    const chain = chainOf(rec);
    chain.person = true;
    chain.task = taskOf(text);
  };

  await eachLine(join(root, rel), (line, ended) => {
    lineNo++;
    if (lineNo === 1 && line.charCodeAt(0) === 0xfeff) line = line.slice(1); // a byte-order mark
    if (line.trim() === "") return;
    file.lines++;
    let rec;
    try {
      rec = JSON.parse(line);
    } catch {
      rec = undefined;
    }
    if (!object(rec)) {
      // a last line without a line end is most likely still being written
      if (ended) file.broken++;
      else file.cutOff++;
      return;
    }
    const time = Date.parse(rec.timestamp);
    if (!Number.isNaN(time)) {
      file.first = Math.min(file.first, time);
      file.last = Math.max(file.last, time);
    }
    if (rec.type === "assistant") assistant(rec);
    else if (rec.type === "user") user(rec);
    else if (rec.type === "system" && rec.subtype === "compact_boundary") chainOf(rec).compacted = true;
  });
  for (const req of file.requests) delete req.blocks;
  return file;
}

/**
 * All files under root as conversations. A message that stands in several files (a resumed or forked session) is
 * owned by the oldest of them; the others keep it, marked `copy`, so that the next request knows what came before it.
 */
export async function readRecords(root) {
  const files = [];
  let unreadable = 0;
  for (const rel of listFiles(root)) {
    try {
      files.push(await readFile(root, rel));
    } catch {
      unreadable++;
    }
  }
  files.sort((a, b) => order(a.first, b.first) || order(a.last, b.last) || order(a.rel, b.rel));
  const owned = new Map();
  const chains = [];
  for (const file of files) {
    const here = new Map();
    for (const req of file.requests) {
      const first = owned.get(req.id);
      if (first === undefined) owned.set(req.id, req);
      else if (req.usage.output > first.usage.output) first.usage = req.usage;
      let chain = here.get(req.chain);
      if (chain === undefined) here.set(req.chain, (chain = { project: file.project, sub: req.sub, requests: [] }));
      chain.requests.push(first === undefined ? req : { ...first, copy: true, original: first });
    }
    chains.push(...here.values());
  }
  for (const chain of chains) for (const r of chain.requests) if (r.copy) r.usage = r.original.usage;
  const sum = (key) => files.reduce((n, f) => n + f[key], 0);
  return { chains, files: files.length, unreadable, lines: sum("lines"), broken: sum("broken"), cutOff: sum("cutOff") };
}

const order = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
