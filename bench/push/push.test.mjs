// The dry run of the runner: a made-up Claude Code (stand-in.mjs), made-up projects, an empty home. Nothing is asked and nothing is paid. Linux.
//   node --no-warnings --test bench/push/push.test.mjs
// HFY=<checkout with build/lean, build/job-check and build/contents> if this one does not have them yet; without it only the rules and the ledger are tried.
import assert from "node:assert/strict";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { signIn } from "./box.mjs";
import { LIMITS, Money, RUN } from "./money.mjs";
import * as rules from "./rules.mjs";

const HERE = import.meta.dirname, HFY = resolve(process.env.HFY ?? join(HERE, "../.."));
const whole = process.platform === "linux" && existsSync(join(HFY, "src/lean/list.mjs")) && existsSync(join(HFY, "src/job/check.ts")) && existsSync(join(HFY, "bench/find-contents.mjs"));
const skip = whole ? false : "needs Linux and a checkout with lean, --check and the two settings of the search: HFY=DIR";
const put = (f, t) => { mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, t); };
const json = (f) => JSON.parse(readFileSync(f, "utf8"));
const temp = (t) => { const d = mkdtempSync(join(tmpdir(), "push-")); t.after(() => rmSync(d, { recursive: true, force: true, maxRetries: 5 })); return d; };

// ---------------------------------------------------------------- the ledger
test("money: no part and not the whole goes over its limit, and what was never settled counts as spent", (t) => {
  const f = join(temp(t), "ledger.json");
  assert.equal(LIMITS.all, 7.8);
  assert.ok(LIMITS.p1 + LIMITS["p2-old"] + LIMITS["p2-new"] + LIMITS.p3 <= 7.7 + 1e-9);
  let m = new Money(f, { all: 2, p1: 1, p3: 1.5 });
  assert.equal(m.hold("a", "p1", 0.6), true);
  assert.equal(m.hold("b", "p1", 0.6), false, "the part is full while the first is open");
  m.settle("a", 0.3);
  assert.equal(m.hold("b", "p1", 0.6), true);
  m = new Money(f, { all: 2, p1: 1, p3: 1.5 }); // the runner died here
  assert.equal(m.spent("p1").toFixed(2), "0.90");
  assert.equal(m.hold("c", "p3", 1.2), false, "the whole is full though the part is not");
  assert.equal(m.hold("c", "p3", 1.1), true);
  m.settle("c", null);
  assert.equal(m.spent().toFixed(2), "2.00", "a cost nobody knows counts with all that was set aside");
  assert.equal(m.hold("d", "p3", 0.01), false);
});

// ---------------------------------------------------------------- the rules
const pair = (w, l, warnings = []) => ({ name: "x", without: w, with: l, warnings });
test("P1: 4,000 tokens fewer each time, and no warning", () => {
  assert.equal(rules.p1([pair(19300, 15300), pair(19300, 14000)]).passed, true);
  const small = rules.p1([pair(19300, 15301), pair(19300, 10000)]);
  assert.deepEqual([small.passed, small.leanInP3], [false, false]);
  const warned = rules.p1([pair(19300, 14000, ["unknown tool"])]);
  assert.deepEqual([warned.passed, warned.leanInP3], [false, true]);
  assert.deepEqual(((v) => [v.passed, v.whole])(rules.p1([pair(19300, undefined)])), [false, false]);
});
test("P2: which arm goes on after set 4", () => {
  const f = (c, d) => rules.choose({ places: 100, contents: { found: 60, only: 10, opened: 5, ...c }, double: { found: 58, listed: 50, listedFound: 35, ...d } }).arm;
  assert.equal(f({}, {}), "contents", "leads by 2 points");
  assert.equal(f({ found: 59 }, {}), "double", "leads by 1");
  assert.equal(f({ opened: 4 }, {}), "double", "Haiku opened under half");
  assert.equal(f({}, { listedFound: 34 }), "contents");
  assert.equal(f({ opened: 4 }, { listedFound: 34 }), null, "both out: nothing is spent on new questions");
  assert.equal(f({ found: 59 }, { listedFound: 34 }), null, "contents without their lead do not go on by default");
});
test("P2: the marks on the new questions", () => {
  const today = { found: 60, precision: 40, seconds: 3, cents: 0.8 };
  const ok = (x) => rules.p2(today, { found: 63, precision: 37, seconds: 3.3, cents: 0.88, ...x }).passed;
  assert.equal(ok({}), true);
  for (const x of [{ found: 62.9 }, { precision: 36.9 }, { seconds: 3.31 }, { cents: 0.89 }]) assert.equal(ok(x), false, JSON.stringify(x));
  assert.equal(rules.hopeless(today, { cents: 1.05 }), true);
  assert.equal(rules.hopeless(today, { cents: 1.03 }), false);
});
const rowsOf = (over = {}) => ["a", "b"].flatMap((job) => [1, 2].flatMap((round) => [["search", 0.4], ["lean", 0.35], ["low", 0.38], ["check", 0.3]].map(([arm, cold]) => ({ job, round, arm, cold, requests: 10, right: true, ...over[arm], ...over[`${arm} ${job}`], ...over[`${arm} ${job} ${round}`] }))));
const round1 = (over) => rules.second(rowsOf(over).filter((r) => r.round === 1), ["a", "b"], true).arms.join();
test("P3: who runs again after round 1", () => {
  assert.equal(round1({}), "search,lean,low,check");
  assert.equal(round1({ "lean a": { right: false } }), "low,check", "lean wrong: today's search has no rival left either");
  assert.equal(round1({ lean: { cold: 0.41 } }), "low,check", "lean dearer on both jobs");
  assert.equal(round1({ "lean a": { cold: 0.41 } }), "search,lean,low,check", "dearer on one job only");
  assert.equal(round1({ check: { cold: 0.39 } }), "search,lean");
  assert.equal(round1({ "check b": { right: false } }), "search,lean");
  assert.equal(round1({ "low b": { right: false } }), "search,lean,check");
  assert.equal(round1({ "search b": { right: false } }), "lean,low,check");
  assert.equal(round1({ lean: { right: false }, check: { right: false } }), "");
  assert.equal(rules.second(rowsOf({}).filter((r) => r.round === 1 && r.arm !== "lean"), ["a", "b"], false).arms.join(), "search,low,check");
});
test("P3: the marks", () => {
  const v = (over, rows = rowsOf(over)) => { const x = rules.p3(rows, { lean: true, planned: 4 }); return [x.lean, x.check]; };
  assert.deepEqual(v({}), [true, true]);
  assert.deepEqual(v({ lean: { requests: 13 } }), [false, true], "three requests more");
  assert.deepEqual(v({ lean: { cold: 0.41 } }), [false, true]);
  assert.deepEqual(v({ check: { cold: 0.33 } }), [true, false], "under a tenth cheaper than search + lean");
  assert.deepEqual(v({ "check a 2": { right: false } }), [true, false]);
  assert.deepEqual(v({}, rowsOf({}).filter((r) => !(r.round === 2 && r.job === "b" && r.arm === "low"))), [true, false], "a pair is missing");
});
test("P3: the order of the arms changes from group to group, and partners stay side by side", () => {
  const all = [0, 1, 2, 3].map((g) => rules.order(g, rules.first(true)));
  assert.equal(new Set(all.map(String)).size, 4);
  assert.equal(new Set(all.map((o) => o[0])).size, 4, "each arm is the first once");
  for (const o of all) for (const [a, b] of rules.COUPLES) assert.equal(Math.abs(o.indexOf(a) - o.indexOf(b)), 1);
});
test("sign-in: the person's own, only its short key, and refused shortly before it ends", (t) => {
  const HOME = temp(t), at = Date.now();
  assert.throws(() => signIn({ HOME }), /no sign-in/);
  put(join(HOME, ".claude/.credentials.json"), JSON.stringify({ claudeAiOauth: { accessToken: "short", refreshToken: "long", expiresAt: at + 3_600_000 } }));
  assert.deepEqual(signIn({ HOME }, at), { CLAUDE_CODE_OAUTH_TOKEN: "short" });
  assert.throws(() => signIn({ HOME }, at + 1_900_000), /about to be renewed/);
  assert.deepEqual(signIn({ HOME, ANTHROPIC_API_KEY: "k" }), { ANTHROPIC_API_KEY: "k" });
});

// ---------------------------------------------------------------- the whole way, with the stand-in
const sh = (cwd, ...a) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.invalid", ...a], { cwd, encoding: "utf8" });
/** Two made-up projects as jobs, a made-up set of questions, and a work folder that is prepared. */
function world(t) {
  const dir = temp(t), labels = join(dir, "labels"), project = join(dir, "origin");
  put(join(project, "sum.sh"), "echo wrong\n");
  put(join(project, "read.js"), "export function readBox(name) {\n  return name + 1;\n}\n// main\n");
  sh(project, "init", "-q"); sh(project, "add", "-A"); sh(project, "commit", "-qm", "x");
  const commit = sh(project, "rev-parse", "HEAD").trim();
  const patch = (to) => { put(join(project, "sum.sh"), to); const p = sh(project, "diff"); sh(project, "checkout", "-q", "."); return p; };
  const right = patch('echo "right $1"\n'), half = patch("echo right\n");
  for (const job of ["one", "two"]) {
    const j = join(labels, "jobs", job);
    put(join(j, "job.json"), JSON.stringify({ remote: project, commit, prepare: [], check: "sh visible.sh", hidden: [["sh", "hidden.sh"]] }));
    put(join(j, "request.md"), "Make it right.\n");
    put(join(j, "visible/visible.sh"), "sh sum.sh | grep -q right\n");
    put(join(j, "hidden/hidden.sh"), "test \"$(sh sum.sh 5)\" = 'right 5'\n");
    put(join(j, "right.patch"), right);
    put(join(j, "half.patch"), half);
  }
  const set = (names) => JSON.stringify({ schema_version: 1, set: "x", repos: Object.fromEntries(names.map((n) => [n, { remote: project, commit }])), queries: names.map((n) => ({ id: `${n}-n01`, repo: n, kind: "how-it-works", query: "what does the box give back when it is read", expect: [{ path: "read.js", startLine: 1, endLine: 3, why: "x" }], answer: "x" })) });
  put(join(labels, "questions.json"), set(["r1", "r2"]));
  put(join(labels, "set4/labels/questions.json"), set(["r3"]));
  put(join(labels, "set4/raw/choose-1.jsonl"), "");
  const w = join(dir, "work"), env = { ...process.env, PUSH_JOBS: "one,two", PUSH_FAKE: join(dir, "plan.json") };
  for (const k of ["CLAUDECODE", "AI_AGENT", "NODE_TEST_CONTEXT", "PUSH_ARM"]) delete env[k];
  const x = {
    dir, w, env, right: join(labels, "jobs/one/right.patch"), half: join(labels, "jobs/one/half.patch"),
    args: (mode, ...more) => ["--no-warnings", join(HERE, "push.mjs"), mode, "--hfy", HFY, "--work", w, "--labels", labels, ...more],
    run: (mode, ...more) => { const r = spawnSync(process.execPath, x.args(mode, ...more), { env, encoding: "utf8", timeout: 110_000 }); return { ...r, all: r.stdout + r.stderr }; },
    plan: (p) => put(env.PUSH_FAKE, JSON.stringify({ "*": { usd: 0.3, patch: x.right }, ...p })),
    calls: () => (existsSync(`${env.PUSH_FAKE}.calls`) ? readFileSync(`${env.PUSH_FAKE}.calls`, "utf8").trim().split("\n").map((l) => JSON.parse(l)) : []),
    starts: () => x.calls().filter((c) => c.what === "start" && !c.resumed).map((c) => c.run),
    ledger: () => json(join(w, "dry/ledger.json")), row: (n) => json(join(w, "dry/runs", `${n}.json`)),
    limits: (l) => { put(join(dir, "limits.json"), JSON.stringify({ ...LIMITS, ...l })); env.PUSH_LIMITS = join(dir, "limits.json"); },
    p1Done: () => put(join(w, "dry/p1.json"), JSON.stringify({ whole: true, leanInP3: true, say: [] })),
  };
  const r = x.run("prepare");
  assert.equal(r.status, 0, r.all);
  x.plan({});
  return x;
}

test("prepare: a job whose hidden check does not fail on the untouched project is refused", { skip }, (t) => {
  const x = world(t);
  put(join(x.dir, "labels/jobs/one/hidden/hidden.sh"), "exit 0\n");
  rmSync(join(x.w, "jobs"), { recursive: true });
  const r = x.run("prepare");
  assert.equal(r.status, 1);
  assert.match(r.all, /one: the untouched project should fail/);
});

test("--pay is refused to an AI tool, and P3 before P1", { skip }, (t) => {
  const x = world(t);
  x.env.CLAUDECODE = "1";
  assert.match(x.run("p3", "--pay").all, /for a person at an ordinary terminal/);
  assert.equal(existsSync(join(x.w, "paid")), false);
  delete x.env.CLAUDECODE;
  assert.match(x.run("p3").all, /P1 comes first/);
});

test("P1: eight starts, the sizes from the records, the typed one too; done starts are not paid again", { skip }, (t) => {
  const x = world(t);
  x.plan({ "*": { usd: 0.05, requests: 1 } });
  const r = x.run("p1");
  assert.equal(r.status, 0, r.all);
  assert.match(r.all, /P1: PASSED/);
  assert.equal(x.starts().length, 8);
  assert.equal(x.row("p1-typed-with").tokens, 14400);
  assert.equal(x.row("p1-typed-without").tokens, 19300);
  assert.ok(x.calls().filter((c) => c.what === "start").every((c) => c.effort === "low"));
  x.run("p1");
  assert.equal(x.starts().length, 8, "nothing was started twice");
});
test("P1: too small a gain drops the lean arm of P3", { skip }, (t) => {
  const x = world(t);
  x.plan({ "*": { usd: 0.05, requests: 1 }, "p1-job-with": { less: 3999 } });
  const r = x.run("p1");
  assert.match(r.all, /P1: NOT PASSED; P3 leaves the lean arm out/);
  x.plan({});
  const p3 = x.run("p3");
  assert.equal(p3.status, 0, p3.all);
  assert.equal(x.starts().filter((n) => n.startsWith("p3-")).length, 12);
  assert.ok(!x.starts().some((n) => n.endsWith("-lean")));
  assert.ok(!x.calls().some((c) => c.run.endsWith("-check") && c.args.join().includes("Workflow")), "--check without --lean");
});
test("P1 stops at its money", { skip }, (t) => {
  const x = world(t);
  x.limits({ p1: 0.2 });
  x.plan({ "*": { usd: 0.06 } });
  const r = x.run("p1");
  assert.match(r.all, /the money of P1 \(\$0.2\) does not hold another start/);
  assert.equal(x.starts().length, 3);
});

/** The most runs that were going at the same time. */
const together = (calls) => { let n = 0, most = 0; for (const c of [...calls].sort((a, b) => a.at - b.at)) { n += c.what === "start" ? 1 : -1; most = Math.max(most, n); } return most; };
test("P3: sixteen runs, at most three at once, each arm with its own options, everything kept", { skip }, (t) => {
  const x = world(t);
  x.p1Done();
  x.plan({ "*": { usd: 0.3, patch: x.right, ms: 400, find: "what does the box give back when it is read" }, ...Object.fromEntries(["one", "two"].flatMap((j) => [1, 2].map((r) => [`p3-${j}-${r}-check`, { usd: 0.2 }]))) });
  const r = x.run("p3");
  assert.equal(r.status, 0, r.all);
  assert.equal(x.starts().length, 16);
  assert.equal(together(x.calls()), 3);
  assert.notEqual(x.starts()[0].split("-")[3], x.starts().find((n) => n.startsWith("p3-two-1")).split("-")[3], "another arm begins");
  const [search, lean, low, check] = ["search", "lean", "low", "check"].map((a) => ({ row: x.row(`p3-one-1-${a}`), call: x.calls().find((c) => c.run === `p3-one-1-${a}`) }));
  assert.deepEqual([search, lean, low, check].map((y) => y.call.effort), ["medium", "medium", "low", "low"]);
  assert.ok([search, lean, low, check].every((y) => y.row.right && y.call.args.join(" ").includes("--max-budget-usd 0.5")));
  assert.ok(check.call.args.join().includes("Workflow") && !search.call.args.join().includes("Workflow"));
  assert.match(readFileSync(join(lean.row.box, "project/.claude/settings.local.json"), "utf8"), /Workflow/);
  assert.equal(existsSync(join(low.row.box, "setup.txt")), false, "plain Claude Code gets nothing of ours");
  assert.ok(readdirSync(join(search.row.box, "raw")).some((f) => f.endsWith(".out")));
  assert.match(readFileSync(join(x.w, "dry/runs/p3-one-1-low#1.patch"), "utf8"), /right \$1/);
  assert.equal(existsSync(join(search.row.box, "project/hidden.sh")), false, "the hidden check never comes into the folder of a run");
  assert.match(r.all, /lean: PASSED|lean: NOT PASSED/);
  assert.ok(Math.abs(x.ledger().spent - x.ledger().entries.reduce((n, e) => n + e.usd, 0)) < 1e-9);
  assert.match(x.run("report").all, /spent: \$/);
});
test("P3: --check goes on once at medium when the check is red, and the cost holds both parts", { skip }, (t) => {
  const x = world(t);
  x.p1Done();
  x.env.PUSH_JOBS = "one";
  x.plan({ "p3-one-1-check": { patch: null, usd: 0.1, again: { patch: x.right, usd: 0.15 } } });
  const r = x.run("p3");
  assert.equal(r.status, 0, r.all);
  const parts = x.calls().filter((c) => c.run === "p3-one-1-check" && c.what === "start");
  assert.deepEqual(parts.map((c) => [c.resumed, c.effort]), [[false, "low"], [true, "medium"]]);
  assert.equal(x.row("p3-one-1-check").claude.toFixed(2), "0.25");
  assert.equal(x.row("p3-one-1-check").right, true);
});
test("P3: an arm that is wrong on the hidden check in round 1 is not run again", { skip }, (t) => {
  const x = world(t);
  x.p1Done();
  x.plan({ "p3-two-1-lean": { patch: x.half } });
  const r = x.run("p3");
  assert.match(r.all, /lean is not run again: wrong on the hidden check of two/);
  assert.deepEqual(x.starts().filter((n) => n.includes("-2-")).map((n) => n.split("-")[3]).sort(), ["check", "check", "low", "low"]);
});
test("P3: an arm that was dearer than its rival on both jobs is not run again", { skip }, (t) => {
  const x = world(t);
  x.p1Done();
  x.plan({ "p3-one-1-check": { usd: 0.31 }, "p3-two-1-check": { usd: 0.32 } });
  const r = x.run("p3");
  assert.match(r.all, /check is not run again: dearer than low on every job/);
  assert.deepEqual([...new Set(x.starts().filter((n) => n.includes("-2-")).map((n) => n.split("-")[3]))].sort(), ["lean", "search"]);
});
test("P3 stops before its money is spent, and never holds more than the limit", { skip }, (t) => {
  const x = world(t);
  x.p1Done();
  x.limits({ p3: 2.0 });
  x.plan({ "*": { usd: 0.5, patch: x.right } });
  const r = x.run("p3");
  assert.equal(r.status, 0, r.all);
  assert.match(r.all, /the money does not hold another run/);
  assert.equal(x.starts().length, 3, "0.5 + 0.5 + 0.5 + 0.6 is over 2.0");
  assert.ok(x.ledger().spent <= 2.0);
  x.limits({ all: 0.9 });
  rmSync(join(x.w, "dry/ledger.json"));
  assert.match(x.run("p3").all, /does not hold another run/);
});
test("the usage limit voids the pair and stops; the next start repeats only that pair", { skip }, (t) => {
  const x = world(t);
  x.p1Done();
  const cheap = { "*": { usd: 0.2, patch: x.right } };
  x.plan({ ...cheap, "p3-one-1-lean": { limit: true, usd: 0.1, ms: 300 } });
  const r = x.run("p3");
  assert.equal(r.status, 3, r.all);
  assert.match(r.all, /usage limit of the service was reached/);
  assert.equal(x.starts().filter((n) => n.includes("two")).length, 0, "the next job was not begun");
  assert.equal(readdirSync(join(x.w, "dry/runs")).filter((f) => f.startsWith("void-")).length, 2);
  const [paid, before] = [x.ledger().spent, x.starts().length];
  x.plan(cheap);
  const again = x.run("p3");
  assert.equal(again.status, 0, again.all);
  const n = (name) => x.starts().filter((s) => s === `p3-one-1-${name}`).length;
  assert.deepEqual([n("search"), n("lean")], [2, 2]);
  assert.ok(n("low") <= 1 && n("check") === 1, "the other pair is not repeated");
  assert.ok(x.ledger().spent > paid, "the money of the voided pair stays spent");
  assert.deepEqual(Object.values(Object.groupBy(x.starts(), (s) => s)).filter((l) => l.length > 1).map((l) => l[0]).sort(), ["p3-one-1-lean", "p3-one-1-search"]);
  assert.equal(new Set(x.starts()).size, 16, `${before} before\n${x.starts().join("\n")}\n${again.all}`);
});
test("a runner that is killed: its runs end by themselves, are taken over, and are not paid twice", { skip }, async (t) => {
  const x = world(t);
  x.p1Done();
  x.env.PUSH_JOBS = "one";
  x.plan({ "*": { usd: 0.3, patch: x.right, ms: 2500 } });
  const child = spawn(process.execPath, x.args("p3"), { env: x.env, stdio: "ignore" });
  while (x.starts().length < 2) await new Promise((ok) => setTimeout(ok, 50));
  child.kill("SIGKILL");
  await new Promise((ok) => child.on("close", ok));
  const begun = x.starts();
  const r = x.run("p3");
  assert.equal(r.status, 0, r.all);
  for (const name of begun) assert.equal(x.starts().filter((s) => s === name).length, 1, `${name} was paid once`);
  assert.equal(x.starts().length, 8);
  assert.equal(x.ledger().entries.length, 8);
});
test("a runner that is killed while it checks the results: what was paid is checked again, not run again", { skip }, async (t) => {
  const x = world(t);
  x.p1Done();
  x.env.PUSH_JOBS = "one";
  put(join(x.dir, "labels/jobs/one/hidden/hidden.sh"), "sleep 1; test \"$(sh sum.sh 5)\" = 'right 5'\n");
  const child = spawn(process.execPath, x.args("p3"), { env: x.env, stdio: "ignore" });
  while (x.calls().filter((c) => c.what === "end").length < 4) await new Promise((ok) => setTimeout(ok, 50));
  await new Promise((ok) => setTimeout(ok, 1700));
  child.kill("SIGKILL");
  await new Promise((ok) => child.on("close", ok));
  assert.ok(x.ledger().entries.some((e) => e.usd !== null && !e.kept), "the case that is meant: booked, not yet written down");
  const r = x.run("p3");
  assert.equal(r.status, 0, r.all);
  assert.equal(x.starts().length, 8);
  assert.equal(x.ledger().spent.toFixed(2), "2.40");
});
test("Ctrl-C: nothing new is started, what runs is waited for and kept", { skip }, async (t) => {
  const x = world(t);
  x.p1Done();
  x.plan({ "*": { usd: 0.3, patch: x.right, ms: 2000 } });
  const child = spawn(process.execPath, x.args("p3"), { env: x.env, stdio: "ignore" });
  while (x.starts().length < 1) await new Promise((ok) => setTimeout(ok, 50));
  child.kill("SIGINT");
  await new Promise((ok) => child.on("close", ok));
  const n = x.starts().length;
  assert.ok(n <= 3);
  assert.equal(readdirSync(join(x.w, "dry/runs")).filter((f) => /^p3-.*\.json$/.test(f)).length, n);
  assert.ok(x.ledger().entries.every((e) => e.usd === 0.3));
});

// ---------------------------------------------------------------- P2, over the search's own runner and its own stand-in
test("P2: both arms on the used set, one arm and today's search on the new questions; a second start asks nothing", { skip }, (t) => {
  const x = world(t);
  x.env.PUSH_ARM = "contents";
  const r = x.run("p2");
  assert.equal(r.status, 0, r.all);
  const rows = (f) => readFileSync(join(x.w, f, "stand-in/rows.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
  assert.deepEqual(rows("set4").map((q) => q.arm).sort(), ["contents", "double"]);
  for (const f of ["new-a", "new-b"]) assert.deepEqual(rows(f).map((q) => q.arm).sort(), ["contents", "today"]);
  assert.match(r.all, /P2: (NOT )?PASSED with contents, 2 questions/);
  const before = rows("new-a").length;
  assert.equal(x.run("p2").status, 0);
  assert.equal(rows("new-a").length, before);
  assert.ok(x.ledger().spent <= 1.8);
});
test("P2 does not start a folder whose limit does not fit", { skip }, (t) => {
  const x = world(t);
  x.limits({ "p2-old": 0.59 });
  const r = x.run("p2");
  assert.equal(r.status, 1);
  assert.match(r.all, /does not hold set4/);
});
