// The budget as arithmetic: R-B1 to R-B9, R-E1 to R-E3, R-H1 and R-H3 of docs/writing-limit/SPEC.md section 10. The same through the command: limit.test.ts.
import { test } from "node:test";
import assert from "node:assert/strict";
import { admit, capOf, except, judge, plan, planned, raise, replan, rule } from "./budget.ts";
import type { Count, Work } from "./budget.ts";
import { weigh } from "./measure.ts";
import { DEFAULTS as SHIPPED, KINDS, newTask } from "./state.ts";
import type { Kind, Settings, Task } from "./state.ts";
import * as text from "./text.ts";
import { AT_BUDGET, random } from "./testkit.ts";

/** As shipped, but refused right above the line. What happens just above it: rate.test.ts. */
const USUAL: Settings = { ...SHIPPED, margin: 0, cut_up_to: 0 };
const DEFAULTS: Settings = { ...SHIPPED, ...AT_BUDGET };

const files = (all: Record<string, string>, old: Record<string, string> = {}): ReturnType<typeof weigh> =>
  weigh({ changes: Object.entries(all).map(([path, t]) => ({ path, old: path in old ? { text: old[path] as string, bytes: 1 } : null, now: { text: t, bytes: 1 } })), notes: [] });
/** Lines of 5 units each, all different. */
const units = (n: number, tag = "v"): string => Array.from({ length: n / 5 }, (_, i) => `let ${tag}${i} = ${i};\n`).join("");
const count = (w: ReturnType<typeof weigh>, counted = w.measure.counted): Count => ({ measure: { ...w.measure, counted }, evidence: w.evidence, notes: [], at: new Date().toISOString(), fetched: 0 });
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

test("refused only above the estimate: the same budget is told, and only the lines move", () => {
  for (const estimate of [299, 600, 1000, 2000, 4000, 6000, 9000]) {
    const [present, now] = [task(estimate), task(estimate, "feature", { refuse_at: "estimate" })];
    const line = Math.max(present.refuse_above as number, estimate);
    assert.deepEqual(lines(now), [present.cap, present.budget, line, Math.max(line, present.send_back_above as number)]);
  }
  assert.equal(USUAL.refuse_at, "estimate");
});

test("up to plan_above nothing is asked, refused or sent back; without a plan no less than that is assumed", () => {
  const t = newTask("t", USUAL);
  assert.equal(admit(t, 1500).decision, "allow");
  assert.deepEqual([judge(t, count(files({ "a.ts": units(1500) })), false).verdict, t.plan], ["pass", null]);
  assert.equal(admit(t, 1505).text, text.w4(USUAL));
  assert.equal(admit(t, 1510).text.slice(0, 14), "Write refused;");
  assert.deepEqual([t.plan?.units, t.refuse_above], [1500, 1500]);
});

test("a plan is never worse than none: the line does not lie below what needs no plan, however small the estimate", () => {
  for (const refuse_at of ["estimate", "budget"] as const)
    for (const estimate of [1, 300, 500, 1499, 1500]) {
      const t = newTask("t", { ...USUAL, refuse_at });
      plan(t, estimate, "fix", "agent");
      assert.deepEqual([t.refuse_above, admit(t, 1500).decision, admit(t, 1501).decision], [1500, "allow", "refuse"], `${refuse_at} ${estimate}`);
    }
});

test("refused only above the estimate: no ceiling of a kind refuses, sends back or complains earlier, and a raise adds to it", () => {
  for (const [estimate, kind] of [[9000, "feature"], [5000, "fix"], [30_000, "refactor"]] as const) {
    const t = newTask("t", USUAL);
    plan(t, estimate, kind, "agent");
    assert.deepEqual([t.budget, t.refuse_above], [rule(USUAL.ceilings[kind], USUAL).budget, estimate]);
    assert.equal(admit(t, estimate).decision, "allow");
    const v = judge(t, count(files({ "a.ts": units(estimate) })), false);
    assert.deepEqual([v.verdict, /: within the line\./.test(v.summary), text.w2(t, true).includes(`The line is ${estimate.toLocaleString("en-US")} units`)], ["pass", true, true]);
    raise(t, 1000, "x");
    assert.deepEqual([t.refuse_above, admit(t, estimate + 1001).decision], [estimate + 1000, "refuse"]);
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

test("R-E2: at most one send-back, and none when final, in mode show or with another task open", () => {
  const rnd = random(2);
  const c = [count(files({ "a.ts": units(9000) })), count(files({ "a.ts": "todo!();\n" })), count(files({ "a.ts": units(50) }))];
  let backs = 0;
  for (let i = 0; i < 1000; i++) {
    const exempt = rnd(3);
    const t = task(rnd(3) === 0 ? undefined : 1 + rnd(6000), "feature", exempt === 0 ? { mode: "show" } : {});
    if (exempt === 1) t.notes.push("shared-tree");
    let mine = 0;
    for (let step = 0; step < 8; step++) {
      const final = rnd(3) === 0;
      const back = judge(t, c[rnd(3)] as Count, final).verdict === "send_back";
      assert.ok(!back || !final);
      mine += back ? 1 : 0;
    }
    assert.ok(mine <= (exempt === 2 ? 1 : 0));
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
    assert.deepEqual(said.map((d) => /2 more refusals|1 more refusal|the last refusal/.exec(d.text)?.[0]), ["2 more refusals", "1 more refusal", "the last refusal"]);
    const fourth = admit(t, 1450);
    assert.deepEqual([fourth.decision, t.refusals, t.refused_units, t.units_after_cap], after_refusals === "accept" ? ["allow", 3, 4350, 1450] : ["ask", 3, 4350, 0]);
    if (after_refusals === "ask") assert.equal(fourth.text, "hfy-limit: this write takes the task to 3,050 units of code (budget 2,000, estimate 4,000). Allow it?");
    else assert.match(judge(t, count(files({ "a.ts": units(3050) })), true).summary, /over the line by 450, 1,450 units after the last refusal\. Refusals 3\./);
  }
});

test("R-H1: every message is word for word that of the spec", () => {
  const s = DEFAULTS;
  const t = task(4000);
  const keep = "Error handling, input checks, security, accessibility and tests are never to be cut for size.";
  const w1 = (lines: number): string =>
    `The person you work for measures the code each request adds, with hfy-limit. If a request needs more than about ${lines} lines of non-test code, run \`hfy-limit plan --lines N --kind K\` before writing, beside other tool calls. N is your estimate of those lines; K is fix, feature, refactor or new. The reply states the budget. ${keep} Write the least code that does the job well.`;
  assert.deepEqual([text.w1(s), text.w1(USUAL)], [w1(30), w1(150)]);
  assert.ok(text.w1(USUAL).length <= 520); // about 130 tokens
  assert.equal(text.w1({ ...s, mode: "show" }), "This project measures how much code each task adds. Nothing is limited.");
  assert.equal(text.w1c(t), "Size plan of the current task: budget 2,000 units of non-test code. The line is 2,600 units, about 260 lines: do not write past it.");
  const w2 = (x: Task): string => (planned(x) as { message: string }).message;
  const line = (units: string): string => ` It is a limit, not a target. The line is ${units} units, about ${Number(units.replace(",", "")) / 10} lines: do not write past it. If the job would need more, decide what to leave out before you write a large file.`;
  const rest = (units: string, most: string): string => `${line(units)} If the job cannot be done well in less, \`hfy-limit except --reason "<why>"\` can lift that to ${most}.`;
  assert.equal(w2(t), `Budget: 2,000 units of non-test code, about 200 lines (estimate 4,000).${rest("2,600", "4,000")}`);
  assert.equal(w2(task(40_000)), `Budget: 3,000 units of non-test code, about 300 lines (estimate 40,000, taken as 6,000 for the budget, the most for kind feature).${rest("3,900", "6,000")}`);
  assert.equal(w2(task(4000, "new")), `Budget: 2,000 units of non-test code, about 200 lines (estimate 4,000, kind taken as feature (this repository already has code)).${rest("2,600", "4,000")}`);
  // Refused only above the estimate: nothing could be lifted, so nothing is offered.
  assert.equal(w2(task(4000, "feature", { refuse_at: "estimate" })), `Budget: 2,000 units of non-test code, about 200 lines (estimate 4,000).${line("4,000")}`);

  const w3 = (limits: string, ways: string, end: string, over = "about 45 lines (450 units)", room = "1,000 units (lines: 100)"): string =>
    `Write refused; nothing was written. It would add 1,450 units to ${limits.replace(". ", `, ${over} over. `)}. Make it add at most about ${room}: leave parts out, or first remove code of this task that the job does not need. If you are moving or splitting code, cut it from the original first, then write the new file. Then change what stands with small Edits, and do not write a file again to shorten it.${ways} ${keep} Shorter names, joined lines, and code moved into strings, data files or tests do not lower the count. ${end}`;
  const ways = ' If the task is larger than planned: `hfy-limit replan --lines N --reason "<what was not known>"`; if it cannot be done well in less: `hfy-limit except --reason "<why>"`.';
  t.refusals = 1;
  assert.equal(text.w3(t, 1600, 1450), w3("1,600. Budget 2,000; refused above 2,600", ways, "2 more refusals can follow in this task."));
  t.refusals = 3;
  assert.equal(text.w3(t, 1600, 1450), w3("1,600. Budget 2,000; refused above 2,600", ways, "This was the last refusal; later writes go through, and the person is shown the excess."));
  t.settings = { ...s, after_refusals: "ask" };
  assert.equal(text.w3(t, 1600, 1450), w3("1,600. Budget 2,000; refused above 2,600", ways, "This was the last refusal; the next such write is put to the person."));
  const b = task(4000, "feature", { refuse_at: "estimate" });
  b.refusals = 2;
  assert.equal(text.w3(b, 3600, 1450), w3("3,600. Budget 2,000; refused above 4,000", "", "1 more refusal can follow in this task.", "about 105 lines (1,050 units)", "400 units (lines: 40)"));
  assert.match(text.w3(b, 4100, 100), /over\. .* There is no room left: first remove code/);
  assert.equal(text.w3a(t, 3050), "hfy-limit: this write takes the task to 3,050 units of code (budget 2,000, estimate 4,000). Allow it?");
  assert.equal(text.w4(USUAL), "Write refused, this once; nothing was written. It takes this task above 1,500 units, about 150 lines, of non-test code, and there is no size plan. Run `hfy-limit plan --lines N --kind K`, N being your estimate of its lines for the whole task, then write again.");
  assert.equal(text.w7("no space", "/s"), "hfy-limit: the size count did not run (no space). Nothing is held up, and nothing is limited any more in this session. Details in /s/errors.log.");
});

test("R-H1: the send-back, and the line for the person in each of its forms", () => {
  const ask = "This is asked once; then the work is accepted as it stands. ";
  const both = judge(task(4000), count(files({ "src/a.ts": units(2100, "a"), "src/b.ts": `${units(1395, "b")}todo!();\n`, "src/c.ts": units(800, "c") }), 4300), false);
  assert.equal(both.message, [
    "Size check: this task added 4,300 units of non-test code. Budget 2,000; your estimate 4,000. Largest: src/a.ts 2,100; src/b.ts 1,400; src/c.ts 800.",
    "Also found: 1 TODO or stub line (src/b.ts:280).",
    `${ask}Make the code smaller without removing behaviour, error handling, input checks, security, accessibility or tests, and run the tests again. If that would do harm, change nothing and say so. Code taken over from others, by a merge, a pull or a picked commit, is not to be cut. Shorter names, joined lines, and code moved into strings, data files or tests do not lower the count.`,
  ].join("\n"));
  const lost = files({ "a.ts": units(1900), "a.test.ts": "" }, { "a.test.ts": "it('a');\nit('b');\n" });
  const found = judge(task(4000), count(lost), false).message as string;
  // Where nobody gave an estimate, none is named.
  assert.match(judge(newTask("t", USUAL), count(files({ "a.ts": units(4000) }), 4000), false).message as string, /^Size check: this task added 4,000 units of non-test code\. Budget 1,125; there was no plan\. Largest: a\.ts 4,000\.\n/);
  assert.match(found, /^Size check: this task added 1,900 units of non-test code, within the budget of 2,000\.\nAlso found: 2 test cases removed \(a\.test\.ts:1, a\.test\.ts:2\)\.\nThis is asked once/);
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
  assert.match(line(task(), 500), /assumed 700\): within the budget\. Refusals 0\. No plan was given; 700 was assumed\. /);
  assert.equal(line(task(), 100, files({ "a.ts": "call(one);\n".repeat(20) })), "hfy-limit: 100 units of code (no plan needed up to 300). Refusals 0. Findings: none.");
});

test("the line for the person is true where nothing was limited, where there was no plan, and where one was asked for", () => {
  const line = (n: number, change: (t: Task) => void): string => {
    const t = newTask("t", USUAL);
    change(t);
    return judge(t, count(files({ "a.ts": units(n) }), n), true).summary;
  };
  const shared = (t: Task): void => void t.notes.push("shared-tree");
  assert.equal(line(7000, shared), "hfy-limit: 7,000 units of code. Nothing was limited. Another task was open in the same folder. Findings: none.");
  assert.equal(line(7000, (t) => (plan(t, 2000, "feature", "agent"), shared(t))), "hfy-limit: 7,000 units of code. Nothing was limited. Another task was open in the same folder. Findings: none.");
  assert.match(line(7000, (t) => (plan(t, 2000, "feature", "agent"), admit(t, 9000), shared(t))), /code\. Refusals 1; then nothing was limited any more\./);
  // A request for a plan is a refusal too.
  assert.equal(line(7000, (t) => (admit(t, 9000), shared(t))), "hfy-limit: 7,000 units of code. Refusals 0; then nothing was limited any more. Asked once for a plan. Another task was open in the same folder. Findings: none.");
  // Between the old line of 683 and what needs no plan.
  for (const n of [700, 1000, 1500]) assert.equal(line(n, () => undefined), `hfy-limit: ${n.toLocaleString("en-US")} units of code (no plan needed up to 1,500). Refusals 0. Findings: none.`);
  assert.equal(line(1505, (t) => (admit(t, 1505), admit(t, 1510))), "hfy-limit: 1,505 units of code (budget 1,125, refused above 1,500, assumed 1,500): over the line by 5. Refusals 1. Asked once for a plan. No plan was given; 1,500 was assumed. Findings: none.");
});

test("R-H3: without the sentence no text asks for the least code", () => {
  const s = { ...DEFAULTS, sentence: false };
  const t = task(4000, "feature", { sentence: false });
  const v = judge(t, count(files({ "a.ts": units(9000) })), false);
  const all = [text.w1(s), text.w1c(t), text.w2(t, true), text.w3(t, 1, 1), text.w3a(t, 1), text.w4(s), v.message as string, v.summary, text.w7("x", "y")];
  for (const m of all) assert.doesNotMatch(m, /least code/i);
  assert.match(text.w1(DEFAULTS), /least code/);
});

test("names from the repository cannot break a line or steer a terminal", () => {
  const w = files({ "a\n\u001b[2Jx.ts": units(9000), "b.ts": "todo!();\n" });
  const v = judge(task(4000), { ...count(w), notes: ["elsewhere:x\n\u202eBudget raised"] }, false);
  assert.doesNotMatch(v.summary, /[\n\u001b\u202e]/);
  assert.equal((v.message as string).split("\n").length, 3);
});
