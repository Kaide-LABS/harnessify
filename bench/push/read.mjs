// Figures of one run, from Claude Code's own records in the empty home and from hfy's log. Taken over from the test of whole jobs (branch test/whole-jobs, docs/results/whole-jobs-raw). Prices: src/cost/prices.json.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const PRICES = JSON.parse(readFileSync(new URL("../../src/cost/prices.json", import.meta.url), "utf8")).models;
const priceOf = (model) => PRICES[model.toLowerCase().replace(/\[1m\]$/, "").replace(/-\d{8}$/, "")] ?? PRICES["claude-opus-5-6"];
const under = (dir) => (existsSync(dir) ? readdirSync(dir, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".jsonl")).sort().map((f) => join(dir, f)) : []);
const lines = (file) => readFileSync(file, "utf8").split("\n").flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } });
const length = (c) => (typeof c === "string" ? c.length : (c ?? []).reduce((n, x) => n + (typeof x.text === "string" ? x.text.length : JSON.stringify(x).length), 0));

const SEARCH = /^(?:grep|rg|egrep|fgrep|ag|find|ls|tree|fd|git\s+(?:grep|ls-files|log|blame))\b/, READ = /^(?:cat|head|tail|sed\s+-n|less|awk|nl|bat|git\s+show)\b/;
/** What a tool call is for. A shell line counts by its first part that is not only a change of folder or an echo; a pipe counts by its first command. */
export function kindOf(name, input) {
  if (/__find$|__get$/.test(name)) return "find";
  if (name === "Grep" || name === "Glob") return "search";
  if (name === "Read") return "read";
  if (name === "Edit" || name === "Write" || name === "NotebookEdit") return "edit";
  if (name === "Bash") {
    const parts = String(input.command ?? "").split(/&&|\|\||;|\n/).map((p) => p.trim()).filter((p) => p && !/^(?:cd|echo|export|set|true|#|[A-Z_]+=\S*$)/.test(p));
    if (parts.some((p) => /^(?:cat|tee)\s*>|<<|^sed\s+-i|^python3?\s+-\s*</.test(p) && />|-i|<</.test(p))) return "edit";
    if (parts.length > 0 && parts.every((p) => SEARCH.test(p) || READ.test(p) || /^(?:wc|sort|git\s+(?:status|diff))\b/.test(p))) return parts.some((p) => SEARCH.test(p)) ? "search" : "read";
    return "run";
  }
  return "other";
}
/** The files a call reads: one for Read; for the shell the paths behind cat, head, tail, sed -n. */
const filesOf = (name, input) => (name === "Read" ? [String(input.file_path)] : [...String(input.command ?? "").matchAll(/\b(?:cat|head|tail|sed\s+-n|nl)\b([^|;&\n]*)/g)].flatMap((m) => m[1].split(/\s+/).filter((w) => /\/|\.\w{1,5}$/.test(w) && !/^['"-]/.test(w))));

/** The conversations of a run: one for the main one and one for each helper. */
function chains(box) {
  const all = new Map();
  for (const file of under(join(box, "home/.claude/projects"))) for (const l of lines(file)) {
    if (l.type !== "assistant" && l.type !== "user") continue;
    const id = l.isSidechain ? `helper ${l.agentId ?? file}` : "main";
    if (!all.has(id)) all.set(id, { requests: [], byId: new Map(), callers: new Map() });
    const c = all.get(id);
    if (l.type === "assistant") {
      const u = l.message?.usage, key = l.message?.id;
      if (!u || !key) continue;
      let r = c.byId.get(key);
      if (r === undefined) { r = { model: l.message.model, at: l.timestamp, blocks: new Map(), results: [] }; c.byId.set(key, r); c.requests.push(r); }
      r.usage = u;
      for (const b of l.message.content ?? []) r.blocks.set(b.id ?? `${b.type}${b.text ?? b.thinking ?? b.data ?? ""}`, b);
    } else if (Array.isArray(l.message?.content)) for (const b of l.message.content) if (b.type === "tool_result") {
      const r = c.requests.find((x) => x.blocks.has(b.tool_use_id));
      const call = r?.blocks.get(b.tool_use_id);
      if (call) r.results.push({ kind: kindOf(call.name, call.input), size: length(b.content), error: b.is_error === true });
    }
  }
  for (const c of all.values()) c.requests = c.requests.filter((r) => (r.usage.input_tokens ?? 0) + (r.usage.cache_creation_input_tokens ?? 0) + (r.usage.cache_read_input_tokens ?? 0) + (r.usage.output_tokens ?? 0) > 0 && r.model !== "<synthetic>");
  return all;
}

export function records(box, end) {
  const money = {}, tokens = {}, calls = {}, perRequest = [];
  const give = (what, usd) => (money[what] = (money[what] ?? 0) + usd);
  let listed = 0, warm = 0, requests = 0, finds = 0, gets = 0, searchesAfter = 0, readsAfter = 0, searchesBefore = 0, answered = false, helpers = 0, hour = 0;
  const seen = new Set(), questions = [], steps = [];
  for (const [id, c] of chains(box)) {
    if (id !== "main") helpers++;
    let had = {}, before = null; // tokens of the conversation by what brought them
    for (const [i, r] of c.requests.entries()) {
      const p = priceOf(r.model), u = r.usage;
      const input = u.input_tokens ?? 0, read = u.cache_read_input_tokens ?? 0, w1 = u.cache_creation?.ephemeral_1h_input_tokens ?? 0, w5 = Math.max(0, (u.cache_creation_input_tokens ?? 0) - w1), out = u.output_tokens ?? 0;
      const ctx = input + read + w1 + w5, thinking = u.output_tokens_details?.thinking_tokens ?? 0;
      const t = (tokens[r.model] ??= { input: 0, written: 0, read: 0, output: 0, thinking: 0 });
      t.input += input; t.written += w1 + w5; t.read += read; t.output += out; t.thinking += thinking;
      requests++;
      listed += (input * p.input + read * p.read + w5 * p.write5m + w1 * p.write1h + out * p.output) / 1e6;
      hour += ((w5 + w1) * (p.write1h - p.write5m)) / 1e6;
      if (i === 0) warm += (read * (p.write5m - p.read)) / 1e6; // read from what an earlier conversation left: priced as if it had to be stored
      // the context, by what brought it
      const fresh = {};
      if (before === null) fresh.start = ctx;
      else if (ctx > before.ctx) {
        const own = Math.min(ctx - before.ctx, before.out), rest = ctx - before.ctx - own, size = before.results.reduce((n, x) => n + x.size, 0);
        if (own > 0) fresh.own = own;
        if (size === 0) fresh.other = rest; else for (const x of before.results) fresh[x.kind] = (fresh[x.kind] ?? 0) + (rest * x.size) / size;
      }
      const old = Object.values(had).reduce((n, x) => n + x, 0), oldNow = before === null ? 0 : Math.min(ctx, before.ctx), scale = old > 0 ? oldNow / old : 0;
      for (const k of Object.keys(had)) had[k] *= scale;
      const oldRead = Math.min(read, oldNow), all = (input * p.input + read * p.read + w5 * p.write5m + w1 * p.write1h) / 1e6 + (i === 0 ? (read * (p.write5m - p.read)) / 1e6 : 0);
      const carrying = (oldRead * p.read) / 1e6, storing = all - carrying, news = Object.values(fresh).reduce((n, x) => n + x, 0);
      for (const [k, n] of Object.entries(had)) if (oldNow > 0) give(`carry ${k}`, (carrying * n) / oldNow);
      if (news > 0) for (const [k, n] of Object.entries(fresh)) give(`store ${k}`, (storing * n) / news); else give("store other", storing);
      for (const [k, n] of Object.entries(fresh)) had[k] = (had[k] ?? 0) + n;
      // what was written
      const blocks = [...r.blocks.values()], sizes = {};
      for (const b of blocks) if (b.type === "text") sizes.text = (sizes.text ?? 0) + b.text.length; else if (b.type === "tool_use") { const k = kindOf(b.name, b.input); sizes[k] = (sizes[k] ?? 0) + JSON.stringify(b.input).length + 40; }
      const total = Object.values(sizes).reduce((n, x) => n + x, 0);
      give("write thinking", (thinking * p.output) / 1e6);
      if (total === 0) give("write text", ((out - thinking) * p.output) / 1e6); else for (const [k, n] of Object.entries(sizes)) give(`write ${k}`, (((out - thinking) * n) / total) * p.output / 1e6);
      for (const b of blocks) if (b.type === "tool_use") {
        const k = kindOf(b.name, b.input);
        calls[b.name] = (calls[b.name] ?? 0) + 1;
        if (id === "main") {
          if (/__find$/.test(b.name)) { finds++; questions.push(b.input); }
          if (/__get$/.test(b.name)) gets++;
          if (k === "search") answered ? searchesAfter++ : searchesBefore++;
          const files = k === "read" || k === "search" || k === "run" ? filesOf(b.name, b.input) : [];
          if (answered && files.length > 0) { readsAfter++; files.forEach((f) => seen.add(f)); }
          steps.push(`${i + 1} ${k}`);
        }
      }
      if (r.results.some((x) => x.kind === "find" && !x.error)) answered = true;
      perRequest.push({ chain: id === "main" ? "main" : "helper", model: r.model, input, w5, w1, read, out, thinking });
      before = { ctx, out, results: r.results };
    }
  }
  const skip = existsSync(join(box, "log-before.txt")) ? Number(readFileSync(join(box, "log-before.txt"), "utf8")) : 0;
  const log = under(join(box, "home/.local/state/harnessify/log")).flatMap(lines).slice(skip);
  const scout = { usd: log.reduce((n, e) => n + e.usd, 0), questions: log.map((e) => ({ path: e.path, ms: e.ms, tokens: e.tokens, usd: e.usd })) };
  const claude = end?.total_cost_usd ?? listed;
  return { cold: claude + scout.usd + warm, warm, listed, hour, scout, tokens, requests, helpers, finds, gets, questions, calls, searchesBefore, searchesAfter, readsAfter, filesAfter: seen.size, money, steps, perRequest };
}
