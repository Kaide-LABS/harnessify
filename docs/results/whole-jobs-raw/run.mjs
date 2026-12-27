// The runs. Rules: RULES.md. WORK is a folder outside this repository: base/<project> (one commit each); every run gets a new folder of its own there, and none is taken away.
//   node run.mjs dry [N]        the whole way with a script in place of the model; free
//   node run.mjs trial          one paid pair on a small question that is not one of the six jobs (the money counts, the result does not)
//   node run.mjs go [N]         the counted runs in the order of RULES.md, at most N pairs; goes on where it stopped
import { spawn, spawnSync } from "node:child_process";
import { createWriteStream, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { check } from "./check.mjs";
import { door } from "./door.mjs";
import { records } from "./read.mjs";

const HERE = import.meta.dirname, WORK = process.env.WORK;
const mode = process.argv[2], DRY = mode === "dry";
const MODEL = "claude-opus-5-6", EFFORT = "medium";
const CAP = 8, EACH = 0.9; // dollars for everything; the most Claude Code may spend in one run
const PROJECT = { kanban: "vikunja", logfile: "beets", skipverify: "woodpecker", calendar: "mealie", brackets: "dagu", lease: "beads", trial: "beets" };
const PYTHON = { logfile: "/opt/wj/venv-beets", trial: "/opt/wj/venv-beets", calendar: "/opt/wj/venv-mealie" };
const JOBS = ["kanban", "calendar", "lease", "skipverify", "logfile", "brackets"];
// both runs of a pair run side by side; which side starts first changes from pair to pair, and is the other way round in the second round
const FIRST = { kanban: "without", calendar: "without", lease: "with", brackets: "with", logfile: "with", skipverify: "without" }; // in round 1
const other = { with: "without", without: "with" };
// changed after the first pair, as 24 runs do not fit: one job of each kind twice, then the second fault, then the second feature, each only whole
const PAIRS = [["kanban", "calendar", "lease", "brackets"], ["logfile"], ["skipverify"]].flatMap((jobs) => [1, 2].flatMap((round) => jobs.map((job) => ({ job, round, first: round === 1 ? FIRST[job] : other[FIRST[job]] }))));

const OUT = DRY ? join(WORK, "dry") : HERE;
mkdirSync(join(OUT, "runs"), { recursive: true });
mkdirSync(join(WORK, "boxes"), { recursive: true });
const BOOK = join(OUT, "ledger.json");
const ledger = existsSync(BOOK) ? JSON.parse(readFileSync(BOOK, "utf8")) : { cap: CAP, spent: 0, runs: [] };
const dearest = () => Math.max(...ledger.runs.map((r) => r.usd), ledger.runs.some((r) => r.id.startsWith("run-")) ? 0 : 0.6); // 0.6: a guess before the first counted run
const fits = (n) => ledger.spent + n * dearest() <= CAP;
function book(id, claude, scout, note) {
  ledger.runs.push({ id, usd: claude + scout, claude, scout, ...(note ? { note } : {}) });
  ledger.spent = ledger.runs.reduce((n, r) => n + r.usd, 0);
  writeFileSync(BOOK, `${JSON.stringify(ledger, null, 1)}\n`);
}

const SECRET = /sk-ant-[\w-]+|gh[pousr]_\w{20,}|github_pat_\w+|eyJ[\w-]{10,}\.[\w-]+\.[\w-]*|AKIA[A-Z0-9]{16}/g;
const MAIL = /[a-z0-9][\w.+-]*@[\w-]+(\.[\w-]+)*\.[a-z]{2,}\b/gi;
const scrub = (t) => t.replaceAll(WORK, "<work>").replace(SECRET, "<secret>").replace(MAIL, "<mail>").replace(/\/(root|home\/\w+)(?=\/)/g, "<home>");

/** What is kept of a run for others to read: what was said, called and given back, cut; no thinking, no ids of the session. */
function transcript(events) {
  const cut = (v) => {
    const t = typeof v === "string" ? v : (v ?? []).map((x) => x.text ?? "").join("\n");
    return t.length > 2500 ? `${t.slice(0, 2500)} … (${t.length} characters)` : t;
  };
  const kept = [];
  for (const e of events) {
    const sub = e.parent_tool_use_id ? { sub: true } : {};
    if (e.type === "assistant") for (const c of e.message.content) {
      if (c.type === "text") kept.push({ ...sub, text: c.text });
      if (c.type === "tool_use") kept.push({ ...sub, tool: c.name, input: c.input });
    }
    if (e.type === "user" && Array.isArray(e.message.content)) for (const c of e.message.content) if (c.type === "tool_result") kept.push({ ...sub, result: cut(c.content), ...(c.is_error ? { error: true } : {}) });
    if (e.type === "result") kept.push({ end: e.subtype, turns: e.num_turns, usd: e.total_cost_usd });
  }
  return `${kept.map((k) => JSON.stringify(k, (_, v) => (typeof v === "string" ? scrub(v) : v))).join("\n")}\n`;
}

const PRIVATE = /EMAIL|UUID|OWNER|SESSION_(?!INGRESS)|MESSAGING|WORKER|CONTAINER|CHILD|BRIDGE|DIAGNOSTICS|DEBUG|SYNC|ADDITIONAL_DIRECTORIES|EFFORT|AUTOCOMPACT|AUTO_BACKGROUND|REQUIRED_PLUGINS|ARTIFACT|SUBAGENT|UPLOADS|CCR_|POLICY|PROMPT_SUGGESTION|TEE_|ELEGANT|CHROME|DOCUMENTS|PLAYWRIGHT|^CLAUDECODE$|AI_AGENT|PROJECT_DIR|^HFY|npm_config|^npm_|^PIP|^UV|JAVA|CARGO|^PWD$|OLDPWD|^HOSTNAME$|CODE_REMOTE_|POST_FOR|INGRESS_URL|HOSTED|ENTRYPOINT|_PID$|EXECPATH|KEEPALIVES|LAST_COMPACT|BG_TASKS|PARKED|STARTER|RUNNER/i;
const INHERITED = Object.fromEntries(Object.entries(process.env).filter(([k]) => /^(?:CLAUDE|ANTHROPIC|SESSION_INGRESS)/.test(k) && !PRIVATE.test(k)));
const TOOLS = "Bash,Read,Edit,Write,Glob,Grep,mcp__plugin_hfy-search_hfy__find,mcp__plugin_hfy-search_hfy__get";
const TRIAL = "Where does beets decide that an album is already in the library, and what does it compare? Answer in three sentences, change nothing.";
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
async function one(part, job, round, side, wait) {
  const id = `${part}-${job}-${round}-${side}`, box = mkdtempSync(join(WORK, "boxes", `${DRY ? "dry-" : ""}${id}-`));
  mkdirSync(join(box, "home"));
  // the person has said once that the folder can be trusted, as in every ordinary use; the same for both sides
  writeFileSync(join(box, "home/.claude.json"), JSON.stringify({ hasCompletedOnboarding: true, projects: { "/work/project": { hasTrustDialogAccepted: true } } }));
  spawnSync("cp", ["-a", join(WORK, "base", PROJECT[job]), join(box, "project")]);
  const request = job === "trial" ? TRIAL : readFileSync(join(HERE, "jobs", job, "request.txt"), "utf8").trim();
  const way = DRY ? await (await import("./stand-in.mjs")).standIn(side) : await door();
  // The sign-in comes with the variables of the session that runs this test, as in the earlier paid jobs. What names a person or a session, or changes how Claude Code behaves, is taken out.
  // The same for both sides; without the search the folder of hfy is empty.
  const env = {
    ...(DRY ? {} : INHERITED),
    PATH: `${PYTHON[job] ? `${PYTHON[job]}/bin:` : ""}/opt/wj/hfy/bin:/usr/local/go/bin:/opt/node22/bin:/usr/local/bin:/usr/bin:/bin`, HOME: "/work/home", LANG: "C.UTF-8", TERM: "dumb", USER: "dev", SHELL: "/bin/bash",
    GOMODCACHE: "/opt/wj/gomod", GOCACHE: "/opt/wj/gocache", GOPROXY: "off", GOTOOLCHAIN: "local", ...(PYTHON[job] ? { VIRTUAL_ENV: PYTHON[job] } : {}),
    GIT_AUTHOR_NAME: "dev", GIT_AUTHOR_EMAIL: "dev@example.invalid", GIT_COMMITTER_NAME: "dev", GIT_COMMITTER_EMAIL: "dev@example.invalid",
    NODE_EXTRA_CA_CERTS: "/opt/wj/ca.crt", SSL_CERT_FILE: "/opt/wj/ca.crt", DISABLE_AUTOUPDATER: "1", CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1", FORCE_PROMPT_CACHING_5M: "1",
    ...(DRY ? { ANTHROPIC_BASE_URL: way.url, ANTHROPIC_API_KEY: "none" } : { HTTPS_PROXY: way.url, https_proxy: way.url, NO_PROXY: "127.0.0.1,localhost" }),
  };
  const args = ["claude", "-p", "--model", MODEL, "--effort", EFFORT, "--output-format", "stream-json", "--verbose", "--max-budget-usd", String(EACH), "--permission-mode", "acceptEdits", "--allowedTools", TOOLS, "--disallowedTools", "WebFetch,WebSearch"];
  await sleep(wait);
  const errors = [];
  await new Promise((ok) => {
    const p = spawn("unshare", ["-m", "-p", "-f", "--kill-child", "--mount-proc", "--propagation", "private", "sh", join(HERE, "session.sh"), box, side, "--", ...args], { env, stdio: ["pipe", "pipe", "pipe"] });
    p.stdin.end(`${request}\n`);
    p.stdout.pipe(createWriteStream(join(box, "out.jsonl")));
    p.stderr.on("data", (d) => errors.push(d));
    const stop = setTimeout(() => p.kill("SIGKILL"), 25 * 60_000);
    p.on("close", () => (clearTimeout(stop), ok()));
  });
  const ended = Date.now();
  await sleep(300);
  way.close();
  const events = readFileSync(join(box, "out.jsonl"), "utf8").split("\n").flatMap((l) => {
    try {
      return [JSON.parse(l)];
    } catch {
      return [];
    }
  });
  const end = events.findLast((e) => e.type === "result"), start = events.find((e) => e.subtype === "init");
  const r = records(box, end);
  const claude = end ? end.total_cost_usd : r.listed; // no last line: reckoned from the records at list price
  book(id, claude, r.scout.usd, end ? "" : "no last line; reckoned from the records");
  // the check waits until both runs of the pair have ended, so that it slows down neither
  return () => {
  const git = (...a) => spawnSync("git", ["-C", join(box, "project"), ...a], { encoding: "utf8", maxBuffer: 1 << 28 }).stdout;
  const answer = end?.result ?? "";
  const c = job === "trial" ? { right: null, failed: [] } : check(job, join(box, "project"), answer);
  git("add", "-A");
  const patch = git("diff", "--cached", "HEAD", "--", ".", ":!.claude");
  const read = (f) => (existsSync(join(box, f)) ? readFileSync(join(box, f), "utf8") : "");
  const row = {
    id, part, job, round, side, version: start?.claude_code_version, end: end?.subtype ?? "none", failedCall: end ? end.is_error : true, right: c.right, failed: c.failed,
    seconds: Math.round((ended - Number(read("began.txt"))) / 100) / 10, usd: claude + r.scout.usd, claude, models: Object.fromEntries(Object.entries(end?.modelUsage ?? {}).map(([m, u]) => [m, u.costUSD])), ...r,
    denied: end?.permission_denials?.map((d) => d.tool_name) ?? [], refused: way.refused ?? [], index: side === "with" ? JSON.parse(read("index.json") || "null") : undefined, servers: start?.mcp_servers?.map((s) => `${s.name}: ${s.status}`), errors: scrub(errors.join("")).slice(0, 400),
  };
  writeFileSync(join(OUT, "runs", `${id}.json`), `${JSON.stringify(row, null, 1)}\n`);
  writeFileSync(join(OUT, "runs", `${id}.txt.gz`), gzipSync(transcript(events)));
  if (patch) writeFileSync(join(OUT, "runs", `${id}.patch`), scrub(patch));
  if (job === "lease") writeFileSync(join(OUT, "runs", `${id}.answer.txt`), `${scrub(answer)}\n`);
  console.log(id, `$${row.usd.toFixed(4)}`, `cold $${row.cold.toFixed(4)}`, c.right === false ? `WRONG: ${c.failed.join("; ")}` : `right ${c.right}`, `${row.seconds}s`, `requests ${row.requests}`, `find ${row.finds}`, row.end, `| in all $${ledger.spent.toFixed(3)}`);
  };
}
/** The dearest run of this job so far. */
const most = (job) => Math.max(...ledger.runs.filter((r) => r.id.startsWith(`run-${job}-`)).map((r) => r.usd), 0) || dearest();
/** One after the other, when two of the dearest do not fit side by side: each start is checked again. */
const inTurn = async (part, { job, round, first }) => {
  for (const side of [first, other[first]]) {
    if (!fits(1)) return stopped();
    (await one(part, job, round, side, 0))();
  }
};
const pair = async (part, { job, round, first }) => { for (const finish of await Promise.all(["with", "without"].map((side) => one(part, job, round, side, side === first ? 0 : 4000)))) finish(); };

writeFileSync("/opt/wj/ca.crt", readFileSync(process.env.NODE_EXTRA_CA_CERTS));
const stopped = () => console.log(`STOP: a pair does not fit: spent $${ledger.spent.toFixed(3)}, dearest $${dearest().toFixed(3)}`);
if (mode === "trial") await (fits(2) ? pair("trial", { job: "trial", round: 1, first: "with" }) : stopped());
else if (mode === "dry" || mode === "go") {
  let left = Number(process.argv[3] ?? 99);
  for (const p of PAIRS) {
    if (left <= 0) break;
    if (["with", "without"].every((s) => existsSync(join(OUT, "runs", `run-${p.job}-${p.round}-${s}.json`)))) continue;
    if (fits(2)) await pair("run", p);
    else if (ledger.spent + most(p.job) + dearest() <= CAP) await inTurn("run", p);
    else { stopped(); break; }
    left--;
  }
}
