// The two-cold-reader grader and its six control fixtures. No model is called: every reader reply is canned.
import { test } from "node:test";
import assert from "node:assert/strict";
import { blindSpec, buildReaderPrompt, compareReaders, fieldWords, gradeSpec, isModulePlumbing, itemIsGiven, loadReaderPrompt, nameKey, shapesAgree, shuffled } from "./grader.ts";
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

// ---- real readers word things their own way (spec-pilot grader fix): what must not be a gap, and what still must be ----

test("shapes: a reader who adds prose, types or detail the other leaves out is an omission, not a disagreement", () => {
  const typed = "(path: string) => Promise<{nextId:number, notes:{id:number,text:string,done:boolean}[]}>; missing file resolves {nextId:1, notes:[]}; throws CorruptNotesFileError";
  assert.ok(shapesAgree(typed, "(path) => Promise<{nextId, notes:{id,text,done}[]}>", "loadNotes"));
  assert.ok(shapesAgree("(path, state:{nextId:number, notes:{id,text,done}[]}) => Promise<void>", "(path, state) => Promise<void>", "saveNotes"), "a bare signature says less, it does not contradict");
  assert.ok(shapesAgree("class X extends Error {name, message}; exported from src/store.js", "class X extends Error, thrown by loadNotes for an unreadable file, B maps it to exit code 2", "X"), "a sentence is never compared");
  assert.ok(shapesAgree("heading {level, children}, paragraph {children}", "heading with level and children; paragraph with children"));
  assert.ok(shapesAgree("{type:'link', href, children}", "{type: 'link', href: string, children: Inline[]} // the link text is the children"));
});

test("shapes: a different or extra field, a bare array against an object, or sync against Promise is still a disagreement", () => {
  assert.ok(!shapesAgree("{nextId:number, notes:{id,text,done}[]}", "{id,text,done}[]", "Notes file"), "object with a counter against a bare array");
  assert.ok(!shapesAgree("{id, text, createdAt}", "{id, text, done}", "Note"));
  assert.ok(!shapesAgree("{nextId, notes, id, text, done}", "{id, text, done}"));
  assert.ok(!shapesAgree("{nextId, notes:[...]}", "bare array of note objects"), "a short phrase that names things the field list does not has no support there");
  assert.ok(!shapesAgree("(path) => Promise<Note[]>", "(path: string) => Note[]", "loadNotes"));
  assert.ok(!shapesAgree("(path) => Note[]", "(path) => Promise<Note[]>", "loadNotes"));
  assert.ok(shapesAgree("(path) => Promise<Note[]>", "(path: string) => Promise<Note[]> // reads the file", "loadNotes"));
  assert.ok(!shapesAgree("returns null", "throws CorruptNotesFileError", "loadNotes failure"));
});

test("shapes: the item's own name in a shape does not count as agreement or disagreement", () => {
  assert.ok(!shapesAgree("class loadNotesError {code}", "class loadNotesError {status}", "loadNotesError"));
  assert.ok(shapesAgree("class CorruptNotesFileError extends Error", "class extends Error", "CorruptNotesFileError"));
  assert.deepEqual([...fieldWords("(p, s:{alpha, beta:{gamma}}) => {delta}")].sort(), ["alpha", "beta", "delta", "gamma"]);
  assert.equal(fieldWords("heading with level").size, 0);
});

test("invented names: a name or shape built from words of the contract or the reader's own section is given; a made-up one is not", () => {
  const contract = "- `Block` | heading `level` `children`, `paragraph` | owner A | used by B\n- `state` | `{nextId, notes:[{id,text,done}]}`";
  const own = "Build the renderer in `src/render.js`: `render(doc)` turns the document into HTML.";
  assert.ok(itemIsGiven({ name: "Block.heading", shape: "x" }, contract), "a sub-part of a contract name");
  assert.ok(itemIsGiven({ name: "Block (paragraph)", shape: "x" }, contract));
  assert.ok(itemIsGiven({ name: "render", shape: "(doc) => string" }, contract, own), "named by the reader's own part");
  assert.ok(!itemIsGiven({ name: "render", shape: "(doc) => string" }, contract), "not by a contract that never says it");
  assert.ok(itemIsGiven({ name: "NotesState", shape: "{nextId, notes:[{id,text,done}]}" }, contract), "copied contract shape under another name");
  assert.ok(!itemIsGiven({ name: "Node", shape: "{type, children?: Node[]}" }, contract, own));
  assert.ok(!itemIsGiven({ name: "InvalidNotesFileError", shape: "class extends Error {code:'EINVALID'}" }, contract, own));
  assert.ok(!itemIsGiven({ name: "", shape: "" }, contract), "an empty item is nothing to excuse");
  assert.ok(!itemIsGiven({ name: "helper", shape: "children only" }, contract), "a one- or two-word shape of common words clears nothing");
});

test("compareReaders: the own section excuses a name only for the reader that holds it; module plumbing is not an item; a made-up error is still a gap", () => {
  const contract = "- `parse(text)` | `{type:\"doc\", children: Block[]}`";
  const a = [{ name: "parse(text)", shape: "{type:\"doc\", children}" }];
  const b = [{ name: "parse", shape: "(text) => {type:\"doc\", children}" }, { name: "render", shape: "(doc) => string" }, { name: "module.exports", shape: "{render}" }, { name: "module location of A functions", shape: "src/store.js" }];
  assert.deepEqual(compareReaders(a, b, contract, { a: "Build parse", b: "Build `render(doc)`" }), []);
  assert.deepEqual(compareReaders(a, b, contract, { a: "Build parse", b: "Build the renderer" }).map((g) => g.name), ["render"]);
  assert.deepEqual(compareReaders([...a, { name: "InvalidFileError", shape: "class extends Error" }], [b[0]!], contract, { a: "Build parse", b: "x" }).map((g) => [g.kind, g.name]), [["invented", "InvalidFileError"]]);
  assert.ok(isModulePlumbing("module export of parse") && isModulePlumbing("CommonJS exports") && isModulePlumbing("require path of the store"));
  assert.ok(!isModulePlumbing("loadNotes") && !isModulePlumbing("Block.heading"));
});

test("the reader prompt asks for the things the grader depends on: copy exactly, full shapes, Promise return types, failure as its own item, no module plumbing, a cap", () => {
  for (const must of ["copy its name and shape exactly", "Promise<T>", "at most 12 items", "module.exports", "How that failure crosses", "you must still write that out in full"]) assert.ok(template.includes(must), must);
});

// ---- recorded replies of a real model (kiro-cli) to the final prompt: the control bar, replayed without a model ----

const { readdir, readFile } = await import("node:fs/promises");
const REAL_DIR = new URL("./real-replies/", import.meta.url);
const realRuns = await Promise.all((await readdir(REAL_DIR)).filter((f) => f.endsWith(".json")).sort().map(async (f) => ({ f, replies: JSON.parse(await readFile(new URL(f, REAL_DIR), "utf8")) as Record<string, { A: string; B: string }> })));
const recorded = (replies: Record<string, { A: string; B: string }>, tweak: (role: "A" | "B", text: string) => string = (_r, t) => t) => (f: { id: string }): ReaderCall => (_p, role) => Promise.resolve(tweak(role, replies[f.id]![role]));

test("three recorded real-model runs pass the control bar: 3 of 3 planted gaps found, at most 1 clean spec flagged", async () => {
  assert.equal(realRuns.length, 3);
  for (const { f, replies } of realRuns) {
    const r = await runControls(controls, recorded(replies), template);
    assert.equal(r.gapsFound, 3, `${f} ${JSON.stringify(r.perFixture)}`);
    assert.ok(r.falseAlarms <= MAX_FALSE_ALARMS, `${f} ${JSON.stringify(r.perFixture)}`);
    assert.equal(r.pass, true, f);
  }
});

test("a stricter wrong grader still fails the bar on real replies: one extra made-up item per reader flags every clean spec", async () => {
  const extra = (role: "A" | "B", text: string): string => {
    const o = JSON.parse(text) as { items: unknown[] };
    return JSON.stringify({ items: [...o.items, { name: `helper made up by ${role}`, shape: `${role} only` }] });
  };
  for (const { f, replies } of realRuns) {
    const r = await runControls(controls, recorded(replies, extra), template);
    assert.equal(r.falseAlarms, 3, f);
    assert.equal(r.pass, false, f);
  }
});

test("a too lenient grader fails the bar on real replies: readers that list nothing find no planted gap", async () => {
  const r = await runControls(controls, () => () => Promise.resolve('{"items":[]}'), template);
  assert.equal(r.gapsFound, 0);
  assert.equal(r.pass, false);
});

test("real replies: the clean specs' wording differences are not gaps, a planted gap's invented error class is", async () => {
  const { replies } = realRuns[0]!;
  const clean2 = await gradeSpec(byId("clean-2-t7-omission").spec, (_p, role) => Promise.resolve(replies["clean-2-t7-omission"]![role]), null, template);
  assert.equal(clean2.hasGap, false, JSON.stringify(clean2.gaps));
  const gap3 = await gradeSpec(byId("gap-3-t7-errors").spec, (_p, role) => Promise.resolve(replies["gap-3-t7-errors"]![role]), null, template);
  assert.equal(gap3.hasGap, true);
  assert.ok(gap3.gaps.some((g) => g.kind === "invented" && /Error/.test(g.name)), JSON.stringify(gap3.gaps));
});
