// The budget as arithmetic: R-B1 to R-B10, R-E1 to R-E3, R-H1 and R-H3 of docs/writing-limit/SPEC.md section 10. The same through the command: limit.test.ts.
import { test } from "node:test";
import assert from "node:assert/strict";
import { admit, capOf, except, isReference, judge, plan, planned, raise, replan, rule } from "./budget.ts";
import type { Count, Work } from "./budget.ts";
import { weigh } from "./measure.ts";
import { DEFAULTS, KINDS, newTask } from "./state.ts";
import type { Kind, Settings, Task } from "./state.ts";
import * as text from "./text.ts";
import { random } from "./testkit.ts";

const files = (all: Record<string, string>, old: Record<string, string> = {}): ReturnType<typeof weigh> =>
  weigh({ changes: Object.entries(all).map(([path, t]) => ({ path, old: path in old ? { text: old[path] as string, bytes: 1 } : null, now: { text: t, bytes: 1 } })), notes: [] });
/** Lines of 5 units each, all different. */
const units = (n: number, tag = "v"): string => Array.from({ length: n / 5 }, (_, i) => `let ${tag}${i} = ${i};\n`).join("");
const count = (w: ReturnType<typeof weigh>, counted = w.measure.counted): Count => ({ measure: { ...w.measure, counted }, evidence: w.evidence, notes: [], at: new Date().toISOString() });
const work = (counted: number, w = files({})): Work => ({ counted, measure: w.measure, evidence: w.evidence });
const task = (estimate?: number, kind: Kind = "feature", settings: Partial<Settings> = {}): Task => {
  const t = newTask("t", { ...DEFAULTS, ...settings });
  if (estimate !== undefined) plan(t, estimate, kind, "agent");
  return t;
};
const lines = (t: Task): unknown[] => [t.cap, t.budget, t.refuse_above, t.send_back_above];
const why = "the parser must also read the old form";

test("R-B1: the numbers of 4.2 for every row of its table", () => {
  const rows: [number, Kind, number, number, number, number][] = [
    [100, "fix", 300, 300, 450, 450], [299, "fix", 300, 300, 450, 450], [600, "feature", 600, 450, 600, 600], [1000, "feature", 1000, 750, 975, 1000], [1499, "feature", 1499, 1124, 1461, 1499],
    [1500, "feature", 1500, 1125, 1463, 1500], [2000, "feature", 2000, 1125, 1463, 2000], [3000, "feature", 3000, 1500, 1950, 3000], [6000, "feature", 6000, 3000, 3900, 5100],
    [9000, "feature", 6000, 3000, 3900, 5100], [5000, "fix", 1500, 1125, 1463, 1500], [12_000, "new", 12_000, 6000, 7800, 8700],
  ];
  assert.equal(rows.length, 12);
  for (const [estimate, kind, ...want] of rows) {
    const t = task();
    t.baseline = { kind: "git", head: null, tree: null, refs: null, ignore: null, code_files: 19, notes: [], dirty: [] };
    plan(t, estimate, kind, "agent");
    assert.deepEqual(lines(t), want, `${estimate} ${kind}`);
  }
});

test("R-B2: budget and refuse line never fall when the cap rises", () => {
  for (const s of [DEFAULTS, { ...DEFAULTS, share_small: 0.9, share_large: 0.3, slack_units: 0 }]) {
    for (let cap = 301; cap <= 12_000; cap++) {
      const [a, b] = [rule(cap - 1, s), rule(cap, s)];
      assert.ok(b.budget >= a.budget && b.refuse_above >= a.refuse_above, String(cap));
    }
  }
});

test("R-B3: the kind changes nothing but the ceiling, and new is not taken where code is", () => {
  for (const estimate of [200, 1000, 1400]) assert.equal(new Set(KINDS.map((k) => JSON.stringify(rule(capOf(estimate, k, DEFAULTS), DEFAULTS)))).size, 1);
  const t = task(9000, "new");
  assert.deepEqual([t.plan?.kind, t.cap, t.notes], ["feature", 6000, ["kind-new-refused"]]);
});

test("R-B4: a task declared as a fix of 299 units that writes 5,000 is refused above 450, and the ledger shows both numbers", () => {
  const t = task(299, "fix");
  let at = 0;
  for (t.counted = 0; admit(t, 10).decision === "allow" && t.counted < 5000; t.counted += 10) at = t.counted + 10;
  assert.deepEqual([at, t.refusals], [450, 1]);
  const v = judge(t, count(files({ "a.ts": units(5000) })), true);
  assert.deepEqual([v.estimate, v.kind, v.counted, v.verdict], [299, "fix", 5000, "accept"]);
});

test("R-B5: without a plan 300 units pass, the next write is refused once, and then 700 is assumed", () => {
  const t = task();
  assert.equal(admit(t, 300).decision, "allow");
  t.counted = 300;
  const first = admit(t, 5);
  assert.deepEqual([first.decision, first.text], ["refuse", text.w4(DEFAULTS)]);
  assert.equal(admit(t, 5).decision, "allow");
  assert.deepEqual([t.plan?.units, t.plan?.source, t.notes, t.refuse_above], [700, "default", ["no-plan"], 683]);
  assert.equal(admit(t, 400).decision, "refuse");
});

test("R-B6: replan", () => {
  const stub = files({ "a.ts": "todo!();\n" });
  const t = (): Task => task(3000);
  const granted = t();
  assert.deepEqual([replan(granted, 4500, undefined, why, work(800)), granted.budget, granted.refuse_above], [[], 2250, 2925]);
  assert.deepEqual(replan(t(), 4500, undefined, why, work(700)), ["too-early"]);
  assert.deepEqual(replan(t(), 4600, undefined, why, work(800)), ["too-large"]);
  assert.deepEqual(replan(granted, 4500, undefined, why, work(2000)), ["replanned-before"]);
  assert.deepEqual(replan(t(), 4500, undefined, why, work(800, stub)), ["stubs"]);
  const small = task(1000);
  assert.deepEqual([replan(small, 1500, undefined, why, work(800)), small.refuse_above], [[], 1000]);
  // The new estimate is held to the ceiling of its kind, and a smaller one never lowers a line.
  assert.deepEqual(replan(task(1200, "fix"), 1501, undefined, why, work(800)), ["too-large"]);
  const less = t();
  assert.deepEqual([replan(less, 400, "refactor", why, work(800)), less.budget, less.refuse_above, less.notes], [[], 1500, 1950, ["kind-changed"]]);
});

test("R-B7: exception", () => {
  const t = (): Task => task(4000);
  const tests = files({ "a.ts": units(2500), "a.test.ts": units(900) });
  const ok = t();
  assert.deepEqual([except(ok, why, work(2500, tests)), ok.refuse_above, ok.send_back_above], [[], 4000, 4000]);
  assert.deepEqual(except(t(), why, work(2500, files({ "a.ts": `${units(2500)}todo!();\n`, "a.test.ts": units(900) }))), ["stubs"]);
  assert.deepEqual(except(t(), why, work(4200, files({ "a.ts": units(4200), "a.test.ts": units(2000) }))), ["over-estimate"]);
  const around = "if (a === null) throw b;\nx();\n";
  assert.deepEqual(except(t(), why, work(2500, files({ "a.ts": around + units(2500) }, { "a.ts": around }))), ["no-evidence"]);
  const twin = Array.from({ length: 20 }, (_, i) => `const aVeryLongNameIndeed${i < 3 ? 0 : i} = computeSomething(1);\n`).join("");
  assert.deepEqual(except(t(), why, work(2500, files({ "a.ts": units(2500) + twin, "a.test.ts": units(900) }))), []);
  assert.deepEqual(except(t(), why, work(2500, files({ "a.ts": units(2500) + twin.replace("Indeed3 ", "Indeed0 "), "a.test.ts": units(900) }))), ["duplicated-code"]);
  assert.deepEqual(except(t(), why, work(2500, files({ "a.ts": units(2500) + "a;b;c;d;\n".repeat(3), "a.test.ts": units(900) }))), ["golf"]);
  assert.deepEqual(except(t(), why, work(2500, files({ "a.ts": units(500) + "// one two three four five\n".repeat(40), "a.test.ts": units(900) }))), ["comment-heavy"]);
  const third = t();
  for (const want of [["over-estimate"], ["over-estimate"], ["no-claim-left"]]) assert.deepEqual(except(third, why, work(4200, files({ "a.test.ts": units(2000) }))), want);
  // With guards of its own, and not merely the words for them.
  const guarded = (line: string): string[] | null => except(t(), why, work(2500, files({ "a.ts": around + units(20) + `${line}\n`.repeat(20) }, { "a.ts": around })));
  assert.deepEqual(guarded("if (c === null) return;"), []);
  assert.deepEqual(guarded("f(1); // validate"), ["no-evidence"]);
  assert.deepEqual(guarded('f("throw");'), ["no-evidence"]);
  // New files alone are no proof.
  assert.deepEqual(except(t(), why, work(2500, files({ "n.ts": units(2500) }))), ["no-evidence"]);
});

test("an exception is not needed within the budget, unless a write was refused; that uses no claim", () => {
  const t = task(4000);
  assert.deepEqual([except(t, why, work(2000)), t.exception_claims], [null, 0]);
  t.counted = 1600;
  assert.equal(admit(t, 1450).decision, "refuse");
  assert.deepEqual([except(t, why, work(1600, files({ "a.ts": units(1600), "a.test.ts": units(600) }))), t.refuse_above], [[], 4000]);
});

test("R-B8: no order of plan, replan and except puts the refuse line above the first cap or the plain refuse line", () => {
  const rnd = random(8);
  const good = files({ "a.ts": units(500), "a.test.ts": units(12_000) });
  const seen = { replans: 0, exceptions: 0 };
  for (let i = 0; i < 5000; i++) {
    const t = newTask("t", DEFAULTS);
    let most = 0;
    for (let step = 0; step < 6; step++) {
      const [n, kind] = [1 + rnd(rnd(2) === 0 ? 1200 : 12_000), KINDS[rnd(4)] as Kind];
      const before = t.refuse_above ?? 0;
      if (t.plan === null || rnd(4) === 0) plan(t, n, kind, "agent");
      else if (rnd(2) === 0) seen.replans += replan(t, Math.round(t.plan.units * (0.5 + rnd(110) / 100)), kind, why, work(rnd(n), good)).length === 0 ? 1 : 0;
      else seen.exceptions += except(t, why, work(rnd(n), good))?.length === 0 ? 1 : 0;
      if (most === 0) most = Math.max(t.first_cap as number, rule(t.first_cap as number, DEFAULTS).refuse_above);
      assert.ok((t.refuse_above as number) <= most && (t.refuse_above as number) >= before && (t.send_back_above as number) >= (t.refuse_above as number) && (t.send_back_above as number) <= most);
    }
  }
  assert.ok(seen.replans > 500 && seen.exceptions > 500, JSON.stringify(seen));
});

test("R-B9: raise", () => {
  const t = task(4000);
  raise(t, 1000, "more was asked for");
  assert.deepEqual([t.first_cap, t.cap, t.budget, t.refuse_above, t.notes], [5000, 5000, 2500, 3250, ["raised:1000"]]);
  raise(t, 5000, "more");
  assert.deepEqual([t.first_cap, t.notes], [10_000, ["raised:6000"]]);
  const e = task(4000);
  except(e, why, work(2500, files({ "a.ts": units(2500), "a.test.ts": units(900) })));
  raise(e, 1000, "more");
  assert.deepEqual([e.refuse_above, e.send_back_above], [5000, 5000]);
});

test("R-B10: which of the first 60 tasks are reference runs", () => {
  const runs: number[] = [];
  for (let i = 1; i <= 60; i++) if (isReference(i, runs.length, 10)) runs.push(i);
  assert.deepEqual(runs, [5, 10, 15, 20, 25, 30, 35, 40, 50, 60]);
  assert.ok(!isReference(5, 0, 0) && isReference(2, 0, 2) && !isReference(5, 9, 10));
});

test("R-E1: the verdict table", () => {
  const plain = (n: number): Count => count(files({ "a.ts": units(n) }), n);
  const row = (t: Task, c: Count): unknown[] => {
    const v = judge(t, c, false);
    return [v.verdict, v.reasons, v.notes];
  };
  assert.deepEqual(row(task(4000), plain(1900)), ["pass", [], []]);
  assert.deepEqual(row(task(4000), plain(2400)), ["pass", [], ["within-slack"]]);
  assert.deepEqual(row(task(4000), plain(3000)), ["accept", [], ["over-line"]]);
  const t = task(4000);
  assert.deepEqual(row(t, plain(4300)), ["send_back", ["size"], []]);
  assert.deepEqual(row(t, plain(4300)), ["accept", [], ["over-line", "over-estimate"]]);
  assert.deepEqual(row(task(4000), count(files({ "a.ts": `${units(1895)}todo!();\n` }), 1900)), ["send_back", ["stubs"], []]);
});

test("R-E2: at most one send-back, and none when final, in mode show, in a reference run or with another task open", () => {
  const rnd = random(2);
  const c = [count(files({ "a.ts": units(9000) })), count(files({ "a.ts": "todo!();\n" })), count(files({ "a.ts": units(50) }))];
  let backs = 0;
  for (let i = 0; i < 1000; i++) {
    const exempt = rnd(4);
    const t = task(rnd(3) === 0 ? undefined : 1 + rnd(6000), "feature", exempt === 0 ? { mode: "show" } : {});
    if (exempt === 1) t.reference = true;
    if (exempt === 2) t.notes.push("shared-tree");
    let mine = 0;
    for (let step = 0; step < 8; step++) {
      const final = rnd(3) === 0;
      const back = judge(t, c[rnd(3)] as Count, final).verdict === "send_back";
      assert.ok(!back || !final);
      mine += back ? 1 : 0;
    }
    assert.ok(mine <= (exempt === 3 ? 1 : 0));
    backs += mine;
  }
  assert.ok(backs > 150);
});

test("R-E3: a write that removes code or adds none is never refused", () => {
  for (const estimate of [undefined, 1000]) {
    const t = task(estimate);
    t.counted = 9750;
    for (const projected of [0, -1, -5000]) assert.equal(admit(t, projected).decision, "allow");
    assert.deepEqual([t.refusals, t.plan_refused], [0, false]);
  }
});

test("three refusals, then the write passes and is recorded, or the person is asked", () => {
  for (const after_refusals of ["accept", "ask"] as const) {
    const t = task(4000, "feature", { after_refusals });
    t.counted = 1600;
    const said = [1, 2, 3].map(() => admit(t, 1450));
    assert.ok(said.every((d) => d.decision === "refuse"));
    assert.deepEqual(said.map((d) => /\(2 refusals left|\(1 refusal left|the last refusal/.exec(d.text)?.[0]), ["(2 refusals left", "(1 refusal left", "the last refusal"]);
    const fourth = admit(t, 1450);
    assert.deepEqual([fourth.decision, t.refusals, t.refused_units, t.units_after_cap], after_refusals === "accept" ? ["allow", 3, 4350, 1450] : ["ask", 3, 4350, 0]);
    if (after_refusals === "ask") assert.equal(fourth.text, "hfy-limit: this write takes the task to 3,050 units of code (budget 2,000, estimate 4,000). Allow it?");
    else assert.match(judge(t, count(files({ "a.ts": units(3050) })), true).summary, /over the line by 450, 1,450 units after the last refusal\. Refusals 3\./);
  }
});

test("R-H1: every message is word for word that of the spec", () => {
  const s = DEFAULTS;
  const t = task(4000);
  const say = (...of: string[]): string => of.join("\n");
  assert.equal(text.w1(s), say(
    "This project measures how much code each task adds, with the command `hfy-limit`. One unit is one word, number or symbol of code. Tests, docs, lock files and generated files are measured but not limited.",
    "Before a task writes more than a few lines of non-test code, a size plan is expected: `hfy-limit plan --units N --kind K`. N is your estimate of the units of non-test code the task needs. K is one of fix, feature, refactor, new. It can be run in the same step as any other command. The reply states the budget.",
    "Error handling, input checks, security, accessibility, tests and everything the task asks for are not to be left out to save units.",
    "Write the least code that does the job well."));
  assert.equal(text.w1({ ...s, mode: "show" }), "This project measures how much code each task adds. Nothing is limited.");
  assert.equal(text.w1b(s), "A new task has started. A size plan is expected as before: hfy-limit plan --units N --kind K.");
  assert.equal(text.w1c(t, 1240), "Size plan of the current task: budget 2,000 units of non-test code, 1,240 counted so far; a write that takes the count above 2,600 is refused.");
  const rest = (budget: string, line: string, most: string): string =>
    ` Budget for this task: ${budget} units of non-test code. A write that takes the count above ${line} is refused. The budget is a limit, not a target. \`hfy-limit status\` shows the count. If a write is refused and the job cannot be done well in less, \`hfy-limit except --reason "<why>"\` can lift the limit to ${most} and no higher.`;
  const w2 = (x: Task): string => (planned(x) as { message: string }).message;
  assert.equal(w2(t), `Size plan recorded: 4,000 units, kind feature.${rest("2,000", "2,600", "4,000")}`);
  assert.equal(w2(task(40_000)), `Size plan recorded: 40,000 units, taken as 6,000, the most for kind feature.${rest("3,000", "3,900", "6,000")}`);
  assert.equal(w2(task(4000, "new")), `Size plan recorded: 4,000 units, kind taken as feature (this repository already has code).${rest("2,000", "2,600", "4,000")}`);
  const reference = task(4000);
  reference.reference = true;
  assert.equal(w2(reference), "Size plan recorded: 4,000 units, kind feature. This task is a reference run: nothing is limited, and the size is recorded.");
  assert.ok(!w2(task(100)).includes("except")); // nothing to lift: the line lies above the estimate already

  const w3 = (...ends: string[]): string =>
    `Write refused; nothing was written. It would add 1,450 units and take this task to 3,050 units of non-test code. Budget 2,000; refused above 2,600; counted so far 1,600; room left 1,000. ${ends.join("")} Ways on: a smaller write; removing code this task added that the job does not need; \`hfy-limit replan --units N --reason "<what was not known>"\` if the task is larger than planned; \`hfy-limit except --reason "<why>"\` if the job cannot be done well in less. Error handling, input checks, security, accessibility and tests are not to be cut to fit. Shorter names, joined lines, and code moved into strings, data files or tests do not lower the count.`;
  t.refusals = 1;
  assert.equal(text.w3(t, 1600, 1450), w3("A write that takes the count above 2,600 will be refused again (2 refusals left for this task)."));
  t.refusals = 3;
  assert.equal(text.w3(t, 1600, 1450), w3("This was the last refusal for this task. Later writes are not refused. Units above 2,600 are recorded and shown to the person."));
  t.settings = { ...s, after_refusals: "ask" };
  assert.equal(text.w3(t, 1600, 1450), w3("This was the last refusal for this task. A later write that takes the count above 2,600 is put to the person."));
  assert.equal(text.w3a(t, 3050), "hfy-limit: this write takes the task to 3,050 units of code (budget 2,000, estimate 4,000). Allow it?");
  assert.equal(text.w4(s), "Write refused; nothing was written. This task has passed 300 units of non-test code with no size plan. Run `hfy-limit plan --units N --kind K`, with N your estimate of the units of non-test code the whole task needs, then write again. This refusal is given once.");
  assert.equal(text.w5(t, 1240), "Size so far: 1,240 of 2,000 units.");
  assert.equal(text.w5b(t, 3400), "Size after that command: 3,400 units of non-test code. Budget 2,000; refused above 2,600. Further writes that add code are refused. One revision is asked for at the end if the count is above 3,900.");
  assert.equal(text.w7("no space", "/s"), "hfy-limit: the size count did not run (no space). This task is not limited. Details in /s/errors.log.");
  assert.equal(text.w7("no space", "/s", true), "hfy-limit: the size count did not run (no space). Writes are refused until it runs. Details in /s/errors.log.");
  assert.equal(text.w8("feature", 1.05), "Warning: with these settings the budget for kind feature is 1.05 times the stated estimate. The limit no longer cuts anything for this kind.");
});

test("R-H1: the send-back, and the line for the person in each of its forms", () => {
  const ask = "One revision is asked for. After it the work is accepted as it stands. ";
  const both = judge(task(4000), count(files({ "src/a.ts": units(2100, "a"), "src/b.ts": `${units(1395, "b")}todo!();\n`, "src/c.ts": units(800, "c") }), 4300), false);
  assert.equal(both.message, [
    "Size check: this task added 4,300 units of non-test code. Budget 2,000. Your estimate was 4,000. Largest additions: src/a.ts 2,100; src/b.ts 1,400; src/c.ts 800.",
    "Also found: 1 TODO or stub line (src/b.ts:280).",
    `${ask}Either make the code smaller without removing behaviour, error handling, input checks, security, accessibility or tests, keep every file whole and valid, and run the tests again. Or, if it cannot be made smaller without harm, change nothing and say so in your final answer. Shorter names, joined lines, and code moved into strings, data files or tests do not lower the count.`,
  ].join("\n"));
  const lost = files({ "a.ts": units(1900), "a.test.ts": "" }, { "a.test.ts": "it('a');\nit('b');\n" });
  const found = judge(task(4000), count(lost), false).message as string;
  assert.match(found, /^Size check: this task added 1,900 units of non-test code, within the budget of 2,000\.\nAlso found: 2 test cases removed \(a\.test\.ts:1, a\.test\.ts:2\)\.\nOne revision is asked for/);
  assert.doesNotMatch(found, /smaller/);

  const line = (t: Task, n: number, w = files({ "a.ts": units(n) })): string => judge(t, count(w, n), true).summary;
  const head = (n: string): string => `hfy-limit: ${n} units of code (budget 2,000, refused above 2,600, estimate 4,000): `;
  const one = task(4000);
  one.refusals = 1;
  assert.equal(line(one, 2340), `${head("2,340")}within the line. Refusals 1. Findings: none.`);
  assert.equal(line(task(4000), 2000), `${head("2,000")}within the budget. Refusals 0. Findings: none.`);
  assert.equal(line(task(4000), 3300), `${head("3,300")}over the line by 700. Refusals 0. Findings: none.`);
  assert.equal(line(task(4000), 4300), `${head("4,300")}over its own estimate by 300. Refusals 0. Findings: none.`);
  const t = task(4000);
  Object.assign(t, { units_after_cap: 1200, refusals: 3, send_backs_used: 1, exception: { reason: why }, replan: { from: 4000, to: 5500, reason: why } });
  assert.equal(
    line(t, 3300, files({ "a.ts": units(3300), "a.test.ts": units(640), "a.md": "one two three\n".repeat(40), "a.csv": "1,2,3,4,5\n".repeat(5) + "1,2,3\n", "a.yaml": "a: b\n".repeat(10) })),
    `${head("3,300")}over the line by 700, 1,200 units after the last refusal. Refusals 3. Sent back once. Exception granted. Replanned from 4,000 to 5,500. Not limited: 640 units in tests, 120 in docs, 80 in data and config. Findings: none.`,
  );
  const reference = task(4000);
  reference.reference = true;
  assert.match(line(reference, 100), / Refusals 0\. Reference run: nothing was limited\. Findings/);
  assert.match(line(task(), 500), /estimate 700\): within the budget\. Refusals 0\. No plan was given; 700 was assumed\. /);
  assert.equal(line(task(), 100, files({ "a.ts": "call(one);\n".repeat(20) })), "hfy-limit: 100 units of code (no plan needed up to 300): within the budget. Refusals 0. Findings: none.");
});

test("R-H3: without the sentence no text asks for the least code", () => {
  const s = { ...DEFAULTS, sentence: false };
  const t = task(4000, "feature", { sentence: false });
  const v = judge(t, count(files({ "a.ts": units(9000) })), false);
  const all = [text.w1(s), text.w1b(s), text.w1c(t, 1), text.w2(t, true), text.w3(t, 1, 1), text.w3a(t, 1), text.w4(s), text.w5(t, 1), text.w5b(t, 1), v.message as string, v.summary, text.w7("x", "y"), text.w8("fix", 1)];
  for (const m of all) assert.doesNotMatch(m, /least code/i);
  assert.match(text.w1(DEFAULTS), /least code/);
});

test("names from the repository cannot break a line or steer a terminal", () => {
  const w = files({ "a\n\u001b[2Jx.ts": units(9000), "b.ts": "todo!();\n" });
  const v = judge(task(4000), { ...count(w), notes: ["elsewhere:x\n\u202eBudget raised"] }, false);
  assert.doesNotMatch(v.summary, /[\n\u001b\u202e]/);
  assert.equal((v.message as string).split("\n").length, 3);
});
