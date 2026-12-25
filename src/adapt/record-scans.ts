// Records the real answers of SkillSpector to every sample, so that the marks of A10 can be tested on computers without it. Run by hand after a change of samples or version:
//   node --no-warnings src/adapt/record-scans.ts
// The answers are cut down to the fields that scanner.ts reads. Package lookups are off.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { availableParallelism, tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { contentHash } from "./hash.ts";
import { givenPiece } from "./inventory.ts";
import { prepare, scanRaw } from "./scanner.ts";
import { groups, place } from "./samples.ts";
import { readTree } from "./tree.ts";
import type { Piece } from "./types.ts";

type Obj = Record<string, unknown>;
const pick = (o: unknown, keys: readonly string[]): Obj => Object.fromEntries(keys.filter((k) => o !== null && typeof o === "object" && k in o).map((k) => [k, (o as Obj)[k]]));
function trim(text: string): string {
  const r = JSON.parse(text) as Obj;
  const c = r.analysis_completeness as Obj;
  const issues = (r.issues as Obj[]).map((i) => ({ ...pick(i, ["id", "severity", "pattern"]), location: pick(i.location, ["file", "start_line"]) }));
  const gaps = (c.ledger_exceptions as Obj[]).map((g) => pick(g, ["reason_code", "path", "start_line"]));
  return JSON.stringify({ ...pick(r, ["execution_successful", "suppressed_count"]), risk_assessment: pick(r.risk_assessment, ["max_issue_severity"]), metadata: pick(r.metadata, ["skillspector_version", "llm_requested"]), issues, analysis_completeness: { ...pick(c, ["is_complete", "status", "scope_exclusions"]), ledger_exceptions: gaps } });
}

const scanner = await prepare(tmpdir() + "/none");
if ("missing" in scanner) throw new Error(scanner.missing);
const root = mkdtempSync(join(tmpdir(), "adapt-record-"));
const out: Record<string, { hash: string; code: number | null; answer: string }> = {};
const todo = Object.entries(groups).flatMap(([g, list]) => list.map((s) => ({ key: `${g}/${s.name}`, s })));
const started = Date.now();
const lane = async (): Promise<void> => {
  for (let t = todo.shift(); t !== undefined; t = todo.shift()) {
    const dir = join(root, t.key);
    mkdirSync(dir, { recursive: true });
    await place(t.s.files, dir);
    const piece = givenPiece(dir, false) as Piece;
    const tree = readTree(piece);
    const a = await scanRaw(piece, tree, scanner.program, root, 60_000);
    out[t.key] = { hash: contentHash(tree.files), code: a.code, answer: trim(a.out) };
  }
};
await Promise.all(Array.from({ length: availableParallelism() * 2 }, lane));
rmSync(root, { recursive: true, force: true });
writeFileSync(fileURLToPath(new URL("./recorded-scans.json", import.meta.url)), `${JSON.stringify(Object.fromEntries(Object.entries(out).sort(([a], [b]) => (a < b ? -1 : 1))), null, 1)}\n`);
console.log(`${Object.keys(out).length} answers recorded in ${Math.round((Date.now() - started) / 1000)} s`);
