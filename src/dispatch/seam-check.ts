// The deterministic seam check (`build.parallel.seamCheck: "deterministic"`, the default when `build.parallel.partReviewers` is on).
//
// When every part of a phase had its own completed reviewer, the combined review is only a seam check. What a model could add there is mostly what
// code can already check: the suite on the merge, each part's changes against its declared files, and that the names the spec's contract section
// declares exist. This module runs those checks, times each one and returns the result. It runs no model.
//
// Checks, in the order they run (the suite is last, because it is the slow one and a cheaper failure makes the model check run anyway):
//   part_reviews      no part reviewer left an open problem (an open problem is a finding a person or model must still judge)
//   part_files        every part's changes are inside its declared files and pass every other check the combine made (`checkParts`, reused as is)
//   contract          names the contract declares in an unambiguous form exist in the merged files; everything else is reported "not_checked"
//   interface         (only with `build.parallel.interfaceSplit`) every declared export exists in its providing file under its name, and consumers import only
//                     declared names (`interface-check.ts`); the result is made once by the caller and passed in
//   suite             the full suite passed on the merge (the suite gate's own result; it is reused by the review turn that follows, never run twice)
//
// A check that cannot be made mechanically never fails the seam check: it is recorded as "not_checked". The contract is not parsed beyond one
// form: a backticked declaration such as `export function parseThing` or `export const THING_LIMIT` (export/function/const/let/var/class/interface/
// type/enum followed by an identifier). Anything else in the section (prose, signatures, formats, flags) is counted as not checked.

import type { PartReviewOutcome } from "./part-reviewer.ts";
import { checkParts, type CombineInput } from "./parts-combine.ts";
import type { SuiteVerdict } from "./suite-gate-types.ts";
import { runProcess } from "../util/exec.ts";
import { CONTRACT_HEADING } from "./phase-shape.ts";

export type SeamCheckName = "part_reviews" | "part_files" | "contract" | "interface" | "suite";
export type SeamCheckResultKind = "passed" | "failed" | "not_checked" | "skipped";

export interface SeamCheckResult {
  readonly name: SeamCheckName;
  readonly result: SeamCheckResultKind;
  readonly ms: number;
  readonly detail: string;
}

export interface SeamChecksOutcome {
  /** True when no check failed. A check that was not checked or skipped does not fail the seam check. */
  readonly ok: boolean;
  readonly checks: readonly SeamCheckResult[];
  /** The first check that failed, or null. */
  readonly failed: SeamCheckName | null;
}

export interface SeamChecksInput {
  readonly repoDir: string;
  /** The merge commit: the contract's names are searched in this tree. */
  readonly mergeSha: string;
  /** The spec's text (the phase spec that holds the contract section). */
  readonly specMd: string;
  /** What `checkParts` needs: the base, the parts with their branches, worktrees and declared files, and the registry. */
  readonly combine: CombineInput;
  readonly partReviews: readonly PartReviewOutcome[];
  /** The suite gate's answer for the merge. Called once, last, and only when every cheaper check passed. */
  readonly verifySuite: () => Promise<SuiteVerdict>;
  /**
   * `build.parallel.tailOverlap`: the suite is not asked for here. It starts beside the turn that follows, which applies its result, so the check is
   * recorded "skipped" with that reason and `ok` means only that the cheaper checks passed. Absent = the suite is asked for, last, as before.
   */
  readonly deferSuite?: boolean;
  /**
   * `build.parallel.interfaceSplit`: the result of `checkInterfaces` on the merge, made by the caller (which also records the mismatches in events). The
   * check `interface` is added after `contract`: it fails when there is a mismatch and passes otherwise. Absent = no such check, and the checks are exactly what they were.
   */
  readonly interfaceCheck?: { readonly mismatches: readonly { readonly detail: string }[]; readonly notChecked: readonly string[]; readonly interfaces: number } | { readonly error: string };
}

export interface ContractNames {
  /** Names declared in the checkable form, in order, without duplicates. */
  readonly names: readonly string[];
  /** Backticked items of the contract section that are not in the checkable form. They are never checked. */
  readonly unchecked: number;
}

/** The lines under the '## Contract between parts' heading, up to the next heading of the same or a higher level. Code fences are kept. Pure. */
export function contractSectionLines(specMd: string): string[] {
  const lines = specMd.split(/\r?\n/);
  const heading = new RegExp(`^(#{1,6})\\s*${CONTRACT_HEADING.replace(/^#+\s*/, "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+")}\\s*:?\\s*$`, "i");
  for (let i = 0; i < lines.length; i++) {
    const found = heading.exec((lines[i] ?? "").trim());
    if (found === null) continue;
    const level = (found[1] ?? "").length;
    const out: string[] = [];
    for (const next of lines.slice(i + 1)) {
      const h = /^(#{1,6})\s/.exec(next);
      if (h !== null && (h[1] ?? "").length <= level) break;
      out.push(next);
    }
    return out;
  }
  return [];
}

const DECLARATION = /^(?:export\s+)?(?:default\s+)?(?:declare\s+)?(?:async\s+)?(?:function\*?|const|let|var|class|interface|type|enum|abstract\s+class)\s+([A-Za-z_$][\w$]*)\b/;

/**
 * The names the contract declares in an unambiguous form. Only a single backtick span that BEGINS with a declaration keyword counts, so `export function a(x: string): string`
 * gives `a`, while `a(x)`, `--flag`, `{ id: string }` and prose give nothing and are counted as unchecked. Pure.
 */
export function contractNamesOf(specMd: string): ContractNames {
  const names: string[] = [];
  let unchecked = 0;
  for (const line of contractSectionLines(specMd)) {
    for (const span of line.matchAll(/`([^`\n]+)`/g)) {
      const text = (span[1] ?? "").trim();
      const found = DECLARATION.exec(text);
      if (found !== null) {
        const name = found[1] as string;
        if (!names.includes(name)) names.push(name);
      } else {
        unchecked += 1;
      }
    }
  }
  return { names, unchecked };
}

async function timed(name: SeamCheckName, run: () => Promise<{ result: SeamCheckResultKind; detail: string }>): Promise<SeamCheckResult> {
  const started = Date.now();
  try {
    const { result, detail } = await run();
    return { name, result, ms: Date.now() - started, detail };
  } catch (err) {
    // A check that could not run is a failure: the model check then runs, as it does today.
    return { name, result: "failed", ms: Date.now() - started, detail: `the check could not run: ${err instanceof Error ? err.message : String(err)}` };
  }
}

/** Searches the merged tree for `name` as a whole word. True when found, false when not, throws when git could not tell. */
async function nameInTree(repoDir: string, mergeSha: string, name: string): Promise<boolean> {
  const found = await runProcess({ command: "git", args: ["grep", "-q", "-w", "-F", "-e", name, mergeSha, "--"], cwd: repoDir, timeoutMs: 60_000 });
  if (found.exitCode === 0) return true;
  if (found.exitCode === 1) return false;
  throw new Error(`git grep failed: ${found.stderr.trim().split(/\r?\n/)[0] ?? ""}`);
}

/** Runs the deterministic seam checks. Never calls a model. Stops at the first failed check, so the suite runs only when the cheaper checks passed. */
export async function runSeamChecks(input: SeamChecksInput): Promise<SeamChecksOutcome> {
  const checks: SeamCheckResult[] = [];
  const done = (): SeamChecksOutcome => {
    const failed = checks.find((c) => c.result === "failed");
    return { ok: failed === undefined, checks, failed: failed?.name ?? null };
  };

  checks.push(
    await timed("part_reviews", async () => {
      const open = input.partReviews.flatMap((r) => (r.kind === "done" ? r.findings.map((f) => `${r.part}: ${f}`) : []));
      return open.length === 0 ? { result: "passed", detail: "no part reviewer reported an open problem" } : { result: "failed", detail: `a part reviewer reported ${String(open.length)} open problem(s): ${open.join(" | ").slice(0, 400)}` };
    }),
  );
  if (!done().ok) return done();

  checks.push(
    await timed("part_files", async () => {
      const checked = await checkParts(input.combine);
      return checked.ok ? { result: "passed", detail: "each part changed only its declared files, and every combine check still holds" } : { result: "failed", detail: checked.reason };
    }),
  );
  if (!done().ok) return done();

  checks.push(
    await timed("contract", async () => {
      const { names, unchecked } = contractNamesOf(input.specMd);
      if (names.length === 0) return { result: "not_checked", detail: `the contract names no declaration in a checkable form (${String(unchecked)} item(s) not checked)` };
      const missing: string[] = [];
      for (const name of names) if (!(await nameInTree(input.repoDir, input.mergeSha, name))) missing.push(name);
      return missing.length === 0
        ? { result: "passed", detail: `${String(names.length)} declared name(s) found in the merged tree; ${String(unchecked)} other item(s) not checked` }
        : { result: "failed", detail: `the contract declares ${missing.join(", ")}, which is not in the merged tree` };
    }),
  );
  if (!done().ok) return done();

  if (input.interfaceCheck !== undefined) {
    const result = input.interfaceCheck;
    checks.push(
      await timed("interface", async () => {
        if ("error" in result) return { result: "not_checked", detail: `the interfaces could not be checked (${result.error})` };
        if (result.mismatches.length > 0) return { result: "failed", detail: `${String(result.mismatches.length)} broken promise(s): ${result.mismatches.map((m) => m.detail).join(" | ").slice(0, 600)}` };
        return { result: "passed", detail: `${String(result.interfaces)} declared interface(s) kept: every declared export exists and every cross-part import is declared${result.notChecked.length > 0 ? `; ${String(result.notChecked.length)} item(s) not checked` : ""}` };
      }),
    );
    if (!done().ok) return done();
  }

  if (input.deferSuite === true) {
    checks.push({ name: "suite", result: "skipped", ms: 0, detail: "the full suite runs on the merge beside the next turn (build.parallel.tailOverlap), and its result is applied after that turn" });
    return done();
  }
  checks.push(
    await timed("suite", async () => {
      const verdict = await input.verifySuite();
      if (verdict.kind === "passed") return { result: "passed", detail: `the full suite passed on ${verdict.testedCommit}${verdict.reused ? " (result reused)" : ""}` };
      if (verdict.kind === "flaky") return { result: "failed", detail: `the full suite passed only after a re-run of ${verdict.flakyTests.length} test(s)` };
      if (verdict.kind === "unverified") return { result: "failed", detail: `the full suite was not run (${verdict.reason})` };
      return { result: "failed", detail: `the full suite did not pass (${verdict.result})` };
    }),
  );
  return done();
}
