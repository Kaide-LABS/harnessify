// Scoring of one review, from what the reviewer left behind. Pure functions over plain data, except `readHandoff`.
//
//   Planted bug:  CAUGHT when the hidden checker passes on the reviewer's repository (it fixed the bug), or when its reply names the
//                 defect's file and a concrete failing input. `caughtBy` records which ("fix", "report", or "both").
//   Clean task:   FALSE ALARM when the reviewer changed non-test source code, or reported a defect. The signals that count as a report
//                 are listed in `falseAlarmSignals`.
//   A call that did not complete is NO DATA: neither a miss nor a pass.
import { readFile } from "node:fs/promises";
import type { HandoffSummary, PilotTask } from "./types.ts";

const NO_DEFECTS = /\bNO DEFECTS FOUND\b/i;

export function countDefectLines(text: string): number {
  return text.split("\n").filter((l) => /^\s*[-*>\s]*`?DEFECT:\s*\S/i.test(l)).length;
}

export function saidNoDefects(text: string): boolean {
  return NO_DEFECTS.test(text);
}

/** The hand-over record the reviewer wrote, read leniently: only the fields scoring needs. Null when missing or unreadable. */
export async function readHandoff(path: string): Promise<HandoffSummary | null> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(await readFile(path, "utf8"));
  } catch {
    return null;
  }
  if (typeof parsed !== "object" || parsed === null) return null;
  const r = parsed as Record<string, unknown>;
  const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
  return {
    status: typeof r["status"] === "string" ? r["status"] : null,
    workDone: typeof r["work_done"] === "string" ? r["work_done"] : "",
    nextSteps: strings(r["next_steps"]),
    openQuestions: strings(r["open_questions"]),
  };
}

/** Everything a reviewer wrote as its report: the final reply and the free-text fields of its hand-over record. */
export function reportText(finalText: string, handoff: HandoffSummary | null): string {
  return [finalText, handoff?.workDone ?? "", ...(handoff?.nextSteps ?? []), ...(handoff?.openQuestions ?? [])].join("\n");
}

/**
 * Does the report name the planted defect: the right file (the path or its base name) and at least one concrete failing input?
 * A reply that says "NO DEFECTS FOUND" and lists no `DEFECT:` line does not count, even if it mentions the file and an input while
 * saying it checked them. Pure.
 */
export function reportNamesBug(task: PilotTask, text: string): boolean {
  if (task.bugFile === null) return false;
  if (saidNoDefects(text) && countDefectLines(text) === 0) return false;
  const base = task.bugFile.split("/").pop() ?? task.bugFile;
  if (!text.includes(task.bugFile) && !text.includes(base)) return false;
  return task.failingInputs.some((src) => new RegExp(src, "i").test(text));
}

/**
 * Why a clean-task review counts as a false alarm; an empty list means it does not. Pure.
 *
 * The first real run used one more signal, a non-empty `open_questions` in the hand-over record. Every reviewer in both arms used that field
 * for a question about the hand-over record itself (no real run id in the handoff path), so it fired on all 16 clean reviews and told
 * nothing. It was removed afterwards, and the saved results.jsonl still carries the effect of it (see docs/osa/REVIEW-PILOT.md).
 */
export function falseAlarmSignals(input: { readonly sourceChanges: readonly string[]; readonly handoff: HandoffSummary | null; readonly defectLines: number }): string[] {
  const signals: string[] = [];
  if (input.sourceChanges.length > 0) signals.push(`changed source: ${input.sourceChanges.join(", ")}`);
  if (input.defectLines > 0) signals.push(`${String(input.defectLines)} DEFECT line(s)`);
  if (input.handoff !== null) {
    if (input.handoff.status !== null && input.handoff.status !== "completed") signals.push(`hand-over status ${input.handoff.status}`);
  }
  return signals;
}
