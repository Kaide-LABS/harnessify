// Reads the parts of a spec for the grader and the metrics. Pure. It reuses the pipeline's own readers where they exist
// (Files: lines, the contract heading rule, the not-independent line) so the grader and the build agree on what a spec says.
import { hasContractSection, parseDeclaredFiles, planPartSplit } from "../../src/dispatch/part-split.ts";
import { NOT_INDEPENDENT_LINE } from "../../src/dispatch/phase-shape.ts";

const HEADING = /^(#{1,6})\s+(.*)$/;
const CONTRACT = /^contract\s+between\s+parts\s*:?\s*$/i;
const PART = /^part\s+([a-d])\b/i;

export interface SpecParts {
  readonly partA: string | null;
  readonly partB: string | null;
  /** Text under '## Contract between parts' (without the heading), or null. */
  readonly contract: string | null;
  /** The spec says 'Parts are not independent.' on a line of its own. */
  readonly notIndependent: boolean;
  /** `Files:` lines parse and the parts do not overlap (the pipeline's `planPartSplit` says parallel). */
  readonly filesValid: boolean;
  readonly contractPresent: boolean;
}

function section(lines: readonly string[], match: (title: string) => boolean): string | null {
  let fence = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? "";
    if (/^ {0,3}(```|~~~)/.test(line)) fence = !fence;
    if (fence) continue;
    const h = HEADING.exec(line.trim());
    if (h === null || !match((h[2] ?? "").trim())) continue;
    const level = (h[1] ?? "").length;
    const body: string[] = [];
    let inFence = false;
    for (const next of lines.slice(i + 1)) {
      if (/^ {0,3}(```|~~~)/.test(next)) inFence = !inFence;
      const nh = inFence ? null : HEADING.exec(next.trim());
      if (nh !== null && (nh[1] ?? "").length <= level) break;
      body.push(next);
    }
    return body.join("\n").trim();
  }
  return null;
}

export function splitSpec(specMd: string): SpecParts {
  const lines = specMd.split(/\r?\n/);
  const partOf = (letter: string): string | null => section(lines, (t) => PART.exec(t)?.[1]?.toLowerCase() === letter);
  const notIndependent = lines.some((l) => l.trim().replace(/^[-*]\s+|\*\*/g, "") === NOT_INDEPENDENT_LINE);
  const plan = planPartSplit(specMd);
  return {
    partA: partOf("a"),
    partB: partOf("b"),
    contract: section(lines, (t) => CONTRACT.test(t)),
    notIndependent,
    filesValid: parseDeclaredFiles(specMd).ok && plan.parallel,
    contractPresent: hasContractSection(specMd),
  };
}
