// Reads a results.json written by bench/run.ts and prints the comparison against the three objectives.
//   node bench/report.ts <results.json>
import { readFile } from "node:fs/promises";
import { compareRuns, renderComparison } from "./lib/compare.ts";
import type { RunRow } from "./lib/types.ts";

const file = process.argv[2];
if (file === undefined) {
  process.stderr.write("usage: node bench/report.ts <results.json>\n");
  process.exit(2);
}
const parsed = JSON.parse(await readFile(file, "utf8")) as { rows?: RunRow[]; status?: { complete?: boolean; runs_done?: number; runs_planned?: number } };
if (!Array.isArray(parsed.rows)) {
  process.stderr.write("not a results.json from bench/run.ts\n");
  process.exit(2);
}
const c = compareRuns(parsed.rows);
const st = parsed.status;
const progress = st !== undefined && st.complete === false && typeof st.runs_done === "number" && typeof st.runs_planned === "number" ? { done: st.runs_done, planned: st.runs_planned } : undefined;
process.stdout.write(`${renderComparison(c, progress)}\n`);
process.exitCode = c.overall === "PASS" && c.erroredSequential + c.erroredSwarm === 0 && progress === undefined ? 0 : 1;
