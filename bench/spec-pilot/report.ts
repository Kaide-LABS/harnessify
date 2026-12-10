import type { PilotResult } from "./pilot.ts";
import { renderScore } from "./m7.ts";

/** The text a person reads. The first lines say what kind of run it was, so a fake run can never be mistaken for evidence. */
export function renderPilot(r: PilotResult, mode: "fake" | "real", profile: string, repeats: number, seats: number): string {
  const c = r.controls;
  const failed = r.rows.filter((x) => x.failure !== undefined);
  const lines: string[] = [
    mode === "fake" ? `# Spec pilot, slice A, FAKE mode (profile ${profile})` : "# Spec pilot, slice A, real providers",
    "",
    mode === "fake"
      ? "FAKE MODE: the pipeline ran up to the spec gate but no model was called; the specs and the readers are scripted. This shows the plumbing works. It says NOTHING about whether today's specs have seam gaps."
      : "Real providers. Specs are blind-graded by two cold readers; read the gap column with the limits in docs/osa/SPEC-PILOT-SLICE-A.md.",
    ...(r.rows.length < r.planned ? [`UNFINISHED: ${String(r.rows.length)} of ${String(r.planned)} specs are done. This file was saved part way; read no line below as final.`, ""] : []),
    ...(failed.length > 0 ? [`FAILED SPECS: ${String(failed.length)} of ${String(r.rows.length)} could not be generated. They count as NOT graded, never as "no gap", so G0 stays NO DATA unless the rest already decide it.`, ""] : []),
    `Repeats per task: ${String(repeats)}. Seats per provider: ${String(seats)}${mode === "fake" ? " (recorded only: the fake path has no provider pool)" : ""}.`,
    "",
    `## Grader controls: ${c.pass ? "PASS" : "FAIL (all grades below are void)"}`,
    `Planted gaps found ${String(c.gapsFound)} of ${String(c.planted)}; clean specs flagged ${String(c.falseAlarms)} of ${String(c.clean)} (allowed: 1).`,
    "",
    "## Specs",
    "| task | repeat | gap | not independent | contract | bytes | tokens | sha |",
    "|---|---|---|---|---|---|---|---|",
    ...r.rows.map((x) => `| ${x.record.task} | ${String(x.record.repeat + 1)} | ${x.failure !== undefined ? "FAILED, not graded" : x.record.gap === null ? "not graded" : x.record.gap ? "GAP" : "none"} | ${x.record.declaredNotIndependent === null ? "?" : x.record.declaredNotIndependent ? "yes" : "no"} | ${x.grade.sheetTotal === 0 ? "?" : `${String(x.grade.sheetNamed)}/${String(x.grade.sheetTotal)} sheet items named`} | ${String(x.record.bytes ?? "?")} | ${String(x.record.tokens ?? "?")} | ${x.specSha} |`),
    "",
    ...(failed.length > 0 ? ["", "## Failed specs", ...failed.map((x) => `- ${x.record.task} repeat ${String(x.record.repeat + 1)}: ${x.failure ?? ""}`)] : []),
    "",
    "## Lines",
    "```",
    renderScore(r.score),
    "```",
  ];
  return `${lines.join("\n")}\n`;
}
