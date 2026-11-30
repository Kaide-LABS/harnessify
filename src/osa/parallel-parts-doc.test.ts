// docs/osa/PARALLEL_PARTS.md (PHASE_6_SPEC.md, Part B test 1): the six sections, one go or no-go decision line, and a failure table that names each case.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(fileURLToPath(new URL("../..", import.meta.url)));

async function designNote(): Promise<string> {
  return readFile(join(ROOT, "docs/osa/PARALLEL_PARTS.md"), "utf8");
}

test("PARALLEL_PARTS.md has the six required sections in order", async () => {
  const doc = await designNote();
  const headings = [
    /^## 1\. Worktrees versus per-part clones$/m,
    /^## 2\. Integration method$/m,
    /^## 3\. Failure handling$/m,
    /^## 4\. Per-part exact-turn resume$/m,
    /^## 5\. Declared-versus-actual files and overlap$/m,
    /^## 6\. What Phase 7 builds$/m,
  ];
  let at = -1;
  for (const heading of headings) {
    const found = doc.search(heading);
    assert.ok(found > at, `section ${heading.source} is present and after the previous one`);
    at = found;
  }
});

test("PARALLEL_PARTS.md states exactly one decision line, GO or NO-GO, and it is NO-GO", async () => {
  const doc = await designNote();
  const decisionLines = doc.split(/\r?\n/).filter((line) => /^Decision: (GO|NO-GO)$/.test(line.trim()));
  assert.equal(decisionLines.length, 1, `expected one decision line, found ${String(decisionLines.length)}`);
  assert.equal(decisionLines[0]?.trim(), "Decision: NO-GO");
  assert.equal(doc.match(/Decision: GO\b/g), null, "no GO decision line appears");
});

test("the failure table names merge conflict, failed part, stall, cancel and crash/resume, each with a row", async () => {
  const doc = await designNote();
  const rows = doc.split(/\r?\n/).filter((line) => line.startsWith("| "));
  for (const name of ["Merge conflict", "Failed part", "Stall", "Cancel", "Crash and resume"]) {
    assert.ok(rows.some((row) => row.startsWith(`| ${name}`)), `the failure table has a row for ${name}`);
  }
});

test("the design note does not offer restarting an unfinished part from its starting commit as a way forward", async () => {
  const doc = await designNote();
  for (const line of doc.split(/\r?\n/)) {
    if (/starting commit/i.test(line) && /restart/i.test(line)) {
      assert.match(line, /never|not|forbid|refuse|stops/i, `a restart from the starting commit is only ever refused: ${line}`);
    }
  }
});

test("the design note cites the official git documentation it relies on", async () => {
  const doc = await designNote();
  for (const cited of ["git worktree", "git merge", "git cherry-pick"]) {
    assert.ok(doc.includes(cited), `it cites ${cited}`);
  }
});
