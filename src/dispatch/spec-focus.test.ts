// `build.parallel.partSpecFocus`: which lines of the spec a part's builder may skip. The builder keeps the shared sections, its own part, the contract, and every
// part's heading and `Files:` line; a spec this cannot read with certainty gives no focus at all.

import { test } from "node:test";
import assert from "node:assert/strict";
import { MIN_SKIPPED_LINES, specFocusFor, specFocusParagraph } from "./spec-focus.ts";

const body = (label: string, n = 14): string[] => Array.from({ length: n }, (_, i) => `${label} line ${String(i + 1)}`);

function spec(opts: { readonly parts?: string[]; readonly contract?: "own" | "inside-last-part" | "none"; readonly n?: number } = {}): string {
  const parts = opts.parts ?? ["A", "B"];
  const lines: string[] = ["# Phase 1", "", "Shared goal.", ""];
  parts.forEach((letter, i) => {
    lines.push(`## Part ${letter}`, `Files: src/${letter.toLowerCase()}.ts`, ...body(`Part ${letter}`, opts.n ?? 14), "");
    if (opts.contract === "inside-last-part" && i === parts.length - 1) lines.push("### Contract between parts", "- `export function shared`", "");
  });
  if (opts.contract !== "inside-last-part" && opts.contract !== "none") lines.push("## Contract between parts", "- `export function shared`", "");
  lines.push("## Acceptance", "- AC1");
  return lines.join("\n");
}

test("two parts: the builder of A may skip B's body, but not B's heading or Files line, not the shared sections, not its own part, not the contract", () => {
  const text = spec();
  const lines = text.split("\n");
  const focus = specFocusFor(text, "A");
  assert.ok(focus !== null);
  assert.equal(focus.totalLines, lines.length);
  assert.deepEqual(focus.otherParts, ["B"]);
  const skipped = new Set(focus.skipped.flatMap((r) => Array.from({ length: r.to - r.from + 1 }, (_, i) => r.from + i)));
  for (const [i, line] of lines.entries()) {
    const n = i + 1;
    if (line.startsWith("Part B line") || (line === "" && (lines[i - 1] ?? "").startsWith("Part B line"))) assert.ok(skipped.has(n), `B's body line ${String(n)} is skippable`);
    else assert.ok(!skipped.has(n), `line ${String(n)} (${line}) stays readable`);
  }
  assert.ok(focus.skippedBytes > 0 && focus.skippedBytes < focus.totalBytes);
});

test("three parts: a builder skips the bodies of the other two, in separate ranges", () => {
  const text = spec({ parts: ["A", "B", "C"] });
  const focus = specFocusFor(text, "B");
  assert.ok(focus !== null);
  assert.deepEqual(focus.otherParts, ["A", "C"]);
  assert.equal(focus.skipped.length, 2);
  const paragraph = specFocusParagraph("B", focus);
  assert.match(paragraph, /the body of Parts A, C/);
  assert.match(paragraph, /You must still list the spec's own path in artifacts_read/);
  assert.match(paragraph, /put that gap in your hand-over record's open_questions/);
});

test("a contract written inside the last part is never hidden from another part's builder, and neither is the builder's own section", () => {
  const text = spec({ contract: "inside-last-part" });
  const lines = text.split("\n");
  const focus = specFocusFor(text, "A");
  assert.ok(focus !== null);
  const skipped = new Set(focus.skipped.flatMap((r) => Array.from({ length: r.to - r.from + 1 }, (_, i) => r.from + i)));
  const contractAt = lines.findIndex((l) => l.startsWith("### Contract between parts")) + 1;
  assert.ok(!skipped.has(contractAt) && !skipped.has(contractAt + 1));
});

test("no focus when the spec cannot be read with certainty: no contract, a repeated part, an unknown part, no other part, or too little to skip", () => {
  assert.equal(specFocusFor(spec({ contract: "none" }), "A"), null);
  assert.equal(specFocusFor(`${spec()}\n## Part B\nagain\n`, "A"), null);
  assert.equal(specFocusFor(spec(), "C"), null);
  assert.equal(specFocusFor(spec({ parts: ["A"] }), "A"), null);
  assert.equal(specFocusFor(spec({ n: MIN_SKIPPED_LINES - 3 }), "A"), null, "a part body this short is not worth a paragraph");
  assert.ok(specFocusFor(spec({ n: MIN_SKIPPED_LINES + 2 }), "A") !== null);
  assert.equal(specFocusFor(`${spec()}\n## Contract between parts\n- again\n`, "A"), null, "two contract sections are ambiguous");
});
