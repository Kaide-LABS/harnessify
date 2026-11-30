import assert from "node:assert/strict";
import { test } from "node:test";
import { checkCoverage, criterionIds, parseMappingSection } from "./criteria-map.ts";

const CONTEXT_TABLE = `# Context

## Acceptance-criteria mapping

| Criterion | Phase |
|---|---|
| AC1 | 1 |
| AC2-AC3 | Phase 2 |
| 4–5 | 2, 3 |
`;

test("criterionIds numbers AC1..AC<count> from the locked list", () => {
  assert.deepEqual(criterionIds(3), ["AC1", "AC2", "AC3"]);
  assert.deepEqual(criterionIds(0), []);
});

test("parser reads table rows: ids and context phases, header and separator rows ignored", () => {
  const parsed = parseMappingSection(CONTEXT_TABLE, "context");
  assert.equal(parsed.found, true);
  assert.deepEqual(parsed.malformed, []);
  assert.deepEqual(parsed.rows, [
    { ids: [1], phases: [1] },
    { ids: [2, 3], phases: [2] },
    { ids: [4, 5], phases: [2, 3] },
  ]);
});

test("parser reads bullets and the accepted reference forms", () => {
  const spec = `## Acceptance-criteria mapping

- AC3: Part A test 2
- 36, 37, 38 | Part B
- AC1, AC2 and AC4 (suite part): notes
- AC7-AC9: tests
- 10–12: range with an en dash
`;
  const parsed = parseMappingSection(spec, "phase");
  assert.equal(parsed.found, true);
  assert.deepEqual(parsed.malformed, []);
  assert.deepEqual(
    parsed.rows.map((r) => r.ids),
    [[3], [36, 37, 38], [1, 2, 4], [7, 8, 9], [10, 11, 12]],
  );
});

test("a header row and a separator row yield nothing; a deeper heading stays inside the section", () => {
  const spec = `## Acceptance-criteria mapping

| AC | Check |
|---|---|
| AC5 | test |

### Notes
- AC6: kept, the heading is deeper

## Next section
- AC9: outside the section
`;
  const parsed = parseMappingSection(spec, "phase");
  assert.deepEqual(parsed.rows.map((r) => r.ids), [[5], [6]]);
});

test("no mapping section gives found false; a fenced block is not a section", () => {
  assert.equal(parseMappingSection("# Spec\n\nno mapping here", "phase").found, false);
  const fenced = "```\n## Acceptance-criteria mapping\n- AC1: x\n```\n";
  assert.equal(parseMappingSection(fenced, "phase").found, false);
});

test("CRLF line endings are read", () => {
  const spec = "## Acceptance criteria mapping\r\n\r\n- AC2: test\r\n";
  assert.deepEqual(parseMappingSection(spec, "phase").rows, [{ ids: [2], phases: [] }]);
});

test("coverage passes when everything is mapped by the spec or a later context phase", () => {
  const context = `## Acceptance-criteria mapping\n| Criterion | Phase |\n|---|---|\n| AC2 | 2 |\n`;
  const spec1 = `## Acceptance-criteria mapping\n- AC1: x\n- AC3: y\n`;
  const result = checkCoverage({
    criteriaCount: 3,
    totalPhases: 2,
    context,
    phaseSpecs: [{ phase: 1, text: spec1 }],
    upTo: 1,
  });
  assert.deepEqual(result, { ok: true });
});

test("one missing id is reported exactly", () => {
  const context = `## Acceptance-criteria mapping\n| AC | Phase |\n|---|---|\n| AC1 | 1 |\n| AC2 | 1 |\n`;
  const spec = `## Acceptance-criteria mapping\n- AC1: x\n- AC2: y\n`;
  const result = checkCoverage({ criteriaCount: 3, totalPhases: 1, context, phaseSpecs: [{ phase: 1, text: spec }], upTo: 1 });
  assert.equal(result.ok, false);
  if (result.ok) return;
  assert.deepEqual(result.unmapped, ["AC3"]);
  assert.deepEqual(result.unknown, []);
});

test("AC0 and an id above the count are unknown; a context phase past the total is a bad phase", () => {
  const context = `## Acceptance-criteria mapping\n| AC | Phase |\n|---|---|\n| AC1 | 9 |\n| AC39 | 1 |\n`;
  const spec = `## Acceptance-criteria mapping\n- AC0: x\n- AC1: y\n- AC2: z\n`;
  const result = checkCoverage({ criteriaCount: 38, totalPhases: 7, context, phaseSpecs: [{ phase: 1, text: spec }], upTo: 1 });
  assert.equal(result.ok, false);
  if (result.ok) return;
  assert.deepEqual(result.unknown.sort(), ["AC0", "AC39"]);
  assert.deepEqual(result.badPhases, [9]);
});

test("an id planned for phase 2 is covered at upTo 1 and unmapped at upTo 2 when the phase 2 spec drops it", () => {
  const context = `## Acceptance-criteria mapping\n| AC | Phase |\n|---|---|\n| AC2 | 2 |\n| AC1 | 1 |\n`;
  const spec1 = `## Acceptance-criteria mapping\n- AC1: x\n`;
  const spec2 = `## Acceptance-criteria mapping\n- AC1: x\n`;
  const at1 = checkCoverage({ criteriaCount: 2, totalPhases: 2, context, phaseSpecs: [{ phase: 1, text: spec1 }], upTo: 1 });
  assert.deepEqual(at1, { ok: true });
  const at2 = checkCoverage({
    criteriaCount: 2,
    totalPhases: 2,
    context,
    phaseSpecs: [
      { phase: 1, text: spec1 },
      { phase: 2, text: spec2 },
    ],
    upTo: 2,
  });
  assert.equal(at2.ok, false);
  if (at2.ok) return;
  assert.deepEqual(at2.unmapped, ["AC2"]);
});

test("an id moved to a later phase in context stays covered", () => {
  const context = `## Acceptance-criteria mapping\n| AC | Phase |\n|---|---|\n| AC1 | 1 |\n| AC2 | 3 |\n`;
  const spec1 = `## Acceptance-criteria mapping\n- AC1: x\n`;
  const result = checkCoverage({ criteriaCount: 2, totalPhases: 3, context, phaseSpecs: [{ phase: 1, text: spec1 }], upTo: 1 });
  assert.deepEqual(result, { ok: true });
});

test("a missing section is reported, and a malformed line never makes a failing input pass", () => {
  const noContext = checkCoverage({ criteriaCount: 1, totalPhases: 1, context: "# no mapping", phaseSpecs: [{ phase: 1, text: "## Acceptance-criteria mapping\n- AC1: x\n" }], upTo: 1 });
  assert.equal(noContext.ok, false);
  if (noContext.ok) return;
  assert.deepEqual(noContext.missingSection, ["context"]);

  const garbled = `## Acceptance-criteria mapping\n| AC | Phase |\n|---|---|\n| AC1 | first |\n`;
  const result = checkCoverage({ criteriaCount: 1, totalPhases: 1, context: garbled, phaseSpecs: [{ phase: 1, text: "# nothing" }], upTo: 1 });
  assert.equal(result.ok, false);
});
