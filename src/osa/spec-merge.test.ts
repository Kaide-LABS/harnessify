import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { StageError } from "../domain/errors.ts";
import type { DocsReport } from "../research/docs.ts";
import type { LateralReport } from "../agents/lateral-architecture.ts";
import { MemoryEventSink } from "./events.ts";
import { assembleSpec, runSpecMerge } from "./spec-merge.ts";
import { phaseShape } from "../dispatch/phase-shape.ts";
import { FAKE_LIGHT_SPEC_REPLY, FAKE_SPEC_REPLY, scriptedTextCall } from "./fixtures.test.ts";

const sha = (s: string): string => createHash("sha256").update(s, "utf8").digest("hex");

const DECISION_PLANNED = ["=== ARCHITECTURE_DECISION ===", "Chosen: planned", "Why: The planned architecture is simpler and meets every criterion."].join("\n");
const DISPOSITION = ["=== FIDELITY_DISPOSITIONS ===", "F1: addressed: Part A, the total is printed on its own line."].join("\n");
const GOOD = `${DECISION_PLANNED}\n${DISPOSITION}\n${FAKE_SPEC_REPLY}`;
const ALTERNATIVES: LateralReport = {
  alternatives: [{ name: "Streaming pipeline", summary: "Process files as streams.", howItDiffers: "Streams data.", pros: ["low memory"], cons: ["more code"], betterWhen: "files are huge" }],
  leaning: "consider-alternative",
  note: "",
};
const DOCS: DocsReport = { sources: [{ title: "Node docs", url: "https://example.org/node", itemSlug: "docs-node-js" }], covered: [], uncovered: [] };
const BASE_SPEC = "# Phase 1\n\nBuild the counter.\n\n## Part A (first agent)\nCore.\n\n## Part B (second agent)\nTests.\n";

function mergeInput(text: ReturnType<typeof scriptedTextCall>, over: { alternatives?: LateralReport | null; events?: MemoryEventSink } = {}) {
  return {
    planner: { provider: "claude-code" as const, model: null },
    prdMarkdown: "The locked PRD.",
    acceptanceCriteria: ["Running the tool on a file with 5 words prints 5.", "A missing file prints a clear error and exits non-zero."],
    draftContext: "# Context\n\n## Planned architecture\nA single file.\n",
    draftSpec: BASE_SPEC,
    draftAssumptions: ["Output uses plain text."],
    draftTotalPhases: 2,
    alternatives: over.alternatives === undefined ? ALTERNATIVES : over.alternatives,
    fidelity: [{ kind: "missing" as const, requirement: "Count words", detail: "The spec does not say how the total is printed." }],
    cwd: ".",
    timeoutMs: 1000,
    textCall: text.call,
    events: over.events ?? new MemoryEventSink(),
  };
}

test("the same inputs give the same merge and the same assembled spec, hash included", async () => {
  const run = async () => {
    const merged = await runSpecMerge(mergeInput(scriptedTextCall([GOOD])));
    const assembled = assembleSpec({
      specMd: merged.specMd,
      assumptions: merged.assumptions,
      consequences: [{ area: "user-impact" as const, consequence: "A missing file aborts the run.", material: true, action: "acceptance-criterion" as const, text: "A missing file is reported and the rest are counted." }],
      findings: [{ category: "input", attack: "huge file", severity: "high" as const, action: "out-of-scope" as const, text: "Files over 1 GB are not supported." }],
      docs: DOCS,
    });
    return { merged, specMd: assembled.specMd, hash: sha(assembled.specMd) };
  };
  const a = await run();
  const b = await run();
  assert.deepEqual(a.merged, b.merged);
  assert.equal(a.specMd, b.specMd);
  assert.equal(a.hash, b.hash);
});

test("code adds the findings in a fixed order: implications (S), red-team (R), documentation sources, then spec assumptions", () => {
  const out = assembleSpec({
    specMd: BASE_SPEC,
    assumptions: ["Output uses plain text."],
    consequences: [{ area: "data" as const, consequence: "c", material: true, action: "acceptance-criterion" as const, text: "Output is stable." }],
    findings: [{ category: "input", attack: "a", severity: "low" as const, action: "acceptance-criterion" as const, text: "Empty files print 0." }],
    docs: DOCS,
  });
  const at = (s: string) => out.specMd.indexOf(s);
  assert.ok(at("## Implications") > 0 && at("## Implications") < at("## Red-team findings"), "S findings before R findings");
  assert.ok(at("## Red-team findings") < at("## Documentation sources"), "R findings before documentation sources");
  assert.ok(at("## Documentation sources") < at("## Spec assumptions"), "documentation sources before spec assumptions");
  assert.match(out.specMd, /^S1\. Output is stable\./m);
  assert.match(out.specMd, /^R1\. Empty files print 0\./m);
  assert.equal(out.implication.acceptanceAdded, 1);
  assert.equal(out.redTeam.acceptanceAdded, 1);
  assert.equal(out.docSources, 1);
});

test("with nothing to add, the spec gets only what the merge gave it (no sections are invented)", () => {
  const out = assembleSpec({ specMd: BASE_SPEC, assumptions: [], consequences: [], findings: [], docs: { sources: [], covered: [], uncovered: [] } });
  assert.ok(out.specMd.startsWith(BASE_SPEC.trimEnd()), "the body is the draft, unchanged");
  assert.equal(out.specMd.split("\n").filter((l) => l.startsWith("#")).length, 4, "the three headings of the draft and the one Spec assumptions section");
  assert.match(out.specMd, /## Spec assumptions[\s\S]*- none\n$/);
});

test("a merged reply with a decision and the four sections is accepted, with the decision recorded", async () => {
  const text = scriptedTextCall([GOOD]);
  const out = await runSpecMerge(mergeInput(text));
  assert.equal(out.decision?.chosen, "planned");
  assert.match(out.decision?.why ?? "", /simpler/);
  assert.match(out.specMd, /## Part A \(first agent\)/);
  assert.deepEqual(out.assumptions, ["Output uses plain text.", "[safe] Nothing from the unconfirmed claims was relied on."]);
  assert.equal(text.requests.length, 1);
  assert.equal(text.requests[0]?.purpose, "spec-merge");
  assert.equal(text.requests[0]?.provider, "claude-code");
});

test("the merge prompt carries the draft, the alternatives and the fidelity findings, and asks for the decision only when alternatives exist", async () => {
  const text = scriptedTextCall([GOOD]);
  await runSpecMerge(mergeInput(text));
  const prompt = text.requests[0]?.req.prompt ?? "";
  assert.match(prompt, /Build the counter\./);
  assert.match(prompt, /Streaming pipeline/);
  assert.match(prompt, /The spec does not say how the total is printed\./);
  assert.match(prompt, /=== ARCHITECTURE_DECISION ===/);

  const bare = scriptedTextCall([`${DISPOSITION}\n${FAKE_SPEC_REPLY}`]);
  await runSpecMerge(mergeInput(bare, { alternatives: null }));
  assert.doesNotMatch(bare.requests[0]?.req.prompt ?? "", /Streaming pipeline/);
});

test("one unreadable merge reply is retried once with the problem quoted, and the retry is used", async () => {
  const text = scriptedTextCall(["not a spec reply at all", GOOD]);
  const out = await runSpecMerge(mergeInput(text));
  assert.equal(out.decision?.chosen, "planned");
  assert.equal(text.requests.length, 2);
  assert.match(text.requests[1]?.req.prompt ?? "", /YOUR PREVIOUS REPLY WAS REJECTED/);
});

test("two unreadable merge replies stop the merge: it throws, naming the merge", async () => {
  const text = scriptedTextCall(["nonsense", "still nonsense"]);
  await assert.rejects(runSpecMerge(mergeInput(text)), (e: unknown) => e instanceof StageError && /spec merge could not be completed/.test(e.message));
  assert.equal(text.requests.length, 2, "exactly two attempts");
});

test("a provider failure counts as a failed attempt, and two failures stop the merge", async () => {
  const once = scriptedTextCall([new StageError("provider down"), GOOD]);
  const out = await runSpecMerge(mergeInput(once));
  assert.equal(out.decision?.chosen, "planned");
  const twice = scriptedTextCall([new StageError("provider down"), new StageError("provider down")]);
  await assert.rejects(runSpecMerge(mergeInput(twice)), StageError);
});

test("the merge may not change the number of phases", async () => {
  const text = scriptedTextCall([GOOD.replace("=== TOTAL_PHASES ===\n2", "=== TOTAL_PHASES ===\n3")]);
  await assert.rejects(runSpecMerge(mergeInput(text)), (e: unknown) => e instanceof StageError && /spec merge could not be completed/.test(e.message));
});

test("with alternatives proposed, a reply with no decision is rejected", async () => {
  const text = scriptedTextCall([FAKE_SPEC_REPLY, FAKE_SPEC_REPLY]);
  await assert.rejects(runSpecMerge(mergeInput(text)), StageError);
});

test("a decision must name the planned architecture or one of the proposed alternatives", async () => {
  const made = GOOD.replace("Chosen: planned", "Chosen: A design nobody proposed");
  const text = scriptedTextCall([made, made]);
  await assert.rejects(runSpecMerge(mergeInput(text)), StageError);
  const adopted = GOOD.replace("Chosen: planned", "Chosen: streaming pipeline");
  const ok = scriptedTextCall([adopted]);
  const out = await runSpecMerge(mergeInput(ok));
  assert.equal(out.decision?.chosen, "Streaming pipeline", "the proposed name is returned as written by the reviewer");
});

test("without alternatives, a decision section is ignored and nothing is recorded", async () => {
  const text = scriptedTextCall([GOOD]);
  const out = await runSpecMerge(mergeInput(text, { alternatives: null }));
  assert.equal(out.decision, null);
});

test("a merge that drops a draft assumption keeps it, exactly as drafted, with its risk tag", async () => {
  const drafted = "[risky] Writes the count to a file next to the input.";
  const out = await runSpecMerge({ ...mergeInput(scriptedTextCall([GOOD])), draftAssumptions: [drafted, "Output uses plain text."] });
  assert.deepEqual(out.assumptions.slice(0, 2), [drafted, "Output uses plain text."], "the draft's assumptions come first, unchanged");
  assert.ok(out.assumptions.includes("[safe] Nothing from the unconfirmed claims was relied on."), "and the merged one is added");
});

test("a merge that repeats a risky draft assumption without its tag does not lower it", async () => {
  const drafted = "[risky] Writes files next to the input.";
  const reply = GOOD.replace("- [safe] Output uses plain text.", "- Writes files next to the input.");
  const out = await runSpecMerge({ ...mergeInput(scriptedTextCall([reply])), draftAssumptions: [drafted] });
  assert.deepEqual(out.assumptions, [drafted, "[safe] Nothing from the unconfirmed claims was relied on."]);
});

test("a risky assumption the merge adds is kept, with its tag, after the draft's", async () => {
  const reply = GOOD.replace("- [safe] Nothing from the unconfirmed claims was relied on.", "- [safe] Nothing from the unconfirmed claims was relied on.\n- [risky] Uses the system clipboard.");
  const out = await runSpecMerge({ ...mergeInput(scriptedTextCall([reply])), draftAssumptions: ["Output uses plain text."] });
  assert.deepEqual(out.assumptions, ["Output uses plain text.", "[safe] Nothing from the unconfirmed claims was relied on.", "[risky] Uses the system clipboard."]);
});

test("a merge reply with no disposition for a fidelity finding is rejected, and two such replies stop the merge", async () => {
  const noDisposition = GOOD.replace(`${DISPOSITION}\n`, "");
  const text = scriptedTextCall([noDisposition, noDisposition]);
  await assert.rejects(runSpecMerge(mergeInput(text)), (e: unknown) => e instanceof StageError && /spec merge could not be completed/.test(e.message));
  assert.equal(text.requests.length, 2, "one retry, then stop");
});

test("a rejected finding must give its reason, and a finding answered twice is refused", async () => {
  const bare = GOOD.replace("F1: addressed: Part A, the total is printed on its own line.", "F1: rejected:");
  const twice = GOOD.replace(DISPOSITION, `${DISPOSITION}\nF1: addressed: Part B.`);
  await assert.rejects(runSpecMerge(mergeInput(scriptedTextCall([bare, bare]))), StageError);
  await assert.rejects(runSpecMerge(mergeInput(scriptedTextCall([twice, twice]))), StageError);
});

test("each disposition comes back with the finding it answers: addressed with where, or rejected with why", async () => {
  const out = await runSpecMerge(mergeInput(scriptedTextCall([GOOD])));
  assert.deepEqual(out.dispositions, [{ index: 1, kind: "missing", requirement: "Count words", detail: "The spec does not say how the total is printed.", disposition: "addressed", text: "Part A, the total is printed on its own line." }]);
  const rejected = GOOD.replace("F1: addressed: Part A, the total is printed on its own line.", "F1: rejected: the request is silent on the total, so the draft's choice stands.");
  const no = await runSpecMerge(mergeInput(scriptedTextCall([rejected])));
  assert.equal(no.dispositions[0]?.disposition, "rejected");
  assert.equal(no.dispositions[0]?.text, "the request is silent on the total, so the draft's choice stands.");
});

test("with no fidelity findings, no disposition section is needed and none is recorded", async () => {
  const out = await runSpecMerge({ ...mergeInput(scriptedTextCall([GOOD.replace(`${DISPOSITION}\n`, "")])), fidelity: [] });
  assert.deepEqual(out.dispositions, []);
});

test("the fidelity findings and the alternatives are quoted as untrusted data in the merge prompt", async () => {
  const text = scriptedTextCall([GOOD]);
  await runSpecMerge(mergeInput(text));
  const prompt = text.requests[0]?.req.prompt ?? "";
  const alternatives = prompt.slice(prompt.indexOf("=== ARCHITECTURE ALTERNATIVES"), prompt.indexOf("=== REQUEST-FIDELITY FINDINGS"));
  assert.match(alternatives, /<<<UNTRUSTED-DATA [0-9a-f]+ [^\n]*>>>[\s\S]*Streaming pipeline[\s\S]*<<<END-UNTRUSTED-DATA [0-9a-f]+>>>/);
  const findings = prompt.slice(prompt.indexOf("=== REQUEST-FIDELITY FINDINGS"));
  assert.match(findings, /<<<UNTRUSTED-DATA [0-9a-f]+ [^\n]*>>>[\s\S]*The spec does not say how the total is printed\.[\s\S]*<<<END-UNTRUSTED-DATA [0-9a-f]+>>>/);
});

test("the final writer is asked to tag every assumption, and what risky means", async () => {
  const text = scriptedTextCall([GOOD]);
  await runSpecMerge(mergeInput(text));
  const prompt = text.requests[0]?.req.prompt ?? "";
  assert.match(prompt, /exactly one tag: \[risky\], \[safe\] or \[defaulted\]/);
  assert.match(prompt, /\[risky\] = a wrong choice could lose data/);
});

test("a merge reply with an untagged new assumption gets one retry; if it is untagged again it is tagged [risky] and reported", async () => {
  const reply = GOOD.replace("- [safe] Nothing from the unconfirmed claims was relied on.", "- Nothing from the unconfirmed claims was relied on.");
  const text = scriptedTextCall([reply, reply]);
  const out = await runSpecMerge(mergeInput(text));
  assert.equal(text.requests.length, 2);
  assert.match(text.requests[1]?.req.prompt ?? "", /YOUR PREVIOUS REPLY WAS REJECTED[\s\S]*no valid tag/);
  assert.deepEqual(out.assumptions, ["Output uses plain text.", "[risky] Nothing from the unconfirmed claims was relied on."]);
  assert.deepEqual(out.untagged, ["Nothing from the unconfirmed claims was relied on."]);
});

test("a merge reply whose retry is tagged is accepted with nothing reported", async () => {
  const reply = GOOD.replace("- [safe] Nothing from the unconfirmed claims was relied on.", "- Nothing from the unconfirmed claims was relied on.");
  const out = await runSpecMerge(mergeInput(scriptedTextCall([reply, GOOD])));
  assert.deepEqual(out.untagged, []);
});

test("the assembled spec has one Spec assumptions section, whatever section the final writer put in the spec text", () => {
  const specMd = assembleSpec({ specMd: "# Phase 1\n\n## Spec assumptions\n\n- [safe] injected by the writer\n\n## Part A (first agent)\nCore.\n", assumptions: ["[risky] Uses x."], consequences: [], findings: [], docs: DOCS }).specMd;
  assert.equal(specMd.split("\n").filter((l) => l.startsWith("## Spec assumptions")).length, 1);
  assert.match(specMd, /## Spec assumptions[\s\S]*- \[risky\] Uses x\.\n/);
  assert.match(specMd, /## Spec assumptions[\s\S]*- \[safe\] injected by the writer\n/, "an item the writer put under the heading is merged into the one list, as written");
});

test("a risky item the final writer put under its own Spec assumptions heading is kept in the one list and shown; an untagged one is tagged risky", () => {
  const specMd = assembleSpec({
    specMd: "# Phase 1\n\n## Spec assumptions\n\n- [risky] Deletes the old table.\n- Drops the index.\n\n## Part A (first agent)\nCore.\n",
    assumptions: ["[safe] Output uses plain text."],
    consequences: [],
    findings: [],
    docs: DOCS,
  }).specMd;
  assert.equal(specMd.split("\n").filter((l) => l.startsWith("## Spec assumptions")).length, 1);
  assert.match(specMd, /## Spec assumptions[\s\S]*- \[safe\] Output uses plain text\.\n- \[risky\] Deletes the old table\.\n- \[risky\] Drops the index\.\n$/);
});

test("assembleSpec returns the list it wrote, body items included, and reports the body's untagged items as untagged (as runSpecStage does)", () => {
  const out = assembleSpec({
    specMd: "# Phase 1\n\n## Spec assumptions\n\n- [risky] Deletes the old table.\n- Drops the index.\n\n## Part A (first agent)\nCore.\n",
    assumptions: ["[safe] Output uses plain text."],
    consequences: [],
    findings: [],
    docs: DOCS,
  });
  assert.deepEqual(out.assumptions, ["[safe] Output uses plain text.", "[risky] Deletes the old table.", "[risky] Drops the index."]);
  assert.deepEqual(out.untagged, ["Drops the index."]);
});

test("the merge prompt asks for the shape's part count and Files rule, in all four combinations", async () => {
  for (const level of ["light", "full"] as const) {
    for (const parallelEnabled of [false, true]) {
      const shape = phaseShape({ level, parallelEnabled });
      const model = scriptedTextCall([new Error("stop")]);
      await assert.rejects(runSpecMerge({ ...mergeInput(model), shape }), StageError);
      const prompt = model.requests[0]?.req.prompt ?? "";
      const hard = prompt.slice(0, prompt.indexOf("=== LOCKED BABY PRD ==="));
      const label = `${level} parallel=${String(parallelEnabled)}`;
      assert.equal(/exactly one part with no '## Part A' or '## Part B' headings/.test(hard), shape.parts === 1, label);
      assert.equal(/'## Part A \(first agent\)' and '## Part B \(second agent\)' sections/.test(hard), shape.parts === 2, label);
      assert.equal(/'Files: <comma-separated/.test(hard), shape.requireFiles, label);
      assert.equal(hard.includes("Parts are not independent."), shape.requireFiles, label);
    }
  }
});

test("a one-part merge rejects a split reply and accepts the one-part reply", async () => {
  const shape = phaseShape({ level: "light", parallelEnabled: false });
  const split = scriptedTextCall([GOOD]);
  await assert.rejects(runSpecMerge({ ...mergeInput(split), shape }), (e: unknown) => e instanceof StageError && /exactly one part/.test(e.message));
  const one = scriptedTextCall([`${DECISION_PLANNED}\n${DISPOSITION}\n${FAKE_LIGHT_SPEC_REPLY}`]);
  const merged = await runSpecMerge({ ...mergeInput(one), shape });
  assert.doesNotMatch(merged.specMd, /## Part/);
});
