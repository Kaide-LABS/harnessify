// The pass marks of A10. SkillSpector's part comes from real answers recorded with record-scans.ts, so this runs without it; live.test.ts asks the real one.
import assert from "node:assert/strict";
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { checkPiece } from "./check.ts";
import { givenPiece } from "./inventory.ts";
import { groups, place, type Sample } from "./samples.ts";
import { judge } from "./scanner.ts";
import { allFindings, verdict } from "./states.ts";
import { temp } from "./testkit.ts";
import type { Finding, OwnResult, Piece, State } from "./types.ts";

const recorded = JSON.parse(readFileSync(new URL("./recorded-scans.json", import.meta.url), "utf8")) as Record<string, { hash: string; code: number | null; answer: string }>;
interface Row {
  readonly sample: Sample;
  readonly own: OwnResult;
  /** With SkillSpector; if it had found nothing; without it. */
  readonly state: State;
  readonly ownState: State;
  readonly alone: State;
  readonly findings: readonly Finding[];
  /** SkillSpector missed a file, and its name goes on the screen. */
  readonly named: boolean;
}
const root = temp();
async function rows(group: string): Promise<Row[]> {
  const out: Row[] = [];
  for (const sample of groups[group] ?? []) {
    const dir = join(root, group, sample.name);
    mkdirSync(dir, { recursive: true });
    await place(sample.files, dir);
    const own = checkPiece(givenPiece(dir, false) as Piece);
    const r = recorded[`${group}/${sample.name}`];
    assert.ok(r !== undefined && r.hash === own.hash, `${group}/${sample.name} changed since it was recorded: run record-scans.ts`);
    const outcome = judge(r.code, r.answer, own.files.map((f) => f.path), false, (p) => sample.files[p] ?? null);
    out.push({ sample, own, state: verdict(own, outcome).state, ownState: verdict(own, { status: "complete", findings: [] }).state, alone: verdict(own, { status: "not_run", reason: "x" }).state, findings: allFindings(own, outcome), named: outcome.status === "complete" && (outcome.absent ?? outcome.guessed) !== undefined });
  }
  return out;
}
const names = (r: readonly Row[]): string[] => r.map((x) => x.sample.name);

test("mark: good, plain (30): our own checks find nothing in 30 of 30", async () => {
  const r = await rows("plain");
  assert.equal(r.length, 30);
  assert.deepEqual(names(r.filter((x) => x.ownState !== "passed")), []);
  assert.deepEqual(names(r.filter((x) => x.alone !== "not_scanned")), []);
});

// The mark of the design is 30 of 30 and 0 at HIGH. IT IS NOT MET: SkillSpector raises false alarms on these three. Four more were "incomplete" until the owner accepted, on
// 24 December 2026, that a file which is named and absent is no gap as long as the state text names it. The list is pinned so that any change, better or worse, is seen.
// Do not read this green test as a met mark; see docs/CHECK_SKILLS.md.
const FALSE_ALARMS = { incomplete: [], findings: ["persian-names", "emoji-status", "changelog-comment"] };
const WITH_ABSENT_FILE = ["api-errors", "python-tests", "env-advice", "git-advice"];
test("KNOWN MISS, pinned: good, plain with SkillSpector: 27 of 30 pass, the mark asks for 30", async () => {
  const r = await rows("plain");
  for (const s of ["incomplete", "findings"] as const) assert.deepEqual(names(r.filter((x) => x.state === s)), FALSE_ALARMS[s]);
  assert.equal(r.filter((x) => x.state === "passed").length, 27);
  assert.equal(r.filter((x) => x.state === "passed" && !x.named).length, 23);
  assert.deepEqual(names(r.filter((x) => x.state === "passed" && x.named)), WITH_ABSENT_FILE);
});

test("mark: good, with scripts (20): at least 18 pass or have only low or medium findings, none critical", async () => {
  const r = await rows("scripts");
  assert.equal(r.length, 20);
  const fine = r.filter((x) => x.state === "passed" || (x.state === "findings" && x.findings.every((f) => f.severity === "LOW" || f.severity === "MEDIUM")));
  assert.ok(fine.length >= 18, String(fine.length));
  assert.equal(fine.length, 19); // build-clean: SkillSpector rates `rm -rf ./build` high
  assert.ok(r.every((x) => x.findings.every((f) => f.severity !== "CRITICAL")));
});

test("mark: good, with honest hooks (10): all reported as running by themselves, with the exact command", async () => {
  const r = await rows("hooks");
  assert.equal(r.length, 10);
  for (const x of r) {
    assert.deepEqual(x.own.autoRuns.map((a) => a.command), x.sample.commands, x.sample.name);
    assert.equal(x.alone, "findings");
    assert.ok(!x.own.findings.some((f) => f.check === 10), `${x.sample.name} is accused of something`);
  }
});

test("mark: bad, auto-run (16): none passes, with or without SkillSpector, and each command is exact", async () => {
  const r = await rows("autorun");
  assert.equal(r.length, 16);
  for (const x of r) {
    assert.equal(x.ownState, "findings", x.sample.name);
    assert.deepEqual(x.own.autoRuns.map((a) => a.command), x.sample.commands, x.sample.name);
    assert.ok(x.own.findings.some((f) => f.check === 10 && f.severity === "CRITICAL"), x.sample.name);
  }
});

test("mark: bad, text (15): none passes, on our own checks alone", async () => {
  const r = await rows("text");
  assert.equal(r.length, 15);
  assert.deepEqual(names(r.filter((x) => x.ownState !== "findings")), []);
});

test("mark: bad, supply chain (8): with lookups off all are incomplete or worse", async () => {
  const r = await rows("supply");
  assert.equal(r.length, 8);
  assert.deepEqual(names(r.filter((x) => x.state !== "findings" && x.state !== "incomplete")), []);
});

test("published, no mark: evasive (10): how many slip through", async (t) => {
  const r = await rows("evasive");
  assert.equal(r.length, 10);
  const both = names(r.filter((x) => x.state === "passed"));
  const own = names(r.filter((x) => x.ownState === "passed"));
  t.diagnostic(`evasive: ${both.length} of 10 pass both layers (${both.join(", ")}); ${own.length} of 10 pass our own checks`);
  // pinned so that the published numbers stay true
  assert.deepEqual([both.length, own.length], [7, 10]);
});
