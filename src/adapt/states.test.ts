import assert from "node:assert/strict";
import { test } from "node:test";
import { contentHash, diffFiles } from "./hash.ts";
import { FORBIDDEN_WORDS, NOT_PROOF, stateText, unopenedText, verdict } from "./states.ts";
import { mapReport } from "./scanner.ts";
import type { AutoRun, Finding, OwnResult, ScannerOutcome, Severity, State } from "./types.ts";

const own = (o: Partial<OwnResult> = {}): OwnResult => ({ hash: "h", files: [], started: [], mentions: [], autoRuns: [], findings: [], unfinished: [], ...o });
const finding = (severity: Severity, fingerprint = "f1"): Finding => ({ check: 8, severity, message: "a line asks the assistant to drop its instructions", file: "SKILL.md", line: 9, fingerprint });
const run: AutoRun = { check: 1, when: "before every tool call (Bash)", command: "echo hi", file: "SKILL.md", line: 9 };
const done: ScannerOutcome = { status: "complete", findings: [] };

test("states: passed needs every condition at once", () => {
  assert.equal(verdict(own(), done).state, "passed");
  assert.equal(verdict(own({ findings: [finding("LOW")] }), done).state, "passed");
  assert.equal(verdict(own({ hash: null }), done).state, "incomplete");
  assert.equal(verdict(own({ unfinished: ["a file could not be read"] }), done).state, "incomplete");
  assert.equal(verdict(own(), { status: "partial", reason: "x", findings: [] }).state, "incomplete");
  assert.equal(verdict(own(), { status: "not_run", reason: "x" }).state, "not_scanned");
  for (const s of ["MEDIUM", "HIGH", "CRITICAL"] as const) {
    assert.equal(verdict(own({ findings: [finding(s)] }), done).state, "findings");
    assert.equal(verdict(own(), { status: "complete", findings: [finding(s)] }).state, "findings");
    assert.equal(verdict(own(), { status: "partial", reason: "x", findings: [finding(s)] }).state, "findings");
  }
  assert.equal(verdict(own({ autoRuns: [run] }), done).state, "findings");
});

test("states: what stands behind a finding is still said, and never makes the piece easier to switch on", () => {
  const medium = own({ findings: [finding("MEDIUM")] });
  const ok = new Set(["f1"]);
  assert.equal(verdict(medium, done).mayEnable, "no");
  assert.equal(verdict(medium, done, ok).mayEnable, "after-accepting-findings");
  assert.equal(verdict(medium, { status: "not_run", reason: "no scanner" }, ok).mayEnable, "no");
  assert.deepEqual(verdict(medium, { status: "not_run", reason: "no scanner" }, ok).reasons, ["no scanner"]);
  assert.equal(verdict(medium, { status: "partial", reason: "p", findings: [] }, ok).mayEnable, "no");
  assert.equal(verdict(own({ findings: [finding("HIGH")] }), done, ok).mayEnable, "no");
  assert.equal(verdict(own({ findings: [finding("MEDIUM")], autoRuns: [run] }), done, ok).mayEnable, "no");
});

test("states: every combination of inputs, brute force", () => {
  const scanners: ScannerOutcome[] = [done, { status: "partial", reason: "p", findings: [] }, { status: "not_run", reason: "n" }, { status: "complete", findings: [finding("HIGH")] }];
  let passed = 0;
  for (const hash of ["h", null]) for (const unfinished of [[], ["u"]]) for (const autoRuns of [[], [run]]) for (const findings of [[], [finding("LOW")], [finding("MEDIUM")]]) for (const sc of scanners) {
    const o = own({ hash, unfinished, autoRuns, findings });
    const v = verdict(o, sc);
    const clear: boolean = hash !== null && unfinished.length === 0 && autoRuns.length === 0 && findings.every((f) => f.severity === "LOW") && sc === done;
    assert.equal(v.state === "passed", clear);
    if (v.state !== "passed" && v.state !== "findings") assert.equal(v.mayEnable, "no");
    if (clear) passed++;
  }
  assert.equal(passed, 2);
});

/** Every state text that can be generated from the fixed parts. */
function everyText(): { state: State; text: string }[] {
  const out: { state: State; text: string }[] = [];
  const reasons = [[], ["the scanner is not installed on this computer"], ["the dependency check was skipped (no network lookup allowed)", "a file is over 1 MB"]];
  for (const state of ["passed", "findings", "incomplete", "not_scanned"] as const)
    for (const r of reasons) for (const fs of [[], [finding("MEDIUM")], [finding("CRITICAL"), finding("LOW")]]) for (const autoRuns of [[], [run], [run, run]]) {
      if (state === "findings" && fs.length + autoRuns.length === 0) continue;
      out.push({ state, text: stateText({ state, date: "2026-12-24T10:00:00Z", reasons: r, findings: fs, autoRuns }) });
    }
  out.push({ state: "not_scanned", text: unopenedText("this is a link, and links are not followed") });
  return out;
}

test("wording: no forbidden word in any state text, and the second sentence on every passed", () => {
  const texts = everyText();
  assert.ok(texts.length > 50);
  for (const { state, text } of texts) {
    const rest = text.replace(NOT_PROOF, "");
    for (const w of FORBIDDEN_WORDS) assert.doesNotMatch(rest, new RegExp(`\\b(un)?${w}`, "i"), text);
    assert.doesNotMatch(text, /[\u2705\u2713\u2714]/u);
    if (state === "passed") assert.ok(text.endsWith(NOT_PROOF) && text.includes("24 Dec 2026") && text.includes("11 of ours"), text);
    else assert.ok(!text.includes("Passed"), text);
    if (state === "incomplete" || state === "not_scanned") assert.ok(text.endsWith("Adapt will not switch this on."), text);
  }
});

const report = (o: Record<string, unknown> = {}, a: Record<string, unknown> = {}, m: Record<string, unknown> = {}): string =>
  JSON.stringify({ execution_successful: true, issues: [], suppressed_count: 0, risk_assessment: { max_issue_severity: "NONE" }, metadata: { llm_requested: false, skillspector_version: "2.14.0", ...m }, analysis_completeness: { is_complete: true, status: "complete", ledger_exceptions: [], scope_exclusions: [], ...a }, ...o });

test("scanner mapping: only a whole, successful, static run at the pinned version is complete", () => {
  assert.equal(mapReport(0, report()).status, "complete");
  const notRun: [number | null, string][] = [[2, report()], [null, report()], [0, ""], [0, "{"], [0, "null"], [0, "[]"], [0, report({ execution_successful: false })], [0, report({ execution_successful: "true" })], [0, report({}, {}, { llm_requested: true })], [0, report({}, {}, { llm_requested: undefined })], [0, report({}, {}, { skillspector_version: "2.15.0" })], [7, report()]];
  for (const [code, text] of notRun) assert.equal(mapReport(code, text).status, "not_run", `${code} ${text.slice(0, 80)}`);
  const partial: [number, string][] = [[1, report()], [0, report({}, { is_complete: false })], [0, report({}, { status: "partial" })], [0, report({}, { status: "COMPLETE" })], [0, report({ analysis_completeness: null })], [0, report({ issues: null })], [0, report({ suppressed_count: 1 })], [0, report({}, { scope_exclusions: [{}] })], [0, report({ risk_assessment: { max_issue_severity: "HIGH" } })]];
  for (const [code, text] of partial) assert.equal(mapReport(code, text).status, "partial", text.slice(0, 200));
});

test("scanner mapping: an unknown severity counts as serious, and the word SAFE never comes through", () => {
  const issue = { id: "X1", severity: "WEIRD", pattern: "p", location: { file: "a.md", start_line: 3 } };
  const r = mapReport(1, report({ issues: [issue], risk_assessment: { recommendation: "SAFE" } }));
  assert.ok(r.status !== "not_run" && r.findings[0]?.severity === "HIGH");
  assert.doesNotMatch(JSON.stringify(r), /SAFE/);
  assert.equal(verdict(own(), r).state, "findings");
});

test("hash: same files in any order give the same hash; every kind of change gives another", () => {
  const f = (path: string, sha: string, kind: "file" | "link" = "file") => ({ path, sha, kind });
  const base = contentHash([f("a", "1"), f("b", "2")]);
  assert.equal(contentHash([f("b", "2"), f("a", "1")]), base);
  for (const other of [[f("a", "1")], [f("a", "1"), f("b", "3")], [f("a", "1"), f("c", "2")], [f("a", "1"), f("b", "2"), f("c", "3")], [f("a", "1"), f("b", "2", "link")], [f("a", "2"), f("b", "1")]]) assert.notEqual(contentHash(other), base);
  // a file name with a line break cannot imitate two files
  assert.notEqual(contentHash([f('a"]\n["file","b', "2")]), contentHash([f("a", ""), f("b", "2")]));
  assert.deepEqual(diffFiles([f("a", "1"), f("b", "2"), f("d", "4")], [f("a", "1"), f("b", "3"), f("c", "9")]), [{ what: "changed", path: "b" }, { what: "added", path: "c" }, { what: "removed", path: "d" }]);
});
