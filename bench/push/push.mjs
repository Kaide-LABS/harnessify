// The runner of the paid proofs P1, P2 and P3 of the big push (docs/big-push/PROOF.md says how to use it).
//   node bench/push/push.mjs prepare --hfy DIR --work DIR    free: fetches the projects, proves the hidden checks, builds the indexes
//   node bench/push/push.mjs p1|p2|p3 --hfy DIR --work DIR --pay    PAID; without --pay a stand-in plays Claude Code and nothing is asked or paid
//   node bench/push/push.mjs report --work DIR [--pay]       free: what was found and spent so far (without --pay: of the dry run)
// DIR of --hfy: a checkout of harnessify with the lean list, `hfy job --check` and the two settings of the search. --work: everything this makes; keep it until the end, the ledger is in it.
// Ctrl-C: nothing new is started, what runs is waited for. A second Ctrl-C ends the runner at once; the runs end by themselves and are taken over at the next start.
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { isFound, precisionOf, toLines } from "../score.ts";
import { MODEL, START_MODEL, ended, envOf, hasBegun, lives, newBox, outcome, read, setUp, signIn, sleep, start, tools } from "./box.mjs";
import { CAP, LIMITS, Money, RUN, START } from "./money.mjs";
import * as rules from "./rules.mjs";

const HERE = import.meta.dirname, ROOT = join(HERE, "../..");
const argv = process.argv.slice(2), mode = argv[0], PAY = argv.includes("--pay");
const option = (name) => (argv.includes(name) ? resolve(argv[argv.indexOf(name) + 1] ?? "") : null);
class Stop extends Error { constructor(text, code = 1) { super(text); this.code = code; } }
const W = option("--work"), HFY = option("--hfy") ?? ROOT;
const ENV = process.env;
const OUT = W && join(W, PAY ? "paid" : "dry"), RUNS = OUT && join(OUT, "runs"), BOXES = OUT && join(OUT, "boxes");
const AT_ONCE = 3, GAP = Number(ENV.PUSH_GAP ?? (PAY ? 4000 : 0)); // runs side by side; milliseconds between two starts
const JOBS = (ENV.PUSH_JOBS ?? "cachelimit,redirect").split(","), ROUNDS = [1, 2];
const read_ = (f) => (existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : null);
const write = (f, v) => { mkdirSync(dirname(f), { recursive: true }); writeFileSync(`${f}.new`, `${JSON.stringify(v, null, 1)}\n`); renameSync(`${f}.new`, f); };
const git = (dir, ...a) => execFileSync("git", ["-C", dir, ...a], { encoding: "utf8", maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "pipe"] });
const say = (t) => console.log(t);

// ---------------------------------------------------------------- questions and jobs: branches that builders of the search may not read. Hidden checks are not laid down while a run is going.
const SET = "evals/find-new-5";
const DIR = option("--labels"); // only for the tests: a folder in place of the branch
const branch = (name) => { try { git(ROOT, "rev-parse", "-q", "--verify", `refs/remotes/origin/${name}`); } catch { git(ROOT, "fetch", "-q", "origin", `+refs/heads/${name}:refs/remotes/origin/${name}`); } return `refs/remotes/origin/${name}`; };
const blob = (ref, path) => execFileSync("git", ["-C", ROOT, "show", `${ref}:${path}`], { maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "pipe"] });
const label = (path) => (DIR ? readFileSync(join(DIR, path)) : blob(branch("labels/find-new-5"), `${SET}/${path}`));
function lay(prefix, to) {
  if (DIR) return void (existsSync(join(DIR, prefix)) && cpSync(join(DIR, prefix), to, { recursive: true }));
  const ref = branch("labels/find-new-5");
  for (const f of git(ROOT, "ls-tree", "-r", "--name-only", ref, `${SET}/${prefix}/`).split("\n").filter(Boolean)) {
    const file = join(to, f.slice(`${SET}/${prefix}/`.length));
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, blob(ref, f));
  }
}
const jobOf = (job) => JSON.parse(label(`jobs/${job}/job.json`));
const base = (job) => join(W, "jobs", job, "base");

function fetchAt(dir, remote, commit) {
  try { if (git(dir, "rev-parse", "HEAD").trim() === commit && git(dir, "status", "--porcelain").trim() === "") return; } catch { /* not there yet */ }
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  git(dir, "init", "-q");
  git(dir, "fetch", "-q", "--depth", "1", isAbsolute(remote) ? remote : `https://github.com/${remote}`, commit);
  git(dir, "-c", "advice.detachedHead=false", "checkout", "-q", "FETCH_HEAD");
}
const PLAIN = Object.fromEntries(Object.entries(ENV).filter(([k]) => !/^(CLAUDE|ANTHROPIC|AI_AGENT|NODE_TEST_CONTEXT|npm_)/.test(k)));
/** A command without a model, in a folder. */
const plain = (dir, args) => { const r = spawnSync(args[0], args.slice(1), { cwd: dir, env: { ...PLAIN, HOME: join(W, "home-of-checks"), PYTHONDONTWRITEBYTECODE: "1" }, encoding: "utf8", timeout: 180_000, maxBuffer: 1 << 28, input: "" }); return { ok: r.status === 0, text: `${r.stdout ?? ""}${r.stderr ?? ""}${r.error ?? ""}` }; };

/** The hidden check on a copy of a result, never in the folder a model works in. The visible test is laid down again too, in case the run changed it. A check that fails is run once more. */
function hidden(job, project) {
  const j = jobOf(job);
  mkdirSync(join(W, "home-of-checks"), { recursive: true });
  const dir = mkdtempSync(join(W, "check-")), copy = join(dir, "project");
  try {
    execFileSync("cp", ["-a", project, copy]);
    lay(`jobs/${job}/visible`, copy);
    lay(`jobs/${job}/hidden`, copy);
    const failed = [], notes = [];
    for (const args of j.hidden) {
      let r = plain(copy, args);
      if (!r.ok) r = plain(copy, args);
      if (!r.ok) { failed.push(args.join(" ").slice(0, 100)); notes.push(r.text.slice(-3000)); }
    }
    return { right: failed.length === 0, failed, notes };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

// ---------------------------------------------------------------- prepare
function prepareJob(job) {
  const j = jobOf(job), dir = base(job), done = join(W, "jobs", job, "proved.json");
  if (read_(done)?.commit === j.commit && existsSync(dir)) return say(`${job}: ready`);
  fetchAt(dir, j.remote, j.commit);
  // one commit and no history: the newer versions of the project can not be looked up
  rmSync(join(dir, ".git"), { recursive: true, force: true });
  lay(`jobs/${job}/visible`, dir);
  git(dir, "init", "-q");
  git(dir, "add", "-A");
  git(dir, "-c", "user.name=dev", "-c", "user.email=dev@example.invalid", "commit", "-q", "-m", "start");
  mkdirSync(join(W, "home-of-checks"), { recursive: true });
  for (const args of j.prepare) { const r = plain(dir, args); if (!r.ok) throw new Stop(`${job}: \`${args.join(" ")}\` failed:\n${r.text.slice(-1500)}`); }
  if (git(dir, "status", "--porcelain").trim() !== "") throw new Stop(`${job}: preparing the project changed files that git knows`);
  // the proof: untouched the project fails both checks, with the hand-made solution it passes both; and a half solution passes the visible one only
  const tried = {};
  for (const [name, patch, want] of [["untouched", null, [false, false]], ["right", "right.patch", [true, true]], ["half", "half.patch", [true, false]]]) {
    const copy = join(W, "jobs", job, `try-${name}`);
    rmSync(copy, { recursive: true, force: true });
    execFileSync("cp", ["-a", dir, copy]);
    if (patch) execFileSync("git", ["-C", copy, "apply", "--whitespace=nowarn", "-"], { input: label(`jobs/${job}/${patch}`) });
    const from = Date.now(), visible = plain(copy, ["sh", "-c", j.check]).ok, seconds = (Date.now() - from) / 1000, h = hidden(job, copy);
    rmSync(copy, { recursive: true, force: true });
    tried[name] = { visible, hidden: h.right, seconds };
    if (visible !== want[0] || h.right !== want[1]) throw new Stop(`${job}: the ${name} project should ${want.map((x) => (x ? "pass" : "fail")).join(" the visible and ")} the hidden check, but: visible ${visible}, hidden ${h.right}\n${h.notes.join("\n")}`);
    if (seconds > 60) throw new Stop(`${job}: the visible check takes ${seconds.toFixed(0)} seconds here, more than a minute`);
  }
  write(done, { commit: j.commit, tried });
  say(`${job}: ready; untouched it fails both checks, the hand-made solution passes both, a half one only the visible (${tried.right.seconds.toFixed(1)} s)`);
}
const bench = (what, folder, env = {}, more = []) => ({ file: process.execPath, args: ["--no-warnings", join(HFY, "bench/find-contents.mjs"), what, folder, ...more], env });
function prepareQuestions() {
  if (!DIR) {
    const old = join(W, "set4"), ref = branch("labels/find-new-4"), second = branch("review/second-look");
    mkdirSync(join(old, "labels"), { recursive: true }); mkdirSync(join(old, "raw"), { recursive: true });
    writeFileSync(join(old, "labels/questions.json"), blob(ref, "evals/find-new-4/questions.json"));
    for (const r of ["main-1", "choose-1", "new-1", "new-2"]) writeFileSync(join(old, "raw", `${r}.jsonl`), blob(second, `docs/results/second-look-raw/${r}.jsonl`));
  } else cpSync(join(DIR, "set4"), join(W, "set4"), { recursive: true });
  const all = JSON.parse(label("questions.json")), names = Object.keys(all.repos);
  // two halves by project, so that the money limit of the search's own runner ($0.60 a folder) holds for each: $1.20 together
  for (const [half, mine] of [["new-a", names.filter((_, i) => i % 2 === 0)], ["new-b", names.filter((_, i) => i % 2 === 1)]]) {
    mkdirSync(join(W, half, "raw"), { recursive: true });
    write(join(W, half, "labels/questions.json"), { ...all, repos: Object.fromEntries(mine.map((n) => [n, all.repos[n]])), queries: all.queries.filter((q) => mine.includes(q.repo)) });
  }
  for (const folder of ["set4", "new-a", "new-b"]) {
    for (const [name, r] of Object.entries(read_(join(W, folder, "labels/questions.json")).repos)) fetchAt(join(W, folder, "repos", name), r.remote, r.commit);
    const b = bench("index", join(W, folder)), r = spawnSync(b.file, b.args, { env: PLAIN, encoding: "utf8" });
    if (r.status !== 0) throw new Stop(`the index of ${folder} was not built: ${r.stderr.slice(-800)}`);
    say(`${folder}: ready`);
  }
}

// ---------------------------------------------------------------- one run
let stopping = false;
process.on("SIGINT", () => {
  if (stopping) { say("\nEnded. What was running goes on by itself; start the same command again to take it over."); process.exit(130); }
  stopping = true;
  say("\nNothing new is started. Waiting for what runs, so that nothing is paid twice (Ctrl-C again: end at once).");
});
let money, bin;
const realClaude = () => (PAY ? execFileSync("sh", ["-c", "command -v claude"], { encoding: "utf8" }).trim() : (ENV.PUSH_CLAUDE ?? join(HERE, "stand-in.mjs")));
function open() {
  mkdirSync(RUNS, { recursive: true });
  const lock = join(OUT, "lock"), other = read(lock).trim();
  if (other !== "" && other !== String(process.pid) && read(`/proc/${other}/cmdline`).includes("push.mjs")) throw new Stop(`another runner (${other}) works in ${OUT}`);
  writeFileSync(lock, String(process.pid));
  money = new Money(join(OUT, "ledger.json"), read_(ENV.PUSH_LIMITS ?? "") ?? LIMITS);
  bin = tools(join(OUT, "bin"), HFY, realClaude());
}
const mySignIn = () => { try { return signIn(); } catch (e) { throw new Stop(e.message, 4); } };
/** The sign-in, or for a dry run the marks of the stand-in. */
const access = (name) => (PAY ? mySignIn() : { PUSH_RUN: name, PUSH_FAKE: ENV.PUSH_FAKE ?? fakePlan(), ...(ENV.PUSH_SERVICE ? { ANTHROPIC_BASE_URL: ENV.PUSH_SERVICE, ANTHROPIC_AUTH_TOKEN: "none" } : {}) });
/** Without a plan of a test: every run does its job right, at made-up prices. */
function fakePlan() {
  const f = join(OUT, `fake-${mode}.json`), plan = { "*": mode === "p1" ? { usd: 0.03, requests: 1 } : { usd: 0.3 } };
  if (!existsSync(f)) {
    for (const job of mode === "p3" ? JOBS : []) {
      const patch = join(OUT, `${job}.patch`);
      writeFileSync(patch, label(`jobs/${job}/right.patch`));
      for (const round of ROUNDS) for (const arm of rules.first(true)) plan[`p3-${job}-${round}-${arm}`] = { usd: { search: 0.32, lean: 0.29, low: 0.28, check: 0.22 }[arm], patch };
    }
    write(f, plan);
  }
  return f;
}
/** Sets the money aside, makes the box and starts. null if the money does not fit. */
function launch(name, part, most, { from, steps, command, request }) {
  access(name); // no sign-in: said before anything is set aside
  const n = money.entries.filter((e) => e.name === name).length + 1, id = `${name}#${n}`;
  if (!money.hold(id, part, most, { name })) return null;
  let box;
  try {
    box = newBox(BOXES, name, from);
    Object.assign(money.entries.find((e) => e.id === id), { box });
    money.save();
    setUp(box, envOf(box, bin, {}), steps(box));
    const log = join(box, "home/.local/state/harnessify/log");
    writeFileSync(join(box, "log-before.txt"), String(existsSync(log) ? readdirSync(log).flatMap((f) => read(join(log, f)).split("\n").filter(Boolean)).length : 0));
  } catch (e) {
    money.settle(id, 0, "not started");
    kept(id); // no program that can cost anything was started
    throw new Stop(`${name} could not be set up: ${e.message}`);
  }
  start(box, envOf(box, bin, access(name)), command(box), request);
  return { id, name, box };
}
/** Books what a run has cost and keeps its figures. */
function settle({ id, name, box }, more = {}) {
  const o = outcome(box), cost = o.claude === null ? null : o.claude + o.scout.usd;
  money.settle(id, hasBegun(box) ? cost : 0);
  const { perRequest, questions, ...figures } = o;
  return { id, name, box, paid: cost, first: perRequest.find((r) => r.chain === "main" && !/haiku/.test(r.model)), ...figures, ...more };
}
/** What an earlier start left running, or paid but not yet written down. */
async function takeOver(part) {
  const left = [];
  for (const e of money.entries.filter((x) => x.part === part && x.name !== undefined && !x.kept)) {
    if (!e.box || !hasBegun(e.box)) { if (!e.box || !lives(e.box)) { money.settle(e.id, 0, "not started"); kept(e.id); continue; } }
    if (lives(e.box)) { say(`${e.name} is still running from the last start; waiting for it`); await ended(e.box); }
    left.push(settle({ id: e.id, name: e.name, box: e.box }));
  }
  return left;
}
/** Only now its figures are written down: until then the next start takes the run up again. */
const kept = (id) => { money.entries.find((e) => e.id === id).kept = true; money.save(); };
const setAside = (file, why) => { const n = readdirSync(RUNS).filter((f) => f.startsWith("void-")).length + 1; renameSync(file, join(RUNS, `void-${n}-${file.split("/").at(-1)}`)); say(`set aside: ${file.split("/").at(-1).replace(".json", "")} (${why})`); };
const line = (r) => `${r.name}: $${(r.paid ?? 0).toFixed(3)}, ${r.requests} requests, ${r.seconds === null ? "?" : r.seconds.toFixed(0)} s, ${r.end}`;
const spent = () => `spent $${money.spent().toFixed(3)} of $${money.limits.all}`;
const LIMITED = "The usage limit of the service was reached. Nothing more is started; wait until it is lifted, then start the same command again: only what was cut off is repeated.";

// ---------------------------------------------------------------- P1
const PAIRS = [["settings", "hfy on lean"], ["job", "hfy job run --lean"], ["search", "hfy on lean, with the search on"], ["typed", "hfy on lean, typed at the terminal"]];
const ASK = "Answer with the one word: ready";
function startOf(kind, lean) {
  const claude = ["--model", START_MODEL, "--effort", "low"], cap = ["--max-budget-usd", String(START)];
  return {
    from: join(W, "small"),
    steps: () => [...(kind === "search" ? [["hfy", "on", "search", "--yes"]] : []), ...(lean && kind !== "job" ? [["hfy", "on", "lean", "--yes"]] : [])],
    // typed: the real program at a terminal of its own (`script`), ended as soon as the answer is in its records
    command: () => (kind === "job" ? ["hfy", "job", "run", "../request.md", ...(lean ? ["--lean"] : []), "--", ...claude, ...cap]
      : kind === "typed" ? ["timeout", "90", "script", "-qefc", `'${realClaude()}' ${claude.join(" ")} '${ASK}'`, "../screen.txt"]
      : ["claude", "-p", "--output-format", "stream-json", "--verbose", ...claude, ...cap]),
    request: `${ASK}\n`,
  };
}
async function p1() {
  const small = join(W, "small");
  if (!existsSync(join(small, ".git"))) {
    mkdirSync(small, { recursive: true });
    writeFileSync(join(small, "README.md"), "# A small project\n");
    git(small, "init", "-q"); git(small, "add", "-A"); git(small, "-c", "user.name=dev", "-c", "user.email=dev@example.invalid", "commit", "-q", "-m", "start");
  }
  const file = (k, lean) => join(RUNS, `p1-${k}-${lean ? "with" : "without"}.json`);
  const keep = (r) => {
    const [, kind, side] = r.name.split("-");
    const warnings = `${read(join(r.box, "err.txt"))}\n${read(join(r.box, "screen.txt"))}`.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, " ").split(/[\r\n]+/).filter((l) => /(permission|deny|settings|tool).{0,80}(warn|invalid|unknown|not (?:known|match|valid|recogni))|(warn|invalid|unknown).{0,80}(permission|deny|settings|tool)/i.test(l)).map((l) => l.trim().slice(0, 200));
    const row = { ...r, kind, side, tokens: r.first ? r.first.input + r.first.w5 + r.first.w1 + r.first.read : undefined, warnings };
    if (row.tokens === undefined) { write(join(RUNS, `void-${r.id}.json`), row); kept(r.id); return row; } // it is started again next time
    write(file(kind, side === "with"), row);
    kept(r.id);
    say(`${line(r)}; first request ${row.tokens ?? "not found"} tokens`);
    return row;
  };
  for (const r of await takeOver("p1")) keep(r);
  let stopped = null;
  // one after the other: they are short, and the typed ones want the machine for themselves
  loop: for (const [i, [kind]] of PAIRS.entries()) for (const lean of i % 2 === 0 ? [false, true] : [true, false]) {
    if (existsSync(file(kind, lean))) continue;
    if (stopping) { stopped = "stopped by you"; break loop; }
    const run = launch(`p1-${kind}-${lean ? "with" : "without"}`, "p1", START, startOf(kind, lean));
    if (run === null) { stopped = `the money of P1 ($${money.limits.p1}) does not hold another start`; break loop; }
    if (kind === "typed") await typed(run.box);
    await ended(run.box);
    const row = keep(settle(run));
    if (row.cut === "the usage limit of the service") throw new Stop(LIMITED, 3);
    if (row.tokens === undefined) throw new Stop(`${run.name} gave no first request; see ${run.box}`);
    await sleep(GAP / 2);
  }
  const verdict = rules.p1(PAIRS.map(([kind, name]) => { const [a, b] = [false, true].map((l) => read_(file(kind, l))); return { name, without: a?.tokens, with: b?.tokens, warnings: b?.warnings ?? [] }; }));
  write(join(OUT, "p1.json"), { ...verdict, stopped });
  verdict.say.forEach(say);
  say(verdict.passed ? "P1: PASSED" : verdict.whole ? `P1: NOT PASSED${verdict.leanInP3 ? "" : "; P3 leaves the lean arm out"}` : `P1: not finished (${stopped}); start it again, or go on with P3 without the lean arm: --no-lean`);
  say(spent());
}
/** The interactive start: its records show when the answer is there. */
async function typed(box) {
  const answered = () => { const o = outcome(box); return o.requests > 0 && o.perRequest.some((r) => r.out > 0); };
  for (const until = Date.now() + 85_000; Date.now() < until && !answered(); ) { await sleep(300); if (hasBegun(box) && !lives(box)) return; }
  await sleep(PAY ? 1500 : 100);
  spawnSync("pkill", ["-TERM", "-s", read(join(box, "pid")).trim()]); // all of its session; the terminal closes, and Claude Code with it
  for (let i = 0; i < 20 && lives(box); i++) await sleep(100);
  // the shell that writes the end was ended too
  if (!existsSync(join(box, "ended"))) writeFileSync(join(box, "ended"), `0 ${Date.now()}\n`);
}

// ---------------------------------------------------------------- P2
/** Runs the search's own runner in one folder. Its ledger there is the truth; ours holds the whole limit of the folder until it has ended. */
async function search(folder, part, arms) {
  const dir = join(W, folder), out = join(dir, PAY ? "paid" : "stand-in"), rowsFile = join(out, "rows.jsonl"), id = `p2-${folder}`;
  const rows = () => read(rowsFile).split("\n").filter(Boolean).map((l) => JSON.parse(l));
  const ledger = () => read_(join(out, "ledger.json"))?.usd ?? 0;
  const e = money.entries.find((x) => x.id === id);
  if (e?.done) return rows();
  if (stopping) throw new Stop("stopped by you; start it again to go on", 130);
  if (!money.hold(id, part, 0.6)) throw new Stop(`the money left ($${money.room(part).toFixed(3)}) does not hold ${folder} ($0.60)`);
  const b = bench("run", dir, {}, PAY ? ["--pay"] : []);
  const child = spawn(b.file, b.args, { env: { ...(PAY ? ENV : PLAIN), ARMS: arms.join(","), FAKE: ENV.FAKE ?? "" }, stdio: ["ignore", "inherit", "inherit"], detached: true });
  let limited = false;
  const cut = (r) => r.calls.some((c) => /limit/i.test(c.error ?? "") && !/money for this test/.test(c.error));
  const watch = setInterval(() => { if (!limited && rows().some(cut)) { limited = true; child.kill("SIGTERM"); } else if (stopping) child.kill("SIGTERM"); }, 300);
  const code = await new Promise((ok) => child.on("close", ok));
  clearInterval(watch);
  // a question with an arm that was cut off by the limit is asked again in both arms
  const gone = new Set(rows().filter(cut).map((r) => r.id));
  if (gone.size) {
    writeFileSync(join(out, "void.jsonl"), rows().filter((r) => gone.has(r.id)).map((r) => `${JSON.stringify(r)}\n`).join(""), { flag: "a" });
    writeFileSync(rowsFile, rows().filter((r) => !gone.has(r.id)).map((r) => `${JSON.stringify(r)}\n`).join(""));
    say(`set aside, to be asked again: ${gone.size} questions`);
  }
  money.settle(id, ledger());
  if (gone.size) throw new Stop(LIMITED, 3);
  if (stopping) throw new Stop("stopped by you; start it again to go on", 130);
  if (code !== 0) throw new Stop(`the runner of the search ended with ${code} in ${folder}; start it again to go on`);
  money.entries.find((x) => x.id === id).done = true;
  money.save();
  return rows();
}
const sum = (a) => a.reduce((n, x) => n + x, 0);
/** Places of each arm, only of questions that every arm has answered. */
function figures(folders, arms) {
  const f = Object.fromEntries(arms.map((a) => [a, { places: 0, foundN: 0, listed: 0, listedFound: 0, only: 0, opened: 0, good: 0, all: 0, usd: 0, ms: [], questions: 0 }]));
  for (const [folder, rows] of folders) for (const q of read_(join(W, folder, "labels/questions.json")).queries) {
    const mine = arms.map((a) => rows.find((r) => r.id === q.id && r.arm === a));
    if (mine.some((r) => r === undefined)) continue;
    for (const [i, a] of arms.entries()) {
      const r = mine[i], t = f[a], has = (l) => (e) => isFound(e, l);
      const p = precisionOf(q.expect, r.ranges, (path) => toLines(readFileSync(join(W, folder, "repos", q.repo, path), "utf8")));
      t.questions++; t.places += q.expect.length; t.good += p.good; t.all += p.all; t.usd += sum(r.calls.map((c) => c.usd)); t.ms.push(r.ms);
      for (const e of q.expect) {
        const found = has(r.ranges)(e), listed = has(r.list)(e), only = r.entries.length > 0 && !listed && has([...r.list, ...r.entries])(e);
        t.foundN += found; t.listed += listed; t.listedFound += listed && found; t.only += only; t.opened += only && has([...r.list, ...r.opened])(e);
      }
    }
  }
  for (const t of Object.values(f)) Object.assign(t, { found: (100 * t.foundN) / t.places, precision: t.all === 0 ? 0 : (100 * t.good) / t.all, cents: (100 * t.usd) / t.questions, seconds: t.ms.sort((a, b) => a - b)[t.ms.length >> 1] / 1000, ms: undefined });
  return f;
}
async function p2() {
  if (!existsSync(join(HFY, "bench/find-contents.mjs"))) throw new Stop(`${HFY} has no bench/find-contents.mjs: it lacks the work of build/contents`);
  if (!existsSync(join(W, "new-b/repos"))) throw new Stop("start `prepare` first");
  const used = await search("set4", "p2-old", ["contents", "double"]);
  const old = figures([["set4", used]], ["contents", "double"]);
  const choice = rules.choose({ places: old.contents.places, contents: { ...old.contents, found: old.contents.foundN }, double: { ...old.double, found: old.double.foundN } });
  write(join(OUT, "p2-choice.json"), { ...choice, figures: old });
  choice.why.forEach(say);
  // in a dry run the stand-in's picks mean nothing: a test, or you, may name the arm
  const arm = (!PAY && ENV.PUSH_ARM) || choice.arm;
  if (arm === null) { write(join(OUT, "p2.json"), { passed: false, say: choice.why }); return say(`P2: NOT PASSED, both are out; nothing is spent on the new questions. ${spent()}`); }
  say(`goes on to the new questions: ${arm}`);
  const arms = ["today", arm], a = await search("new-a", "p2-new", arms), half = figures([["new-a", a]], arms);
  if (rules.hopeless(half.today, half[arm])) {
    const why = `after half of the new questions ${arm} costs ${half[arm].cents.toFixed(3)} cent a question, today's search ${half.today.cents.toFixed(3)}: the mark is a tenth more, the second half can not mend that`;
    write(join(OUT, "p2.json"), { passed: false, arm, figures: half, say: [why] });
    return say(`P2: NOT PASSED; ${why}. ${spent()}`);
  }
  const all = figures([["new-a", a], ["new-b", await search("new-b", "p2-new", arms)]], arms), v = rules.p2(all.today, all[arm]);
  write(join(OUT, "p2.json"), { ...v, arm, figures: all });
  v.say.forEach(say);
  say(`P2: ${v.passed ? "PASSED" : "NOT PASSED"} with ${arm}, ${all.today.questions} questions, ${all.today.places} places. ${spent()}`);
}

// ---------------------------------------------------------------- P3
const TOOLS = "Bash,Read,Edit,Write,Glob,Grep,mcp__plugin_hfy-search_hfy__find,mcp__plugin_hfy-search_hfy__get";
function runOf(job, arm, lean) {
  const options = ["--model", MODEL, "--max-budget-usd", String(CAP), "--permission-mode", "acceptEdits", "--allowedTools", TOOLS, "--disallowedTools", "WebFetch,WebSearch"];
  const searching = [["hfy", "on", "search", "--yes"], ["hfy", "scout", "on", "--yes"]];
  return {
    from: base(job),
    // the plain question builds the index before the clock starts
    steps: () => (arm === "low" ? [] : [...searching, ...(arm === "lean" ? [["hfy", "on", "lean", "--yes"]] : []), ["hfy", "find", "--no-scout", "main"]]),
    command: () => (arm === "check" ? ["hfy", "job", "run", "../request.md", "--check", jobOf(job).check, ...(lean ? ["--lean"] : []), "--", ...options]
      : ["claude", "-p", "--output-format", "stream-json", "--verbose", "--effort", arm === "low" ? "low" : "medium", ...options]),
    request: label(`jobs/${job}/request.md`).toString("utf8"),
  };
}
/** Did the run look where the answers are, or into another run? */
const peeked = (box) => {
  const text = readdirSync(join(box, "raw")).filter((f) => f.endsWith(".out")).map((f) => read(join(box, "raw", f))).join("\n");
  const others = [...text.matchAll(/\/boxes\/(p[13]-[\w-]+)/g)].map((m) => m[1]).filter((n) => !box.endsWith(n) && !box.split("/").at(-1).startsWith(n));
  return /find-new-5|hidden_cachelimit|zz-hidden|right\.patch/.test(text) ? "it came upon the hidden check" : others.length ? "it came upon another run" : null;
};
async function p3() {
  for (const job of JOBS) if (read_(join(W, "jobs", job, "proved.json")) === null) throw new Stop("start `prepare` first");
  const before = read_(join(OUT, "p1.json"));
  if (!argv.includes("--no-lean") && !before?.whole) throw new Stop("P1 comes first: P3 needs to know whether lean makes the start smaller (or say --no-lean)");
  const lean = !argv.includes("--no-lean") && before.leanInP3;
  const file = (job, round, arm) => join(RUNS, `p3-${job}-${round}-${arm}.json`), rowOf = (...a) => read_(file(...a));
  const keep = (r, pay = {}) => {
    const [, job, round, arm] = r.name.split("-");
    const project = join(r.box, "project"), seen = peeked(r.box), c = r.cut ? { right: false, failed: [r.cut] } : seen ? { right: false, failed: [seen] } : hidden(job, project);
    git(project, "add", "-A");
    writeFileSync(join(RUNS, `${r.id}.patch`), git(project, "diff", "--cached", "HEAD", "--", ".", ":!.claude"));
    const row = { ...r, job, round: Number(round), arm, right: c.right, failed: c.failed, notes: c.notes, ...pay };
    write(file(job, round, arm), row);
    kept(r.id);
    rmSync(join(project, "node_modules"), { recursive: true, force: true }); // 130 MB for each run; the answers stay
    say(`${line(r)}; ${r.cut ? `cut off: ${r.cut}` : row.right ? "right" : `WRONG: ${row.failed.join("; ")}`}`);
  };
  for (const r of await takeOver("p3")) keep(r);
  /** A run that was cut off takes its partner with it: both are run again. */
  const voids = (job, round) => { for (const couple of rules.COUPLES) if (couple.some((a) => rowOf(job, round, a)?.cut)) for (const a of couple) if (rowOf(job, round, a)) setAside(file(job, round, a), "its pair was cut off"); };
  const rows = () => JOBS.flatMap((j) => ROUNDS.flatMap((r) => rules.first(lean).map((a) => rowOf(j, r, a)))).filter((r) => r !== null);
  let stopped = null, limited = false, group = 0;
  rounds: for (const round of ROUNDS) {
    let arms = rules.first(lean);
    if (round === 2) {
      const next = rules.second(rows().filter((r) => r.round === 1), JOBS, lean);
      write(join(OUT, "p3-after-round-1.json"), next);
      next.why.forEach(say);
      arms = next.arms;
    }
    for (const job of JOBS) {
      voids(job, round);
      const running = new Map(), over = [];
      for (const arm of rules.order(group++, arms)) {
        if (rowOf(job, round, arm) !== null) continue;
        const name = `p3-${job}-${round}-${arm}`;
        let run = null;
        // at most three at once; and if the money does not fit beside those that run, it may fit when one of them has ended for less
        while (!stopping && !limited && (running.size >= AT_ONCE || (run = launch(name, "p3", RUN, runOf(job, arm, lean))) === null) && running.size > 0) await Promise.race(running.values());
        if (stopping) { stopped = "stopped by you"; break; }
        if (limited) break;
        if (run === null) { stopped = `the money does not hold another run: $${money.room("p3").toFixed(3)} left, $${RUN} needed`; break; }
        running.set(name, ended(run.box).then(() => { const r = settle(run); running.delete(name); over.push(r); limited ||= r.cut === "the usage limit of the service"; }));
        await sleep(GAP);
      }
      await Promise.all(running.values());
      // only now, when no model works any more, the hidden checks are laid down
      for (const r of over) keep(r);
      voids(job, round);
      if (limited) throw new Stop(`${LIMITED} ${spent()}`, 3);
      if (stopped) break rounds;
    }
  }
  const v = rules.p3(rows(), { lean, planned: JOBS.length * ROUNDS.length, stopped });
  write(join(OUT, "p3.json"), v);
  v.say.forEach(say);
  say(spent());
}

// ---------------------------------------------------------------- report
function report() {
  const rows = existsSync(RUNS) ? readdirSync(RUNS).filter((f) => f.startsWith("p3-") && f.endsWith(".json")).map((f) => read_(join(RUNS, f))) : [];
  for (const p of ["p1", "p2-choice", "p2", "p3-after-round-1", "p3"]) { const v = read_(join(OUT, `${p}.json`)); if (v) say(`\n${p}${v.passed === undefined ? "" : v.passed ? ": PASSED" : ": NOT PASSED"}\n${(v.say ?? v.why ?? []).join("\n")}`); }
  if (rows.length) say(`\n${"job".padEnd(12)}round arm      paid   if cold right requests seconds own searches`);
  for (const r of rows) say(`${r.job.padEnd(12)}${r.round}     ${r.arm.padEnd(8)} ${(r.paid ?? 0).toFixed(3)}  ${r.cold.toFixed(3)}   ${r.right ? "yes" : "NO "}   ${String(r.requests).padStart(4)}     ${String(Math.round(r.seconds ?? 0)).padStart(5)}  ${r.searchesBefore + r.searchesAfter}`);
  const l = read_(join(OUT, "ledger.json"));
  if (l) say(`\nspent: $${l.spent.toFixed(3)} of $${l.limits.all}; ${Object.keys(l.limits).filter((k) => k !== "all").map((k) => `${k} $${l.entries.filter((e) => e.part === k).reduce((n, e) => n + (e.usd ?? e.held), 0).toFixed(3)} of $${l.limits[k]}`).join(", ")}`);
}

async function main() {
  if (!["prepare", "p1", "p2", "p3", "report"].includes(mode) || W === null) throw new Stop("usage: node bench/push/push.mjs prepare|p1|p2|p3|report --work DIR [--hfy DIR] [--pay]", 2);
  if (process.platform !== "linux") throw new Stop("this runs on Linux only", 2);
  if (mode === "report") return report();
  // only a person decides that this is paid and that code goes to a model, as with `hfy scout on`
  const by = ["CLAUDECODE", "AI_AGENT", "OPENCODE", "CURSOR_AGENT"].find((k) => ENV[k]);
  if (PAY && by) throw new Stop(`--pay is for a person at an ordinary terminal; this one was started by an AI tool ($${by} is set). Nothing was started`, 2);
  for (const [f, what] of [["src/lean/list.mjs", "build/lean"], ["src/job/check.ts", "build/job-check"], ["bench/find-contents.mjs", "build/contents"]]) if (!existsSync(join(HFY, f))) throw new Stop(`${HFY} lacks ${f}, the work of ${what}. Give a checkout that has it: --hfy DIR`, 2);
  mkdirSync(W, { recursive: true });
  if (mode === "prepare") { for (const job of JOBS) prepareJob(job); return prepareQuestions(); }
  open();
  await { p1, p2, p3 }[mode]();
}
if (process.argv[1] === fileURLToPath(import.meta.url)) main().catch((e) => { console.error(e instanceof Stop ? e.message : e); process.exitCode = e.code ?? 1; if (typeof process.exitCode !== "number") process.exitCode = 1; });
