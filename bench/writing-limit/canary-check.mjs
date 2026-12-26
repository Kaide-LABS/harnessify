// Does the canary notice what it is for? Reads sessions of the dry run (`run.mjs --dry` first) and swaps or damages them. Free.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { canary } from "./canary.mjs";
import { WORK } from "./tasks.mjs";

const read = (arm) => {
  const all = readFileSync(join(WORK, "dry-53", `run-split-1-${arm}`, "out.jsonl"), "utf8");
  return { all, ledger: JSON.parse(readFileSync(join(WORK, "dry-53/results", `run-split-1-${arm}.json`), "utf8")).ledger };
};
const judge = (arm, { all, ledger }) => canary(arm, all.split("\n").filter(Boolean).map((l) => JSON.parse(l)), all, ledger).ok;
const [S, L, LS] = ["S", "L", "LS"].map(read);
const cases = [
  ["S as S", judge("S", S), true], ["L as L", judge("L", L), true], ["LS as LS", judge("LS", LS), true],
  ["L as S", judge("S", L), false], ["S as L", judge("L", S), false], ["L as LS", judge("LS", L), false], ["LS as L", judge("L", LS), false],
  ["no ledger line", judge("L", { ...L, ledger: [] }), false], ["a line without a count", judge("L", { ...L, ledger: [{ ...L.ledger[0], counted: null }] }), false],
  ["the agent reads the texts of the limit", judge("L", { ...L, all: L.all.replace("done", "the size count did not run") }), true],
  ["a hook says that the count failed", judge("L", { ...L, all: L.all.replace(/"stdout":"\{\\"systemMessage\\":\\"/, '$&the size count did not run ') }), false],
  ["another version", judge("S", { ...S, all: S.all.replaceAll("2.1.358", "2.1.357") }), false], ["another model", judge("S", { ...S, all: S.all.replaceAll("claude-sonnet-5-6", "claude-sonnet-5-5") }), false],
  ["hidden checks seen", judge("S", { ...S, all: S.all.replace("done", "WL-HIDDEN") }), false],
];
for (const [name, got, wanted] of cases) console.log(`${got === wanted ? "ok " : "NOT"} ${name}: ${got ? "valid" : "refused"}`);
process.exitCode = cases.every(([, got, wanted]) => got === wanted) ? 0 : 1;
