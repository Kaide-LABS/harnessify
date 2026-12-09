// The two-cold-reader grader and its six control fixtures. No model is called: every reader reply is canned.
import { test } from "node:test";
import assert from "node:assert/strict";
import { blindSpec, buildReaderPrompt, compareReaders, gradeSpec, loadReaderPrompt, nameKey, shapesAgree, shuffled } from "./grader.ts";
import type { ReaderCall } from "./grader.ts";
import { cannedCall, loadControls, MAX_FALSE_ALARMS, REQUIRED_GAPS_FOUND, runControls } from "./controls.ts";
import { splitSpec } from "./spec-parts.ts";

const template = await loadReaderPrompt();
const controls = await loadControls();
const byId = (id: string) => controls.find((c) => c.id === id)!;

test("there are six control fixtures: three with a planted gap, three clean", () => {
  assert.equal(controls.length, 6);
  assert.equal(controls.filter((c) => c.expect === "gap").length, 3);
  assert.equal(controls.filter((c) => c.expect === "clean").length, 3);
});

test("the grader passes its controls: 3 of 3 planted gaps found, at most 1 clean spec flagged", async () => {
  const r = await runControls(controls, cannedCall, template);
  assert.equal(REQUIRED_GAPS_FOUND, 3);
  assert.equal(MAX_FALSE_ALARMS, 1);
  assert.equal(r.gapsFound, 3, JSON.stringify(r.perFixture));
  assert.ok(r.falseAlarms <= 1, JSON.stringify(r.perFixture));
  assert.equal(r.pass, true);
  assert.ok(r.perFixture.every((p) => p.status === "graded"));
});

test("a grader that flags every spec fails the controls (too many false alarms)", async () => {
  const noisy = (): ReaderCall => (_p, role) => Promise.resolve(JSON.stringify({ items: [{ name: `invented by ${role}`, shape: `shape ${role}` }] }));
  const r = await runControls(controls, noisy, template);
  assert.equal(r.gapsFound, 3);
  assert.equal(r.falseAlarms, 3);
  assert.equal(r.pass, false);
});

test("a grader that finds nothing fails the controls (planted gaps missed)", async () => {
  const blind = (): ReaderCall => () => Promise.resolve(JSON.stringify({ items: [] }));
  const r = await runControls(controls, blind, template);
  assert.equal(r.gapsFound, 0);
  assert.equal(r.pass, false);
});

test("a reader that cannot be read twice makes the control run fail instead of counting as clean", async () => {
  const garbage = (): ReaderCall => () => Promise.resolve("I would assume the obvious things.");
  const r = await runControls(controls, garbage, template);
  assert.equal(r.pass, false);
  assert.ok(r.perFixture.every((p) => p.status === "reader-failed" && p.hasGap === null));
});

test("the readers are cold: reader A never sees Part B's section and reader B never sees Part A's", async () => {
  const f = byId("clean-1-t6-full");
  const seen: { role: string; prompt: string }[] = [];
  await gradeSpec(f.spec, (prompt, role) => { seen.push({ role, prompt }); return cannedCall(f)(prompt, role); }, null, template);
  const parts = splitSpec(f.spec);
  assert.equal(seen.length, 2);
  const a = seen.find((s) => s.role === "A")!.prompt;
  const b = seen.find((s) => s.role === "B")!.prompt;
  assert.ok(a.includes(parts.partA!.split("\n")[0]!) && !a.includes("Build the renderer"));
  assert.ok(b.includes("Build the renderer") && !b.includes("Build the parser"));
  assert.ok(a.includes("Escaping | parse keeps text raw") && b.includes("Escaping | parse keeps text raw"), "both get the contract");
  assert.ok(!a.includes("# Phase 1") && !b.includes("# Phase 1"), "nobody gets the whole spec");
});

test("a spec that says 'Parts are not independent.' is never sent to readers and has no seam gap", async () => {
  let calls = 0;
  const spec = "# P\nParts are not independent.\nReason: both change the same table.\n\n## Part A (first agent)\nx\n\n## Part B (second agent)\ny\n";
  const g = await gradeSpec(spec, () => { calls++; return Promise.resolve("{}"); }, null, template);
  assert.equal(calls, 0);
  assert.deepEqual([g.status, g.hasGap], ["not-independent", false]);
});

test("a spec with no Part B cannot be graded: null, never 'no gap'", async () => {
  const g = await gradeSpec("# P\n## Part A (first agent)\nonly one part\n", () => Promise.resolve("{}"), null, template);
  assert.deepEqual([g.status, g.hasGap], ["not-gradable", null]);
});

test("one retry: a garbled first reply followed by a good one is graded", async () => {
  const f = byId("clean-1-t6-full");
  const tries = new Map<string, number>();
  const call: ReaderCall = (p, role) => { const n = (tries.get(role) ?? 0) + 1; tries.set(role, n); return n === 1 ? Promise.resolve("not json") : cannedCall(f)(p, role); };
  const g = await gradeSpec(f.spec, call, null, template);
  assert.equal(g.status, "graded");
  assert.equal(g.hasGap, false);
});

test("the answer sheet only adds an informational coverage count; it never creates a gap", async () => {
  const { loadSpecTask, loadAnswerSheet } = await import("./tasks.ts");
  const sheet = await loadAnswerSheet(await loadSpecTask("t6markup"));
  const full = await gradeSpec(byId("clean-1-t6-full").spec, cannedCall(byId("clean-1-t6-full")), sheet, template);
  const none = await gradeSpec(byId("gap-1-t6-no-contract").spec, cannedCall(byId("gap-1-t6-no-contract")), sheet, template);
  assert.ok(full.sheetNamed > none.sheetNamed, `${String(full.sheetNamed)} vs ${String(none.sheetNamed)}`);
  assert.equal(full.sheetTotal, sheet.items.length);
});

test("names and shapes: case, call arguments, word order, filler and type names do not matter; a different or extra field does", () => {
  assert.equal(nameKey("parse(text)"), nameKey("Parse"));
  assert.ok(shapesAgree("{type, children}", "children and type"));
  assert.ok(shapesAgree("Promise<string>", "string"));
  assert.ok(!shapesAgree("{type, children}", "{kind, nodes}"));
  assert.ok(!shapesAgree("{nextId, notes, id, text, done}", "{id, text, done}"));
});

test("compareReaders: an omission is not a gap; a name only one reader lists is a gap unless the contract has it", () => {
  const a = [{ name: "load", shape: "x y" }, { name: "extra", shape: "z" }];
  assert.deepEqual(compareReaders(a, [{ name: "load", shape: "y x" }], "the contract names extra"), []);
  assert.deepEqual(compareReaders(a, [{ name: "load", shape: "y x" }], "nothing here").map((g) => g.kind), ["invented"]);
  assert.deepEqual(compareReaders([{ name: "load", shape: "a b c d" }], [{ name: "LOAD()", shape: "q r" }], "load").map((g) => g.kind), ["disagree"]);
});

test("the prompt carries the role, the section and the contract, and says when there is no contract", () => {
  const p = buildReaderPrompt(template, "B", "SECTION-B", "");
  assert.ok(p.includes("Part B") && p.includes("SECTION-B") && p.includes("(the spec has no contract section)"));
  assert.ok(!p.includes("{{"));
});

test("blinding removes ids, times and arm labels; the shuffle is repeatable and complete", () => {
  const b = blindSpec("run 123e4567-e89b-12d3-a456-426614174000 at 2026-12-09T10:11:12.000Z arm: A1\nA2 spec");
  assert.ok(!/123e4567|2026-12-09|A1|A2/.test(b), b);
  const xs = [1, 2, 3, 4, 5, 6, 7, 8];
  assert.deepEqual(shuffled(xs, "s"), shuffled(xs, "s"));
  assert.deepEqual([...shuffled(xs, "s")].sort(), xs);
  assert.notDeepEqual(shuffled(xs, "s"), shuffled(xs, "other"));
});
