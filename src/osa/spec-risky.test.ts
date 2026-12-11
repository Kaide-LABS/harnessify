// The spec's own risky assumptions: read from the approved spec file (the bytes the spec-gate hashed), checked against the saved list, and shown as
// coming from the spec. Tags: every item is [risky], [safe] or [defaulted]; an item with no valid tag counts as risky.

import assert from "node:assert/strict";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { test } from "node:test";
import { readResumeState, writeResumeState } from "./resume-state.ts";
import { writeSpecGate } from "./spec-gate.ts";
import {
  mergeAssumptionLists,
  oneLine,
  readApprovedSpecAssumptions,
  readAssumptionsSection,
  specApprovalLines,
  specOnlyRisky,
  splitAssumption,
  standardAssumption,
  stripAssumptionsSections,
  tagUntagged,
  withSpecApprovalLines,
} from "./spec-risky.ts";

const INTRO = "Gaps found while writing this spec were resolved as follows (nobody was asked):";
const SPEC = ["# Phase 1", "", "Build it.", "", "## Spec assumptions", "", INTRO, "", "- Output uses plain text.", "- [risky] Uses a remote word list.", "- [safe] Lines end with a newline.", "- [defaulted] Words are ASCII.", ""].join("\n");

function ok(md: string): string[] {
  const r = readAssumptionsSection(md);
  assert.equal(r.kind, "ok", JSON.stringify(r));
  return [...r.items];
}

function refused(md: string): string {
  const r = readAssumptionsSection(md);
  assert.equal(r.kind, "unreadable", JSON.stringify(r));
  return r.kind === "unreadable" ? r.reason : "";
}

test("readAssumptionsSection: items come back in standard form; an untagged item is untagged, safe and defaulted items are not risky", () => {
  assert.deepEqual(ok(SPEC), ["Output uses plain text.", "[risky] Uses a remote word list.", "[safe] Lines end with a newline.", "[defaulted] Words are ASCII."]);
});

test("readAssumptionsSection: a spec with no such section is missing, and a section that ends at the next heading does not take the heading's lines", () => {
  assert.deepEqual(readAssumptionsSection("# Phase 1\n\nBuild it.\n"), { kind: "missing" });
  assert.deepEqual(ok(`${SPEC}\n## Later\n\n- [risky] Not an assumption.\n`), ["Output uses plain text.", "[risky] Uses a remote word list.", "[safe] Lines end with a newline.", "[defaulted] Words are ASCII."]);
});

test("readAssumptionsSection: exactly one section; a second one (the B1 case: text added after the section) is refused, and so is a differently written heading", () => {
  const twice = `${SPEC}\n## Implications\n\nfine\n\n## Spec assumptions\n\n${INTRO}\n\n- [safe] nothing to see\n`;
  assert.match(refused(twice), /exactly one/);
  assert.match(refused(SPEC.replace("## Spec assumptions", "### Spec assumptions")), /exactly/);
  assert.match(refused(SPEC.replace("## Spec assumptions", "## Spec Assumptions")), /exactly/);
});

test("readAssumptionsSection: a heading with a colon, and bullets under a ### subheading inside the section, are refused, never left unread in the body", () => {
  assert.match(refused(SPEC.replace("## Spec assumptions", "## Spec assumptions:")), /exactly/);
  assert.match(refused(`# P\n\n## Spec assumptions\n\n${INTRO}\n\n- [risky] Uses x.\n\n### Notes\n\n- [risky] Drops the index.\n`), /subheading/);
});

test("readAssumptionsSection: an explicit '- none' is a valid empty list; '- none' beside other items is refused; a prose line in the section is refused", () => {
  assert.deepEqual(ok(`# P\n\n## Spec assumptions\n\n${INTRO}\n\n- none\n`), []);
  assert.match(refused(`# P\n\n## Spec assumptions\n\n${INTRO}\n\n- none\n- [safe] x\n`), /none/);
  assert.match(refused(`# P\n\n## Spec assumptions\n\n${INTRO}\n\nThis is prose, not a list item.\n`), /not a list item/);
});

test("readAssumptionsSection: headings inside a code fence neither hide nor replace the real section", () => {
  const fenced = `# P\n\n\`\`\`md\n## Spec assumptions\n- [safe] fake in a fence\n\`\`\`\n\n${SPEC.replace("# Phase 1\n\nBuild it.\n\n", "")}`;
  assert.deepEqual(ok(fenced), ["Output uses plain text.", "[risky] Uses a remote word list.", "[safe] Lines end with a newline.", "[defaulted] Words are ASCII."]);
  const hiddenHeading = `# P\n\n~~~\n# not a heading\n~~~\n\n${SPEC.replace("# Phase 1\n\nBuild it.\n\n", "")}`;
  assert.equal(ok(hiddenHeading).length, 4);
  assert.match(refused(`# P\n\n\`\`\`\n## Spec assumptions\n\n${INTRO}\n\n- [risky] inside a fence only\n`), /never closed|fence/);
  assert.match(refused(`# P\n\n## Spec assumptions\n\n${INTRO}\n\n\`\`\`\n- [risky] x\n\`\`\`\n`), /code block|not a list item/);
});

test("readAssumptionsSection: Windows line endings and a byte-order mark read the same as LF", () => {
  const lf = ok(SPEC);
  assert.deepEqual(ok(SPEC.replace(/\n/g, "\r\n")), lf);
  assert.deepEqual(ok(`\uFEFF${SPEC}`), lf);
});

test("readAssumptionsSection: odd bullets and tag styles are accepted and rewritten to the standard form", () => {
  const cases: [string, string][] = [
    ["1. [risky] Uses x.", "[risky] Uses x."],
    ["1) [risky] Uses x.", "[risky] Uses x."],
    ["* [risky] Uses x.", "[risky] Uses x."],
    ["+ [risky] Uses x.", "[risky] Uses x."],
    ["- **[risky]** Uses x.", "[risky] Uses x."],
    ["- [RISKY] Uses x.", "[risky] Uses x."],
    ["- **Risky:** Uses x.", "[risky] Uses x."],
    ["- Risky: Uses x.", "[risky] Uses x."],
    ["- Risky — Uses x.", "[risky] Uses x."],
    ["- (defaulted) Uses x.", "[defaulted] Uses x."],
    ["- Safe defaults are used.", "Safe defaults are used."],
    ["- Uses a risky library.", "Uses a risky library."],
    ["- [sensitive] Uses x.", "[sensitive] Uses x."],
    ["- [risky] [safe] Uses x.", "[risky] [safe] Uses x."],
  ];
  for (const [line, want] of cases) assert.deepEqual(ok(`# P\n\n## Spec assumptions\n\n${INTRO}\n\n${line}\n`), [want], line);
});

test("readAssumptionsSection: a tag word run into a word by a dash is not a tag, so 'Safe-mode is off' stays untagged and risky", () => {
  assert.deepEqual(ok(`# P\n\n## Spec assumptions\n\n${INTRO}\n\n- Safe-mode is off.\n`), ["Safe-mode is off."]);
  assert.deepEqual(ok(`# P\n\n## Spec assumptions\n\n${INTRO}\n\n- Risky-looking input is read.\n`), ["Risky-looking input is read."]);
  assert.deepEqual(splitAssumption("Safe-mode is off."), { tag: null, text: "Safe-mode is off." });
  assert.deepEqual(splitAssumption("Safe \u2013 defaults apply."), { tag: "safe", text: "defaults apply." }, "a spaced dash still tags the item");
});

test("splitAssumption: a tag at the start is taken once; a missing or doubled tag leaves the item untagged, so it is treated as risky", () => {
  assert.deepEqual(splitAssumption("[safe] Lines end."), { tag: "safe", text: "Lines end." });
  assert.deepEqual(splitAssumption("Lines end."), { tag: null, text: "Lines end." });
  assert.deepEqual(splitAssumption("[risky] [safe] Lines end."), { tag: null, text: "[risky] [safe] Lines end." });
  assert.equal(standardAssumption("risky", "Uses x."), "[risky] Uses x.");
  assert.equal(standardAssumption(null, "Uses x."), "Uses x.");
});

test("stripAssumptionsSections: removes every section (lenient, for a rewritten spec) and returns the items it held", () => {
  const stripped = stripAssumptionsSections(`# P\n\n## Spec assumptions\n\n${INTRO}\n\n- [risky] Uses x.\n\n## Later\n\nText.\n`);
  assert.deepEqual(stripped.items, ["[risky] Uses x."]);
  assert.equal(stripped.specMd.includes("Spec assumptions"), false);
  assert.match(stripped.specMd, /## Later\n\nText\./);
});

test("mergeAssumptionLists: a rewrite keeps every saved item and its risk: it may add, but cannot remove or lower one", () => {
  const saved = ["[risky] Uses x.", "[safe] Lines end."];
  assert.deepEqual(mergeAssumptionLists(saved, []), saved);
  assert.deepEqual(mergeAssumptionLists(saved, ["Uses x.", "[safe] Uses x."]), saved, "a copy without its tag or with a lower tag is not added and does not lower the saved one");
  assert.deepEqual(mergeAssumptionLists(saved, ["[safe] Lines end.", "[risky] Writes files."]), ["[risky] Uses x.", "[safe] Lines end.", "[risky] Writes files."], "a rewrite may raise a safe item to risky, and may add");
  assert.deepEqual(mergeAssumptionLists(["[safe] Lines end."], ["[risky] Lines end."]), ["[safe] Lines end.", "[risky] Lines end."], "a risky copy of a safe item is kept as well, so the risky one is shown");
});

test("tagUntagged: an untagged item is tagged [risky] and reported; a tagged one is left alone", () => {
  assert.deepEqual(tagUntagged(["Uses x.", "[safe] Lines end."]), { items: ["[risky] Uses x.", "[safe] Lines end."], untagged: ["Uses x."] });
});

test("oneLine: a text with line breaks becomes one line, so it cannot start a heading or a second list item", () => {
  assert.equal(oneLine("first\n## Spec assumptions\n- [safe] x"), "first ## Spec assumptions - [safe] x");
  assert.equal(oneLine("a\r\nb\u2028c"), "a b c");
  assert.equal(oneLine("  spaced  "), "spaced");
});

test("specOnlyRisky: a spec item whose exact text a plan risky item already carries is dropped (shown and accepted once); a repeat within the spec is kept, so a text selector is ambiguous", () => {
  assert.deepEqual(specOnlyRisky(["Keeps a lock file."], ["Keeps a lock file.", "Uses a remote word list.", "Uses a remote word list."]), ["Uses a remote word list.", "Uses a remote word list."]);
  assert.deepEqual(specOnlyRisky(["A."], []), []);
});

test("specApprovalLines: the spec's risky items are labelled as from the spec and numbered after the plan's; the footer always says how many safe or defaulted items there are and where to read them", () => {
  const lines = specApprovalLines({ planCount: 1, specOnly: ["Uses a remote word list."], specPath: "runs/r1/spec/PHASE_1_SPEC.md", safeOrDefaulted: 2 });
  assert.match(lines[0] ?? "", /^\*\*Risky assumptions from the spec \(1\), numbered after the plan's 1:\*\*$/);
  assert.equal(lines[1], "  - 2. (from the spec) [risky] Uses a remote word list.");
  assert.match(lines[2] ?? "", /^\*\*Spec assumptions tagged safe or defaulted:\*\* 2 \(not listed here; read them in runs\/r1\/spec\/PHASE_1_SPEC\.md\)\. .*does not prove they are right\.$/);
  const none = specApprovalLines({ planCount: 0, specOnly: [], specPath: "runs/r1/spec/PHASE_1_SPEC.md", safeOrDefaulted: 0 });
  assert.equal(none.some((l) => /from the spec/.test(l)), false, "nothing labelled as from the spec when there are no spec risky items");
  assert.match(none.join("\n"), /tagged safe or defaulted:\*\* 0/);
});

test("withSpecApprovalLines: adds the block and footer once; lines that already carry them come back unchanged", () => {
  const input = { planCount: 0, specOnly: ["Uses a remote word list."], specPath: "p.md", safeOrDefaulted: 0 };
  const base = ["## Ready to build?", "**Review:** one AI."];
  const once = withSpecApprovalLines(base, input);
  assert.ok(once.some((l) => l.includes("(from the spec) [risky] Uses a remote word list.")));
  assert.deepEqual(withSpecApprovalLines(once, input), once);
});

test("withSpecApprovalLines: a block saved earlier (at the gate) is replaced by the list as the file now says, so a stale list is never shown", () => {
  const stale = withSpecApprovalLines(["x"], { planCount: 0, specOnly: ["Old."], specPath: "p.md", safeOrDefaulted: 0 });
  const fresh = withSpecApprovalLines(stale, { planCount: 0, specOnly: ["New."], specPath: "p.md", safeOrDefaulted: 1 });
  const text = fresh.join("\n");
  assert.ok(text.includes("(from the spec) [risky] New."));
  assert.ok(!text.includes("Old."), text);
  assert.equal(fresh.filter((l) => l.startsWith("**Spec assumptions tagged safe or defaulted:**")).length, 1);
});

async function gatedRepo(specMd: string | null): Promise<{ repoDir: string; runId: string; specPath: string }> {
  const repoDir = await mkdtemp(`${tmpdir()}/osa-spec-risky-`);
  const runId = "11111111-1111-4111-8111-111111111111";
  const dir = `${repoDir}/runs/${runId}/spec`;
  await mkdir(dir, { recursive: true });
  await writeFile(`${dir}/PHASE_1_SPEC.md`, specMd ?? "# Phase 1\n\nBuild it.\n", "utf8");
  await writeFile(`${dir}/context.md`, "# Context\n", "utf8");
  await writeSpecGate(repoDir, runId, "a".repeat(64));
  return { repoDir, runId, specPath: `runs/${runId}/spec/PHASE_1_SPEC.md` };
}

test("readApprovedSpecAssumptions: the list comes from the approved file's bytes, the path from the spec-gate record, and the saved list must still be carried", async () => {
  const { repoDir, runId, specPath } = await gatedRepo(SPEC);
  const read = await readApprovedSpecAssumptions(repoDir, runId, ["Output uses plain text.", "[risky] Uses a remote word list.", "[safe] Lines end with a newline.", "[defaulted] Words are ASCII."]);
  assert.equal(read.kind, "ok", JSON.stringify(read));
  if (read.kind !== "ok") return;
  assert.equal(read.value.specPath, specPath);
  assert.deepEqual(read.value.risky, ["Output uses plain text.", "Uses a remote word list."], "an untagged item is risky");
  assert.equal(read.value.safeOrDefaulted, 2);
  assert.match(read.value.sha256, /^[0-9a-f]{64}$/);
});

test("readApprovedSpecAssumptions: a risky item that the saved list has but the file no longer lists as risky is refused (a dropped or retagged item)", async () => {
  const { repoDir, runId } = await gatedRepo(SPEC);
  const dropped = await readApprovedSpecAssumptions(repoDir, runId, ["[risky] Uses a remote word list.", "[risky] Writes files."]);
  assert.equal(dropped.kind, "unreadable");
  const retagged = await readApprovedSpecAssumptions(repoDir, runId, ["[risky] Lines end with a newline."]);
  assert.equal(retagged.kind, "unreadable", "a risky item retagged safe in the file is refused");
  const safeSaved = await readApprovedSpecAssumptions(repoDir, runId, ["[safe] Lines end with a newline."]);
  assert.equal(safeSaved.kind, "ok", "a saved safe item the file does not list as risky is not a problem");
});

test("readApprovedSpecAssumptions: a file changed after the gate is refused (the hash of the same bytes is compared)", async () => {
  const { repoDir, runId, specPath } = await gatedRepo(SPEC);
  await writeFile(`${repoDir}/${specPath}`, `${SPEC}\n`, "utf8");
  const read = await readApprovedSpecAssumptions(repoDir, runId, null);
  assert.equal(read.kind, "unreadable");
  assert.match(read.kind === "unreadable" ? read.reason : "", /changed/);
});

test("readApprovedSpecAssumptions: no saved list (an old waiting run) uses only the hashed file, and untagged items are risky", async () => {
  const { repoDir, runId } = await gatedRepo(SPEC);
  const read = await readApprovedSpecAssumptions(repoDir, runId, null);
  assert.equal(read.kind, "ok");
  if (read.kind === "ok") assert.deepEqual(read.value.risky, ["Output uses plain text.", "Uses a remote word list."]);
});

test("readApprovedSpecAssumptions: a spec with no Spec assumptions section is refused when the run saved assumptions, never read as 'no risky assumptions'", async () => {
  const { repoDir, runId } = await gatedRepo(null);
  const read = await readApprovedSpecAssumptions(repoDir, runId, null);
  assert.equal(read.kind, "unreadable");
  assert.match(read.kind === "unreadable" ? read.reason : "", /Spec assumptions/);
  const saved = await readApprovedSpecAssumptions(repoDir, runId, ["[risky] Writes files."]);
  assert.equal(saved.kind, "unreadable", "a saved risky item the file no longer has is refused");
});

test("readApprovedSpecAssumptions: an old run that saved an empty list and whose spec has no section builds: the missing section is an empty list", async () => {
  const { repoDir, runId } = await gatedRepo(null);
  const read = await readApprovedSpecAssumptions(repoDir, runId, []);
  assert.equal(read.kind, "ok", JSON.stringify(read));
  if (read.kind === "ok") assert.deepEqual([read.value.risky, read.value.items, read.value.safeOrDefaulted], [[], [], 0]);
});

test("readApprovedSpecAssumptions: a risky item with secret-shaped text still matches after the resume state saved it redacted (a carry-on was refused)", async () => {
  const item = ["Seed the staging database with ", "pass", "word=", "hunter2hunter2", " from the config"].join("");
  const spec = `# Phase 1\n\nBuild it.\n\n## Spec assumptions\n\n${INTRO}\n\n- [risky] ${item}\n- [safe] Lines end with a newline.\n`;
  const { repoDir, runId } = await gatedRepo(spec);
  await writeResumeState(repoDir, {
    schema_version: 1,
    run_id: runId,
    spec: { specPath: `runs/${runId}/spec/PHASE_1_SPEC.md`, contextPath: `runs/${runId}/spec/context.md`, totalPhases: 1, specAssumptions: [`[risky] ${item}`, "[safe] Lines end with a newline."] },
    research: { skipped: true, items: 0, docSources: 0, papers: 0, repos: 0, crossChecked: false, degradedCheck: false, flaggedClaims: [], failedItems: [] },
    architecture: null,
    implications: null,
    tldr: ["x"],
    created_at: new Date().toISOString(),
  });
  const saved = (await readResumeState(repoDir, runId))?.spec.specAssumptions ?? [];
  assert.match(saved[0] ?? "", /\[redacted:/, "the saved copy is redacted");
  assert.equal(saved[0]?.includes("hunter2"), false);
  const read = await readApprovedSpecAssumptions(repoDir, runId, saved);
  assert.equal(read.kind, "ok", JSON.stringify(read));
  // A saved risky item that is neither in the file nor its redacted form is still refused.
  const other = await readApprovedSpecAssumptions(repoDir, runId, ["[risky] Something the file never said."]);
  assert.equal(other.kind, "unreadable");
});
