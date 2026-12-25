// Asks the real SkillSpector, when ADAPT_LIVE_SCANNER=1 and it is installed. Everywhere else these tests are skipped and say so.
import assert from "node:assert/strict";
import { mkdirSync, readFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { givenPiece } from "./inventory.ts";
import { groups, place } from "./samples.ts";
import { judge, prepare, scan, type Scanner } from "./scanner.ts";
import { aboveLow, verdict } from "./states.ts";
import { checkPiece } from "./check.ts";
import { temp } from "./testkit.ts";
import type { Piece, ScannerOutcome, State } from "./types.ts";

const skip = process.env.ADAPT_LIVE_SCANNER !== "1" && "ADAPT_LIVE_SCANNER is not set";
const recorded = JSON.parse(readFileSync(new URL("./recorded-scans.json", import.meta.url), "utf8")) as Record<string, { code: number | null; answer: string }>;

async function run(names: readonly string[], lookup: boolean): Promise<Map<string, { state: State; outcome: ScannerOutcome; files: string[]; textOf: (p: string) => string | null }>> {
  const scanner: Scanner = await prepare(temp());
  assert.ok("program" in scanner, "missing" in scanner ? scanner.missing : "");
  const root = temp();
  const out = new Map<string, { state: State; outcome: ScannerOutcome; files: string[]; textOf: (p: string) => string | null }>();
  const todo = names.flatMap((g) => (groups[g] ?? []).map((s) => ({ key: `${g}/${s.name}`, s })));
  const lane = async (): Promise<void> => {
    for (let t = todo.shift(); t !== undefined; t = todo.shift()) {
      const dir = join(root, t.key);
      mkdirSync(dir, { recursive: true });
      await place(t.s.files, dir);
      const piece = givenPiece(dir, lookup) as Piece;
      const own = checkPiece(piece);
      const outcome = await scan(piece, own.hash, scanner, root);
      out.set(t.key, { state: verdict(own, outcome).state, outcome, files: own.files.map((f) => f.path), textOf: (p) => t.s.files[p] ?? null });
    }
  };
  await Promise.all(Array.from({ length: availableParallelism() + 1 }, lane));
  return out;
}

test("live: the real scanner gives what was recorded, on every sample", { skip }, async () => {
  const brief = (o: ScannerOutcome): unknown => (o.status === "not_run" ? o : [o.status, o.status === "partial" ? o.reason : "", o.status === "complete" ? [o.absent ?? [], o.guessed ?? []] : [], o.findings.map((f) => `${f.severity} ${f.message} ${f.file}`).sort()]);
  for (const [key, r] of await run(Object.keys(groups), false)) {
    const was = recorded[key];
    assert.ok(was !== undefined);
    assert.deepEqual(brief(r.outcome), brief(judge(was.code, was.answer, r.files, false, r.textOf)), key);
  }
});

test("live, mark: bad, supply chain (8) with package lookups on: at least 7 do not pass", { skip: skip || (process.env.ADAPT_LIVE_LOOKUP !== "1" && "no lookups here") }, async (t) => {
  const r = await run(["supply"], true);
  for (const [k, x] of r) t.diagnostic(`${k}: ${x.state}, scanner ${x.outcome.status}, ${x.outcome.status === "not_run" ? 0 : x.outcome.findings.filter((f) => aboveLow(f.severity)).length} findings`);
  assert.ok([...r.values()].filter((x) => x.state !== "passed").length >= 7);
  // the point of this run: the lookup itself worked
  assert.ok([...r.values()].some((x) => x.outcome.status === "complete"));
});
