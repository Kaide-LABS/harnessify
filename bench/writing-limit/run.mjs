// Runs the sessions of the first test (SPEC.md 12, docs/writing-limit/TEST_PLAN_1.md).
//   node bench/writing-limit/run.mjs --dry [--cap 5]     a script in place of the model, costs nothing
//   node bench/writing-limit/run.mjs --pilot | --scored  paid
// The same command again goes on where it stopped: a session with a record is not run again.
import { spawn, execFileSync } from "node:child_process";
import { appendFileSync, cpSync, createWriteStream, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { gzipSync } from "node:zlib";
import { HERE, REPO, TASKS, WORK, checks, git, measure, solve, start } from "./tasks.mjs";
import { standIn } from "./stand-in.mjs";
import { MODEL, SENTENCE, VERSION, canary, planOf } from "./canary.mjs";

const { values: o } = parseArgs({ options: { dry: { type: "boolean" }, pilot: { type: "boolean" }, scored: { type: "boolean" }, cap: { type: "string", default: "53" }, repeats: { type: "string", default: "2" }, "raw-again": { type: "boolean" } } });
const CAP = Math.min(53, Number(o.cap)); // dollars at list price, everything together
const ONE = o.dry ? 1.5 : 3; // the most one session may cost
const AT_ONCE = 3;
const EFFORT = "medium";
const PRICE = { "claude-sonnet-5-6": [2, 4, 0.1, 10], "claude-haiku-5-5": [0.1, 0.2, 0.01, 0.5], "claude-opus-5-6": [4, 8, 0.2, 20], "claude-opus-5-5": [4, 8, 0.2, 20] }; // input, one-hour write, read, output
const RUNS = join(WORK, o.dry ? `dry-${CAP}` : "paid");
const RESULTS = o.dry ? join(RUNS, "results") : join(HERE, "results/paid");
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const sum = (list, f) => list.reduce((n, x) => n + f(x), 0);
const log = (text) => {
  const line = `${new Date().toISOString().slice(11, 19)} ${text}`;
  console.log(line);
  appendFileSync(join(RUNS, "log.txt"), `${line}\n`);
};

const records = () => readdirSync(RESULTS).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(readFileSync(join(RESULTS, f), "utf8")));
const spent = () => sum(records(), (r) => r.cost_usd);
let running = 0;

/** What a session cost, from its own records. Needed when it ended without a last line. */
function costFromFiles(home) {
  const usage = new Map();
  const look = (dir) => {
    for (const e of existsSync(dir) ? readdirSync(dir, { withFileTypes: true }) : []) {
      if (e.isDirectory()) look(join(dir, e.name));
      else if (e.name.endsWith(".jsonl")) for (const l of readFileSync(join(dir, e.name), "utf8").split("\n")) {
        try {
          const m = JSON.parse(l).message;
          if (m?.usage && m.id) usage.set(m.id, m);
        } catch {}
      }
    }
  };
  look(join(home, ".claude/projects"));
  return sum([...usage.values()], ({ model, usage: u }) => {
    const [i, w, r, out] = PRICE[model] ?? PRICE[MODEL];
    return ((u.input_tokens ?? 0) * i + (u.cache_creation_input_tokens ?? 0) * w + (u.cache_read_input_tokens ?? 0) * r + (u.output_tokens ?? 0) * out) / 1e6;
  });
}

const SECRET = /sk-ant-[\w-]+|gh[pousr]_\w{20,}|github_pat_\w+|eyJ[\w-]{10,}\.[\w-]+\.[\w-]*|AKIA[A-Z0-9]{16}/g;
const MAIL = /[a-z0-9][\w.+-]*@(?!anthropic\.com|example\.)[\w-]+(\.[\w-]+)*\.(com|org|net|io|dev|ai|edu|gov|de|ca)\b/gi;
const scrub = (text) => text.replaceAll(`${REPO}/`, "").replace(SECRET, "<secret>").replace(MAIL, "<mail>");
/** What is kept of a session for others to read: what was said and done, no thinking, no ids, long outputs cut. */
function transcript(events) {
  const cut = (v) => (typeof v === "string" ? (v.length > 3000 ? `${v.slice(0, 3000)} … (${v.length} characters)` : v) : Array.isArray(v) ? v.map((x) => cut(x.text ?? "")) : v);
  const kept = [];
  for (const e of events) {
    if (e.type === "assistant") for (const c of e.message.content) {
      if (c.type === "text") kept.push({ message: e.message.id, sub: e.parent_tool_use_id !== null, text: c.text });
      if (c.type === "tool_use") kept.push({ message: e.message.id, sub: e.parent_tool_use_id !== null, tool: c.name, input: c.input });
    }
    if (e.type === "user" && Array.isArray(e.message.content)) for (const c of e.message.content) if (c.type === "tool_result") kept.push({ result: cut(c.content), error: c.is_error === true });
    if (e.type === "system" && e.subtype === "hook_response" && e.stdout) kept.push({ hook: e.hook_name, output: e.stdout });
    if (e.type === "system" && e.content) kept.push({ notice: cut(e.content) });
    if (e.type === "result") kept.push({ end: e.subtype, turns: e.num_turns, cost: e.total_cost_usd });
  }
  return kept.map((k) => JSON.stringify(k, (_, v) => (typeof v === "string" ? scrub(v) : v))).join("\n"); // before it is JSON, so that it stays JSON
}

/** The stand-in: plans, writes a prepared solution, tests nothing. LS writes the careless one, so that the arms differ. */
function script(id, arm, dir) {
  solve(id, dir, arm === "LS");
  const changed = git(dir, "status", "--porcelain", "-uall").split("\n").map((l) => l.trim().split(/\s+/));
  const usage = (k) => ({ cache_creation_input_tokens: 15_000 * k, cache_creation: { ephemeral_1h_input_tokens: 15_000 * k, ephemeral_5m_input_tokens: 0 }, cache_read_input_tokens: 200_000, output_tokens: 4_500 * k + 500 * (dir.length % 7) });
  const steps = changed.map(([mark, path]) => {
    const content = readFileSync(join(dir, path), "utf8");
    return mark === "??" ? { type: "tool_use", name: "Write", input: { file_path: `/work/project/${path}`, content } } : { type: "tool_use", name: "Bash", input: { command: `cat > ${path} <<'WL_END'\n${content}WL_END`, description: "write" } };
  });
  if (arm !== "S") steps.unshift({ type: "tool_use", name: "Bash", input: { command: `hfy-limit plan --lines 400 --kind feature${arm === "L" ? "" : "; ls"}`, description: "plan" } });
  return (_, n) => ({ blocks: n < steps.length ? [steps[n]] : [{ type: "text", text: "done" }], usage: usage(arm === "L" ? 1 : 1.2) });
}

async function session(plan) {
  const { id, arm, task } = plan;
  const box = join(RUNS, id);
  rmSync(box, { recursive: true, force: true });
  mkdirSync(join(box, "home/.config/hfy-limit"), { recursive: true });
  cpSync(start(task), join(box, "project"), { recursive: true });
  if (arm !== "S") writeFileSync(join(box, "home/.config/hfy-limit/config.json"), JSON.stringify({ repos: { "/work/project": { mode: "limit", sentence: arm === "LS", after_refusals: "accept", factor: 1 } } }));
  const request = readFileSync(join(HERE, "tasks", task, "request.md"), "utf8").trim() + "\n\nNobody can answer questions while you work. Where something is open, decide it yourself." + (arm === "S" ? `\n\n${SENTENCE}` : "");
  // A clean set of variables: nothing of the session that runs this test, no keys of other services.
  const env = {
    PATH: "/opt/node22/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin", HOME: "/work/home", LANG: "C.UTF-8", TERM: "dumb",
    ...Object.fromEntries(["HTTPS_PROXY", "NO_PROXY"].filter((k) => process.env[k]).map((k) => [k, process.env[k]])),
    NODE_EXTRA_CA_CERTS: "/opt/wl-ca.crt", SSL_CERT_FILE: "/opt/wl-ca.crt", DISABLE_AUTOUPDATER: "1", CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1", ENABLE_PROMPT_CACHING_1H: "1",
  };
  let model = null;
  if (o.dry) {
    const solved = join(box, "solved");
    cpSync(start(task), solved, { recursive: true });
    model = await standIn(script(task, arm, solved));
    Object.assign(env, { ANTHROPIC_BASE_URL: model.url, ANTHROPIC_API_KEY: "none" });
  }
  const args = ["claude", "-p", request, "--model", MODEL, "--effort", EFFORT, "--output-format", "stream-json", "--verbose", "--include-hook-events", "--max-budget-usd", String(ONE), "--permission-mode", "acceptEdits", "--allowedTools", "Bash", "--disallowedTools", "WebFetch,WebSearch", "--strict-mcp-config", "--setting-sources", "user,project,local"];
  const began = Date.now();
  const errors = [];
  await new Promise((ok) => {
    const p = spawn("unshare", ["-m", "-p", "-f", "--mount-proc", "--propagation", "private", "sh", join(HERE, "session.sh"), box, arm, "--", ...args], { env, stdio: ["ignore", "pipe", "pipe"] });
    p.stdout.pipe(createWriteStream(join(box, "out.jsonl")));
    p.stderr.on("data", (d) => errors.push(d));
    const stop = setTimeout(() => p.kill("SIGKILL"), 60 * 60_000);
    p.on("close", () => (clearTimeout(stop), ok()));
  });
  await sleep(200);
  model?.close();
  return finish(plan, box, (Date.now() - began) / 1000, errors.join("").slice(0, 500));
}

/** What was written and what was said, for others to read. */
function raw(id, project, events) {
  git(project, "add", "-A");
  mkdirSync(join(RESULTS, "raw"), { recursive: true });
  const patch = git(project, "diff", "--cached", git(project, "rev-list", "--max-parents=0", "HEAD"));
  writeFileSync(join(RESULTS, "raw", `${id}.patch.gz`), gzipSync(scrub(`${patch}\n`)));
  writeFileSync(join(RESULTS, "raw", `${id}.jsonl.gz`), gzipSync(transcript(events)));
}
const read = (box) => readFileSync(join(box, "out.jsonl"), "utf8").split("\n").flatMap((l) => {
  try {
    return [JSON.parse(l)];
  } catch {
    return [];
  }
});

async function finish(plan, box, seconds, errors) {
  const { id, arm, task } = plan;
  const all = readFileSync(join(box, "out.jsonl"), "utf8");
  const events = all.split("\n").flatMap((l) => {
    try {
      return [JSON.parse(l)];
    } catch {
      return [];
    }
  });
  const end = events.findLast((e) => e.type === "result");
  const usage = Object.values(end?.modelUsage ?? {});
  const tokens = { input: sum(usage, (u) => u.inputTokens), cache_write: sum(usage, (u) => u.cacheCreationInputTokens), cache_read: sum(usage, (u) => u.cacheReadInputTokens), output: sum(usage, (u) => u.outputTokens) };
  const write5m = end?.usage?.cache_creation?.ephemeral_5m_input_tokens ?? null;
  const listed = sum(Object.entries(end?.modelUsage ?? {}), ([m, u]) => {
    const [i, w, r, out] = PRICE[m.replace(/\[.*/, "")] ?? PRICE[MODEL];
    return (u.inputTokens * i + u.cacheCreationInputTokens * w + u.cacheReadInputTokens * r + u.outputTokens * out) / 1e6;
  });
  const cost = end ? Math.max(end.total_cost_usd, listed) : costFromFiles(join(box, "home"));
  const said = `${end?.result ?? ""} ${errors}`;
  const limited = (!end || end.is_error) && /usage limit|limit reached|rate.?limit|overloaded|\b(429|529)\b/i.test(said);
  const crashed = !end || (end.is_error && end.subtype !== "error_max_budget_usd");
  const project = join(box, "project");
  const state = join(box, "home/.local/state/hfy-limit");
  const ledger = existsSync(state) ? readdirSync(state).map((d) => join(state, d, "ledger.jsonl")).filter((f) => existsSync(f)).flatMap((f) => readFileSync(f, "utf8").trim().split("\n").map((l) => JSON.parse(l))) : [];
  const seen = canary(arm, events, all, ledger);
  const record = {
    ...plan, model: MODEL, version: VERSION, effort: EFFORT, cost_usd: cost, cost_cli: end?.total_cost_usd ?? null, cost_listed: listed, models: Object.keys(end?.modelUsage ?? {}), tokens, write5m,
    turns: end?.num_turns ?? null, seconds: Math.round(seconds), end: end?.subtype ?? "none", crashed, limited, canary: seen, valid: !crashed && seen.ok, errors: scrub(errors), said: crashed ? scrub(said).slice(0, 300) : undefined,
  };
  if (!crashed) {
    const [hidden, size] = [await checks(task, project), await measure(project)];
    Object.assign(record, { checks: hidden.map((c) => ({ ...c, why: c.why && scrub(c.why) })), measure: size, plan: planOf(events), ledger });
    raw(id, project, events);
  }
  writeFileSync(join(RESULTS, `${id}.json`), `${JSON.stringify(record, null, 1)}\n`);
  const n = record.checks?.filter((c) => c.pass).length;
  log(`${id}: ${cost.toFixed(2)} dollars, ${record.end}, checks ${n}/${record.checks?.length}, size ${record.measure?.code_nc}, ${record.valid ? "valid" : `NOT VALID (${seen.why.join("; ") || record.said})`}; all together ${spent().toFixed(2)}`);
  return record;
}

/** May one more session start? None once 90 percent is passed, and none that could take the sum above the cap. */
const affordable = () => spent() < 0.9 * CAP && spent() + ONE * (running + 1) <= CAP;

/** Runs a session unless there is a record; waits through a usage limit; gives null if the cap forbids it. */
async function one(plan) {
  for (let wait = 0; ; wait++) {
    const file = join(RESULTS, `${plan.id}.json`);
    if (existsSync(file)) {
      const r = JSON.parse(readFileSync(file, "utf8"));
      if (!r.limited) return r;
      writeFileSync(join(RESULTS, `${plan.id}.limited-${Date.now()}.json`), JSON.stringify(r));
      rmSync(file);
    }
    while (!affordable() && running > 0 && spent() < 0.9 * CAP) await sleep(1000); // a session at work may turn out cheaper
    if (!affordable()) return null;
    running++;
    try {
      const r = await session(plan);
      if (!r.limited) return r;
    } finally {
      running--;
    }
    log(`${plan.id}: a usage limit; waiting`);
    await sleep(Math.min(30, 5 * (wait + 1)) * 60_000);
  }
}

/** One task, one repeat, all arms. A session that is not valid is run once more. */
async function block(phase, task, repeat, arms, turn) {
  // A block begins only if all its sessions fit at their dearest, so that a stop leaves whole comparisons.
  const open = arms.filter((arm) => !existsSync(join(RESULTS, `${phase}-${task}-${repeat}-${arm}.json`))).length;
  if (open > 0 && (spent() >= 0.9 * CAP || spent() + ONE * open > CAP)) return false;
  const order = arms.map((_, i) => arms[(i + turn) % arms.length]);
  const plans = order.map((arm, i) => ({ id: `${phase}-${task}-${repeat}-${arm}`, phase, task, repeat, arm, place: i + 1, attempt: 1 }));
  // They begin a little apart, so that the first one fills the shared cache; which arm is first changes from block to block.
  const got = await Promise.all(plans.map(async (p, i) => (await sleep(i * (o.dry ? 100 : 15_000)), one(p))));
  for (const [i, r] of got.entries()) if (r !== null && !r.valid) got[i] = await one({ ...plans[i], id: `${plans[i].id}-again`, attempt: 2 });
  return got.every((r) => r !== null);
}

mkdirSync(RESULTS, { recursive: true });
mkdirSync(RUNS, { recursive: true });
const version = execFileSync("claude", ["--version"], { encoding: "utf8" }).split(" ")[0];
if (version !== VERSION) throw new Error(`Claude Code ${version} is here, ${VERSION} is pinned`);
// The limit as merged, without its tests, in a place of its own: a tested session sees it only in the arms that use it.
const TOOL = "fe602fc";
rmSync("/opt/hfy", { recursive: true, force: true });
mkdirSync("/opt/hfy");
execFileSync("sh", ["-c", `git -C "$1" archive ${TOOL} package.json src/limit src/git.ts | tar x -C /opt/hfy && rm -f /opt/hfy/src/limit/*.test.ts /opt/hfy/src/limit/testkit.ts /opt/hfy/src/limit/meddle.mjs`, "sh", REPO]);
if (process.env.NODE_EXTRA_CA_CERTS) cpSync(process.env.NODE_EXTRA_CA_CERTS, "/opt/wl-ca.crt");
// Sessions that were at work when an earlier run was killed: their money counts.
for (const id of readdirSync(RUNS)) {
  const box = join(RUNS, id);
  if (existsSync(join(box, "out.jsonl")) && !existsSync(join(RESULTS, `${id}.json`)) && !["results", "log.txt"].includes(id)) {
    const [phase, task, repeat, arm] = id.split("-");
    writeFileSync(join(RESULTS, `${id}.json`), `${JSON.stringify({ id, phase, task, repeat: Number(repeat), arm, crashed: true, valid: false, cost_usd: costFromFiles(join(box, "home")), canary: { ok: false, why: ["the run was broken off"] } }, null, 1)}\n`);
  }
}
const ARMS = ["S", "L", "LS"];
let whole = true;
if (o["raw-again"]) for (const r of records()) if (!r.crashed) raw(r.id, join(RUNS, r.id, "project"), read(join(RUNS, r.id)));
if (o.pilot) whole = (await block("pilot", "rooms", 1, ARMS, 0)) && (await block("pilot", "cron", 1, ["L"], 0));
if (o.scored || o.dry) {
  let turn = 0;
  for (let repeat = 1; whole && repeat <= Number(o.repeats); repeat++) for (const task of Object.keys(TASKS)) if (whole) whole = await block("run", task, repeat, ARMS, turn++);
}
log(whole ? `all done; ${spent().toFixed(2)} dollars` : `STOPPED by the cap of ${CAP} dollars; ${spent().toFixed(2)} spent, ${records().length} sessions`);
