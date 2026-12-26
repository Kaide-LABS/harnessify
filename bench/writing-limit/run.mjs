// Runs the sessions of the look (bench/writing-limit/LOOK.md). The state that ran the first test is commit 3820bc8.
//   node bench/writing-limit/run.mjs --dry [--cap 5]     a script in place of the model, costs nothing
//   node bench/writing-limit/run.mjs --calls             paid: the three calls for cents
//   node bench/writing-limit/run.mjs --look [--without-O]  paid: the 24 sessions
// The same command again goes on where it stopped: a session with a record is not run again.
import { spawn, spawnSync, execFileSync } from "node:child_process";
import { appendFileSync, cpSync, createWriteStream, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { gzipSync } from "node:zlib";
import { HERE, REPO, TASKS, WORK, checks, git, measure, solve, start } from "./tasks.mjs";
import { standIn } from "./stand-in.mjs";
import { MODEL, VERSION, canary } from "./canary.mjs";
import { CALLS, JOBS, WAYS, casesOf, countdown, countdownEnv, wanted } from "./look.mjs";

const { values: o } = parseArgs({ options: { dry: { type: "boolean" }, calls: { type: "boolean" }, look: { type: "boolean" }, "without-O": { type: "boolean" }, cap: { type: "string", default: "12" } } });
const CAP = Math.min(12, Number(o.cap)); // dollars at list price, everything together
const ONE = 1; // the most one session may cost
const PRICE = { "claude-sonnet-5-6": [2, 4, 0.1, 10], "claude-haiku-5-5": [0.1, 0.2, 0.01, 0.5], "claude-opus-5-6": [4, 8, 0.2, 20], "claude-opus-5-5": [4, 8, 0.2, 20] }; // input, one-hour write, read, output
const RUNS = join(WORK, o.dry ? `dry-${CAP}` : "look");
const RESULTS = o.dry ? join(RUNS, "results") : join(HERE, "results/look");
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

/** The stand-in: writes a prepared solution, tests nothing. X writes the careless one and is the dearest, O is the cheapest, so that the ways differ. */
function script(plan, dir, seen) {
  const k = { S: 1.2, O: 0.9, W: 1, X: 1.3 }[plan.arm] ?? 1;
  const usage = (n) => ({ input_tokens: 2, cache_creation_input_tokens: n === 0 ? 630 : 15_000 * k, cache_creation: { ephemeral_1h_input_tokens: n === 0 ? 630 : 15_000 * k, ephemeral_5m_input_tokens: 0 }, cache_read_input_tokens: 21_000, output_tokens: 4_500 * k, output_tokens_details: { thinking_tokens: 1_000 * k } });
  const steps = [];
  if (plan.phase === "look") {
    solve(plan.task, dir, plan.arm === "X");
    for (const [mark, path] of git(dir, "status", "--porcelain", "-uall").split("\n").map((l) => l.trim().split(/\s+/))) {
      const content = readFileSync(join(dir, path), "utf8");
      steps.push(mark === "??" ? { type: "tool_use", name: "Write", input: { file_path: `/work/project/${path}`, content } } : { type: "tool_use", name: "Bash", input: { command: `cat > ${path} <<'WL_END'\n${content}WL_END`, description: "write" } });
    }
  }
  return (asked, n, headers) => {
    seen.push({ text: asked.messages.find((m) => m.role === "user").content.findLast((c) => c.type === "text").text, output_config: asked.output_config, beta: /task-budgets-2026-03-13/.test(headers["anthropic-beta"]), tools: asked.tools.map((t) => t.name) });
    return { blocks: n < steps.length ? [steps[n]] : [{ type: "text", text: "done" }], usage: usage(n) };
  };
}

async function session(plan) {
  const { id, arm, task } = plan;
  const box = join(RUNS, id);
  rmSync(box, { recursive: true, force: true });
  mkdirSync(join(box, "home"), { recursive: true });
  cpSync(start(task), join(box, "project"), { recursive: true });
  const request = plan.ask ?? wanted(readFileSync(join(HERE, "tasks", task, "request.md"), "utf8"), task, arm);
  const { effort } = WAYS[arm] ?? { effort: "low" };
  // A clean set of variables: nothing of the session that runs this test, no keys of other services.
  const env = {
    PATH: "/opt/node22/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin", HOME: "/work/home", LANG: "C.UTF-8", TERM: "dumb",
    ...Object.fromEntries(["HTTPS_PROXY", "NO_PROXY"].filter((k) => process.env[k]).map((k) => [k, process.env[k]])),
    NODE_EXTRA_CA_CERTS: "/opt/wl-ca.crt", SSL_CERT_FILE: "/opt/wl-ca.crt", DISABLE_AUTOUPDATER: "1", CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1", ENABLE_PROMPT_CACHING_1H: "1",
    ...(plan.total ? countdownEnv(plan.total) : {}),
  };
  let model = null;
  const seen = [];
  if (o.dry) {
    const solved = join(box, "solved");
    cpSync(start(task), solved, { recursive: true });
    model = await standIn(script(plan, solved, seen));
    Object.assign(env, { ANTHROPIC_BASE_URL: model.url, ANTHROPIC_API_KEY: "none" });
  }
  const args = ["claude", "-p", request, "--model", MODEL, "--effort", effort, "--output-format", "stream-json", "--verbose", "--include-hook-events", "--max-budget-usd", String(plan.phase === "call" ? 0.1 : ONE), "--permission-mode", "acceptEdits", "--allowedTools", "Bash", "--disallowedTools", "WebFetch,WebSearch,Agent", ...(plan.phase === "call" ? ["--tools", "Bash"] : []), "--strict-mcp-config", "--setting-sources", "user,project,local"];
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
  return finish(plan, box, (Date.now() - began) / 1000, errors.join("").slice(0, 500), request, seen);
}

/** What was written and what was said, for others to read. */
function raw(id, project, events) {
  git(project, "add", "-A");
  mkdirSync(join(RESULTS, "raw"), { recursive: true });
  const patch = git(project, "diff", "--cached", git(project, "rev-list", "--max-parents=0", "HEAD"));
  writeFileSync(join(RESULTS, "raw", `${id}.patch.gz`), gzipSync(scrub(`${patch}\n`)));
  writeFileSync(join(RESULTS, "raw", `${id}.jsonl.gz`), gzipSync(transcript(events)));
}
/** The session record: what was asked, the effort, and the usage of each request. */
function recordOf(home) {
  const dir = join(home, ".claude/projects");
  const lines = (existsSync(dir) ? readdirSync(dir, { recursive: true }) : []).filter((f) => f.endsWith(".jsonl")).flatMap((f) => readFileSync(join(dir, f), "utf8").split("\n")).flatMap((l) => {
    try {
      return [JSON.parse(l)];
    } catch {
      return [];
    }
  });
  const own = lines.filter((l) => l.type === "assistant" && l.message.model !== "<synthetic>");
  const first = lines.find((l) => l.type === "user" && !l.isMeta)?.message.content;
  const usage = [...new Map(own.map((l) => [l.message.id, l.message.usage])).values()].map((u) => ({ input: u.input_tokens, cache_write: u.cache_creation_input_tokens, cache_read: u.cache_read_input_tokens, output: u.output_tokens, thinking: u.output_tokens_details?.thinking_tokens ?? null }));
  return { asked: typeof first === "string" ? first : (first?.findLast((c) => c.type === "text")?.text ?? null), efforts: [...new Set(own.map((l) => l.effort ?? null))], usage };
}
/** The project's own tests, run once: what was added to those of the start. */
const ownTests = (dir, node) => {
  const r = node ? spawnSync("node", ["--test", "--test-reporter=tap"], { cwd: dir, encoding: "utf8", timeout: 300_000, env: { PATH: process.env.PATH, HOME: "/nonexistent" } }) : spawnSync("python3", ["-m", "pytest", "-q", "-p", "no:cacheprovider"], { cwd: dir, encoding: "utf8", timeout: 300_000, env: { PATH: process.env.PATH, HOME: "/nonexistent", PYTHONDONTWRITEBYTECODE: "1" } });
  return casesOf(r.stdout, node);
};
const NODE = ["split", "rooms", "complete"];
function testCases(task, project) {
  const copy = join(WORK, "cases", `${process.pid}-${task}-${Math.random()}`);
  const [before, after] = [start(task), project].map((from, i) => (cpSync(from, `${copy}-${i}`, { recursive: true }), ownTests(`${copy}-${i}`, NODE.includes(task))));
  for (const i of [0, 1]) rmSync(`${copy}-${i}`, { recursive: true, force: true });
  const none = { cases: 0, failed: 0, skipped: 0 };
  return after === null ? null : Object.fromEntries(Object.keys(none).map((k) => [k, after[k] - (before ?? none)[k]]));
}

async function finish(plan, box, seconds, errors, request, asked) {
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
  const tokens = { input: sum(usage, (u) => u.inputTokens), cache_write: sum(usage, (u) => u.cacheCreationInputTokens), cache_read: sum(usage, (u) => u.cacheReadInputTokens), output: sum(usage, (u) => u.outputTokens), thinking: usage.length > 0 && usage.every((u) => typeof u.thinkingTokens === "number") ? sum(usage, (u) => u.thinkingTokens) : null };
  const write5m = end?.usage?.cache_creation?.ephemeral_5m_input_tokens ?? null;
  const listed = sum(Object.entries(end?.modelUsage ?? {}), ([m, u]) => {
    const [i, w, r, out] = PRICE[m.replace(/\[.*/, "")] ?? PRICE[MODEL];
    return (u.inputTokens * i + u.cacheCreationInputTokens * w + u.cacheReadInputTokens * r + u.outputTokens * out) / 1e6;
  });
  const cost = end ? Math.max(end.total_cost_usd, listed) : costFromFiles(join(box, "home"));
  const said = `${end?.result ?? ""} ${errors}`;
  const limited = (!end || end.is_error) && /usage limit|limit reached|rate.?limit|overloaded|\b(429|529)\b/i.test(said);
  // A refusal is an answer of the model and counts; everything else that ends in an error is a fault of the connection or of this harness.
  const refused = end?.stop_reason === "refusal" || /usage policy/i.test(end?.result ?? "");
  const crashed = !end || (end.is_error && end.subtype !== "error_max_budget_usd" && !refused);
  const project = join(box, "project");
  const { effort } = WAYS[arm] ?? { effort: "low" };
  const own = recordOf(join(box, "home"));
  const seen = canary({ request, effort }, events, all, own);
  const record = {
    ...plan, model: MODEL, version: VERSION, effort, cost_usd: cost, cost_cli: end?.total_cost_usd ?? null, cost_listed: listed, models: Object.keys(end?.modelUsage ?? {}), tokens, write5m, requests: own.usage, efforts_seen: own.efforts,
    text_seen: own.asked === request, refused, last_message: scrub(end?.result ?? end?.errors?.join("; ") ?? ""), ...(o.dry ? { sent: asked } : {}),
    turns: end?.num_turns ?? null, seconds: Math.round(seconds), end: end?.subtype ?? "none", crashed, limited, canary: seen, valid: !crashed && seen.ok, errors: scrub(errors), said: crashed ? scrub(said).slice(0, 300) : undefined,
  };
  if (!crashed && plan.phase === "look") {
    const [hidden, size] = [await checks(task, project), await measure(project)];
    Object.assign(record, { checks: hidden.map((c) => ({ ...c, why: c.why && scrub(c.why) })), measure: size, tests: testCases(task, project) });
    raw(id, project, events);
  } else if (plan.phase === "call") {
    mkdirSync(join(RESULTS, "raw"), { recursive: true });
    writeFileSync(join(RESULTS, "raw", `${id}.jsonl.gz`), gzipSync(transcript(events)));
  }
  writeFileSync(join(RESULTS, `${id}.json`), `${JSON.stringify(record, null, 1)}\n`);
  const n = record.checks?.filter((c) => c.pass).length;
  log(`${id}: ${cost.toFixed(2)} dollars, ${record.end}, checks ${n}/${record.checks?.length}, size ${record.measure?.code_nc}, ${record.valid ? "valid" : `NOT VALID (${seen.why.join("; ") || record.said})`}; all together ${spent().toFixed(2)}`);
  return record;
}

/** May one more session start? Only if the money spent and one dollar for each running one and for itself fit under the cap. */
const affordable = () => spent() + ONE * (running + 1) <= CAP;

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
    while (!affordable() && running > 0) await sleep(1000); // a session at work may turn out cheaper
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

const have = (id) => existsSync(join(RESULTS, `${id}.json`));
/** A session, and once more if the connection or this harness failed. */
async function twice(plan) {
  const r = await one({ ...plan, attempt: 1 });
  return r === null || r.valid ? r : one({ ...plan, id: `${plan.id}-again`, attempt: 2 });
}
/** One job: the warm-ups one after the other, then the four ways, 15 seconds apart. */
async function block(task, turn) {
  const ways = Object.keys(WAYS).filter((w) => w !== "O" || !o["without-O"]);
  const begun = readdirSync(RESULTS).some((f) => f.startsWith(`warm-${task}-`));
  const need = 6 * JOBS[task].old + 0.3;
  if (!begun && spent() + need > CAP) return log(`${task}: ${spent().toFixed(2)} spent and ${need.toFixed(2)} needed do not fit under ${CAP}`), false;
  let total = 0;
  for (const arm of ways.filter((w) => w !== "X")) {
    const warm = await twice({ id: `warm-${task}-${arm}`, phase: "warm", task, arm, ask: "Say ok.", ...(arm === "O" ? { total } : {}) });
    if (!warm?.valid) return log(`${task}: the warm-up of ${arm} failed`), false;
    if (arm === "S") total = countdown(task, warm.requests[0].input + warm.requests[0].cache_write + warm.requests[0].cache_read);
  }
  const plans = ways.map((_, i) => ways[(i + turn) % ways.length]).map((arm, i) => ({ id: `look-${task}-${arm}`, phase: "look", task, arm, place: i + 1, ...(arm === "O" ? { total } : {}) }));
  const got = await Promise.all(plans.map(async (p, i) => (await sleep(have(p.id) ? 0 : i * (o.dry ? 100 : 15_000)), twice(p))));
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
    const [phase, task, arm] = id.split("-");
    writeFileSync(join(RESULTS, `${id}.json`), `${JSON.stringify({ id, phase, task, arm, crashed: true, valid: false, cost_usd: costFromFiles(join(box, "home")), canary: { ok: false, why: ["the run was broken off"] } }, null, 1)}\n`);
  }
}
let whole = true;
if (o.calls || o.dry) for (const [i, c] of CALLS.entries()) await twice({ id: `call-${i + 1}`, phase: "call", task: "rooms", ...c });
if (o.look || o.dry) for (const [turn, task] of Object.keys(JOBS).entries()) if (whole) whole = await block(task, turn);
log(whole ? `all done; ${spent().toFixed(2)} dollars` : `STOPPED by the cap of ${CAP} dollars; ${spent().toFixed(2)} spent, ${records().length} sessions`);
