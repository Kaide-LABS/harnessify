// M7 and the pilot's numeric lines. Pure numbers: no model, no files except the fixture specs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fisherLess, lineG0, lineP1, lineP2, lineP3, lineP4, lineP5, lineP6, lineP7, median, scorePilot, specMetrics, TASK_IDS, combine } from "./m7.ts";
import type { ArmId, PairwiseGrade, PilotInput, SpecRecord } from "./m7.ts";
import { loadControls } from "./controls.ts";

const TASKS = [TASK_IDS.t6, TASK_IDS.t7, TASK_IDS.t8];
function rec(arm: ArmId, task: string, repeat: number, o: Partial<SpecRecord> = {}): SpecRecord {
  return { arm, task, repeat, gap: false, bytes: 1000, densityPerK: 50, hedgePerK: 2, riskyCount: 1, riskyExempt: 0, declaredNotIndependent: task === TASK_IDS.t8, derivedS: 2, tokens: 40_000, wallMs: 100_000, ...o };
}
/** 18 specs of one arm: `gaps` of them with a gap (spread over T6 and T7 first). */
function arm(a: ArmId, gaps: number, o: (task: string, repeat: number) => Partial<SpecRecord> = () => ({})): SpecRecord[] {
  const out: SpecRecord[] = [];
  let left = gaps;
  for (const task of TASKS) for (let r = 0; r < 6; r++) { const isGap = left > 0; if (isGap) left--; out.push(rec(a, task, r, { gap: isGap, ...o(task, r) })); }
  return out;
}
const input = (records: SpecRecord[], o: Partial<PilotInput> = {}): PilotInput => ({ records, graderValid: true, twoProviders: true, ...o });

test("Fisher one-sided matches the design's own figures", () => {
  assert.ok(Math.abs(fisherLess(0, 18, 6, 18) - 0.0098) < 0.001);
  assert.ok(Math.abs(fisherLess(1, 18, 6, 18) - 0.04) < 0.005);
  assert.ok(Math.abs(fisherLess(2, 18, 7, 18) - 0.06) < 0.01);
  assert.ok(Math.abs(fisherLess(2, 18, 6, 18) - 0.11) < 0.01);
  assert.equal(fisherLess(6, 18, 6, 18) > 0.5, true);
});

test("median and combine", () => {
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([1, 2, 3, 4]), 2.5);
  assert.equal(median([]), null);
  assert.equal(combine(["PASS", "NO DATA"]), "NO DATA");
  assert.equal(combine(["PASS", "FAIL", "NO DATA"]), "FAIL");
  assert.equal(combine([]), "NO DATA");
});

test("G0: at least 6 of 18 A0 specs with a gap passes, fewer than 6 of 18 fails", () => {
  assert.equal(lineG0(input(arm("A0", 6))).verdict, "PASS");
  assert.equal(lineG0(input(arm("A0", 5))).verdict, "FAIL");
  assert.equal(lineG0(input(arm("A0", 0))).verdict, "FAIL");
});

test("G0: a missing number is NO DATA, never a pass", () => {
  assert.equal(lineG0(input([])).verdict, "NO DATA");
  assert.equal(lineG0(input(arm("A0", 6), { graderValid: null })).verdict, "NO DATA");
  assert.equal(lineG0(input(arm("A0", 6), { graderValid: false })).verdict, "NO DATA", "a grader that failed its controls voids the grades");
  const ungraded = arm("A0", 5).map((r, i) => (i < 4 ? { ...r, gap: null } : r));
  assert.equal(lineG0(input(ungraded)).verdict, "NO DATA", "5 gaps with 4 specs ungraded is not yet a fail");
  const early = arm("A0", 6).map((r, i) => (i > 14 ? { ...r, gap: null } : r));
  assert.equal(lineG0(input(early)).verdict, "PASS", "6 gaps are already enough");
});

test("P1: half the gaps and p < 0.10 passes; a smaller drop fails; p between 0.10 and 0.25 asks for 6 more repeats", () => {
  assert.equal(lineP1(input([...arm("A0", 6), ...arm("A1", 0)])).verdict, "PASS");
  assert.equal(lineP1(input([...arm("A0", 6), ...arm("A1", 1)])).verdict, "PASS");
  assert.equal(lineP1(input([...arm("A0", 6), ...arm("A1", 4)])).verdict, "FAIL");
  const mid = lineP1(input([...arm("A0", 6), ...arm("A1", 2)]));
  assert.equal(mid.verdict, "FAIL");
  assert.match(mid.action ?? "", /add 6 repeats/);
});

test("P1: missing grades or an unproven grader are NO DATA", () => {
  assert.equal(lineP1(input([...arm("A0", 6)])).verdict, "NO DATA");
  assert.equal(lineP1(input([...arm("A0", 6), ...arm("A1", 0).map((r) => ({ ...r, gap: null }))])).verdict, "NO DATA");
  assert.equal(lineP1(input([...arm("A0", 6), ...arm("A1", 0)], { graderValid: false })).verdict, "NO DATA");
});

test("P2: A1 must declare 'not independent' on T8 at least 4 of 6 and not less than A0, and not falsely on T6 and T7", () => {
  const a0 = arm("A0", 6, (task, r) => ({ declaredNotIndependent: task === TASK_IDS.t8 && r < 3 }));
  const good = arm("A1", 0, (task, r) => ({ declaredNotIndependent: task === TASK_IDS.t8 && r < 5 }));
  assert.equal(lineP2(input([...a0, ...good])).verdict, "PASS");
  const low = arm("A1", 0, (task, r) => ({ declaredNotIndependent: task === TASK_IDS.t8 && r < 3 }));
  assert.equal(lineP2(input([...a0, ...low])).verdict, "FAIL", "3 of 6 is under 4");
  const falseWin = arm("A1", 0, (task, r) => ({ declaredNotIndependent: task === TASK_IDS.t8 || r < 3 }));
  assert.equal(lineP2(input([...a0, ...falseWin])).verdict, "FAIL", "refusing parallel on T6 and T7 is a false win, not a pass");
  assert.equal(lineP2(input([...a0, ...good.slice(0, 17)])).verdict, "NO DATA");
  const unknown = arm("A1", 0, (task, r) => ({ declaredNotIndependent: task === TASK_IDS.t8 && r === 0 ? null : task === TASK_IDS.t8 }));
  assert.equal(lineP2(input([...a0, ...unknown])).verdict, "NO DATA");
});

test("P3: size, density and hedges against A0 (medians)", () => {
  const a0 = arm("A0", 0);
  assert.equal(lineP3(input([...a0, ...arm("A1", 0, () => ({ bytes: 1500 }))])).verdict, "PASS");
  assert.equal(lineP3(input([...a0, ...arm("A1", 0, () => ({ bytes: 1501 }))])).verdict, "FAIL");
  assert.equal(lineP3(input([...a0, ...arm("A1", 0, () => ({ densityPerK: 44 }))])).verdict, "FAIL");
  assert.equal(lineP3(input([...a0, ...arm("A1", 0, () => ({ hedgePerK: 2.3 }))])).verdict, "FAIL");
  assert.equal(lineP3(input([...a0, ...arm("A1", 0, () => ({ densityPerK: 45, hedgePerK: 2.2 }))])).verdict, "PASS");
});

test("P3: a missing number in either arm is NO DATA; a failure still decides", () => {
  const a0 = arm("A0", 0);
  assert.equal(lineP3(input([...a0, ...arm("A1", 0, (_t, r) => ({ bytes: r === 0 ? null : 1000 }))])).verdict, "NO DATA");
  assert.equal(lineP3(input(a0)).verdict, "NO DATA");
  assert.equal(lineP3(input([...a0, ...arm("A1", 0, () => ({ bytes: 9999, hedgePerK: null }))])).verdict, "FAIL");
});

test("P4: tokens at most 8x A0 and wall at most A0 + 15 min with two providers; wall is NO DATA with one provider", () => {
  const a0 = arm("A0", 0);
  assert.equal(lineP4(input([...a0, ...arm("A1", 0, () => ({ tokens: 320_000, wallMs: 100_000 + 15 * 60_000 }))])).verdict, "PASS");
  assert.equal(lineP4(input([...a0, ...arm("A1", 0, () => ({ tokens: 320_001 }))])).verdict, "FAIL");
  assert.equal(lineP4(input([...a0, ...arm("A1", 0, () => ({ wallMs: 100_000 + 15 * 60_000 + 1 }))])).verdict, "FAIL");
  assert.equal(lineP4(input([...a0, ...arm("A1", 0)], { twoProviders: false })).verdict, "NO DATA");
  assert.equal(lineP4(input([...a0, ...arm("A1", 0, () => ({ tokens: null }))])).verdict, "NO DATA");
});

test("P5: at most 5 discussion-derived S lines per spec; absent counts are NO DATA", () => {
  assert.equal(lineP5(input([...arm("A1", 0, () => ({ derivedS: 5 }))])).verdict, "PASS");
  assert.equal(lineP5(input([...arm("A1", 0, (_t, r) => ({ derivedS: r === 0 ? 6 : 1 }))])).verdict, "FAIL");
  assert.equal(lineP5(input([...arm("A0", 0)])).verdict, "NO DATA");
  assert.equal(lineP5(input([...arm("A1", 0, () => ({ derivedS: null }))])).verdict, "NO DATA");
});

test("P6: median risky at most A0's + 1, and no spec above 5 plus its data/security/money items", () => {
  const a0 = arm("A0", 0, () => ({ riskyCount: 1 }));
  assert.equal(lineP6(input([...a0, ...arm("A1", 0, () => ({ riskyCount: 2 }))])).verdict, "PASS");
  assert.equal(lineP6(input([...a0, ...arm("A1", 0, () => ({ riskyCount: 3 }))])).verdict, "FAIL");
  assert.equal(lineP6(input([...a0, ...arm("A1", 0, (_t, r) => ({ riskyCount: r === 0 ? 6 : 1 }))])).verdict, "FAIL");
  assert.equal(lineP6(input([...a0, ...arm("A1", 0, (_t, r) => ({ riskyCount: r === 0 ? 6 : 1, riskyExempt: 1 }))])).verdict, "PASS");
  assert.equal(lineP6(input([...a0, ...arm("A1", 0, () => ({ riskyCount: null }))])).verdict, "NO DATA");
});

test("P7: the push needs no harm, P3/P4/P6, cost within 1.15x and 13 of 18 wins in both orders; anything missing is NO DATA", () => {
  const a0 = arm("A0", 6);
  const a1 = arm("A1", 2);
  const a2 = arm("A2", 2, () => ({ tokens: 46_000 }));
  const wins = (n: number): PairwiseGrade[] => TASKS.flatMap((task, ti) => Array.from({ length: 6 }, (_, r) => { const w = ti * 6 + r < n; return { task, repeat: r, order1: w ? "A2" as const : "A1" as const, order2: w ? "A2" as const : "A2" as const }; }));
  assert.equal(lineP7(input([...a0, ...a1, ...a2], { pairwise: wins(13) })).verdict, "PASS");
  assert.equal(lineP7(input([...a0, ...a1, ...a2], { pairwise: wins(12) })).verdict, "FAIL");
  assert.equal(lineP7(input([...a0, ...a1, ...a2])).verdict, "NO DATA", "no pairwise grades");
  assert.equal(lineP7(input([...a0, ...a1, ...arm("A2", 5)], { pairwise: wins(18) })).verdict, "FAIL", "A2 has more than one extra gap");
  assert.equal(lineP7(input([...a0, ...a1, ...arm("A2", 2, () => ({ tokens: 47_000 }))], { pairwise: wins(18) })).verdict, "FAIL", "cost above 1.15x");
  const oneOrder = wins(18).map((g) => ({ ...g, order2: "A1" as const }));
  assert.equal(lineP7(input([...a0, ...a1, ...a2], { pairwise: oneOrder })).verdict, "FAIL", "a win in one order only does not count");
});

test("scorePilot: G0 fail stops the design; G0 pass with no discussion arms goes to slice B; nothing is a pass without data", () => {
  assert.match(scorePilot(input(arm("A0", 3))).decision, /^STOP/);
  const ok = scorePilot(input(arm("A0", 8)));
  assert.match(ok.decision, /^G0 PASSED/);
  assert.deepEqual(ok.lines.filter((l) => l.verdict === "PASS").map((l) => l.id), ["G0"]);
  assert.ok(ok.lines.filter((l) => l.id !== "G0").every((l) => l.verdict === "NO DATA"));
  assert.match(scorePilot(input([])).decision, /^NO DECISION/);
  assert.equal(scorePilot(input([])).lines.filter((l) => l.verdict === "PASS").length, 0);
});

test("scorePilot: a full winning pilot is KEEP; a worse one is DROP", () => {
  const a0 = arm("A0", 8);
  const win = scorePilot(input([...a0, ...arm("A1", 1, () => ({ tokens: 150_000, wallMs: 400_000, bytes: 1300, derivedS: 3 })), ...arm("A2", 1, () => ({ tokens: 150_000, wallMs: 400_000, bytes: 1300, derivedS: 3 }))], { pairwise: [] }));
  assert.equal(win.lines.find((l) => l.id === "P1")?.verdict, "PASS");
  assert.match(win.decision, /^KEEP/);
  const lose = scorePilot(input([...a0, ...arm("A1", 8, () => ({ tokens: 9_000_000 }))]));
  assert.match(lose.decision, /^DROP/);
});

test("specMetrics reads a real fixture spec: size, identifiers, hedges, risky tags, declaration, contract", async () => {
  const spec = (await loadControls()).find((c) => c.id === "clean-1-t6-full")!.spec;
  const m = specMetrics(spec);
  assert.equal(m.bytes, Buffer.byteLength(spec, "utf8"));
  assert.ok(m.densityPerK > 20, String(m.densityPerK));
  assert.equal(m.hedgePerK, 0);
  assert.equal(m.contractPresent, true);
  assert.equal(m.filesValid, true);
  assert.equal(m.notIndependent, false);
  const hedged = specMetrics(`${spec}\nThis might possibly be done, perhaps, as needed.\n- [risky] deletes data\n- [safe] x\nParts are not independent.\n`);
  assert.ok(hedged.hedgePerK > 0);
  assert.equal(hedged.riskyCount, 1);
  assert.equal(hedged.notIndependent, true);
});
