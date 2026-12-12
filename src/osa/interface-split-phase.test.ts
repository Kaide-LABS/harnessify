// A phase built in parts with `build.parallel.interfaceSplit`: after the combine, the merged code is checked against the interfaces the spec wrote down. Real git
// worktrees and a real combine, as in seam-check-deterministic.test.ts; the parts run, the suite gate and the review turn are fakes. Covered: promises kept (two
// parts, a chain of three), a renamed export (the event, the failed seam check, the review turn told, the repair, the count of repair turns), a repair that does not
// work, a consumer that imports a name nobody declared, the check on every review path, a kill and a resume, a cancel, and the setting false changing nothing.
// Each fake builder writes its own text (the part's letter is in every file), so no two parts ever commit identical content.

import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { ExitCode } from "../domain/errors.ts";
import { writeHandoffRecord, type HandoffRecord } from "../domain/relay.ts";
import { RunConfig } from "../domain/run.ts";
import { partName, type PartLetter } from "../dispatch/parts-index.ts";
import type { PartOutcome, PartsRunInput, PartsRunResult } from "../dispatch/parts-swarm.ts";
import type { PartReviewOutcome } from "../dispatch/part-reviewer.ts";
import type { TurnAttemptSummary } from "../dispatch/run-loop.ts";
import type { SeamCheck } from "../dispatch/prompt.ts";
import { createPartWorktree } from "../verify/worktree.ts";
import { runCancelScope } from "../util/exec.ts";
import { sha256Bytes, sha256String } from "../util/hash.ts";
import { handoffPath } from "../util/paths.ts";
import type { PhaseSuiteGate, SuiteVerdict } from "../dispatch/suite-gate-types.ts";
import { MemoryEventSink } from "./events.ts";
import { runParallelPhase, type ParallelPhaseDeps, type ParallelPhaseInput } from "./parallel-phase.ts";

const OSA_RUN = "6f1c2d3e-4a5b-4c6d-8e7f-901a2b3c4d5e";
const REVIEW_RUN = "1a2b3c4d-5e6f-4a1b-8c2d-3e4f5a6b7c8d";
const SPEC = "runs/6f1c2d3e-4a5b-4c6d-8e7f-901a2b3c4d5e/spec/PHASE_1_SPEC.md";
const GIT_TIMEOUT = 120_000;
const FIXTURES = join(dirname(fileURLToPath(import.meta.url)), "interface-split-fixtures");
const fixture = (name: string): string => readFileSync(join(FIXTURES, `${name}.md`), "utf8").replace(/\r\n/g, "\n");

function git(cwd: string, ...args: string[]): string {
  return execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@example.com", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@example.com" }, timeout: GIT_TIMEOUT }).trim();
}

const TEMPLATE = RunConfig.parse({
  run_id: REVIEW_RUN,
  repo_dir: "/template/unused",
  executor_providers: ["codex-cli", "claude-code"],
  turn_timeout_ms: 60_000,
  phase: 1,
  spec_path: SPEC,
  baby_prd_path: "runs/x/baby-prd.md",
  context_path: "runs/x/spec/context.md",
});

type Files = Record<string, string>;

/** What each scenario's parts declare: the parts of the fixture's spec. */
const TWO = { spec: "complete-2", parts: [{ letter: "A", files: ["src/store.js", "test/store.test.js"] }, { letter: "B", files: ["src/cli.js", "test/cli.test.js"] }] } as const;
const THREE = {
  spec: "complete-3-chain",
  parts: [
    { letter: "A", files: ["src/store.js", "test/store.test.js"] },
    { letter: "B", files: ["src/service.js", "test/service.test.js"] },
    { letter: "C", files: ["src/cli.js", "test/cli.test.js"] },
  ],
} as const;
type Scenario = { readonly spec: string; readonly parts: readonly { readonly letter: PartLetter; readonly files: readonly string[] }[] };

/** The files each part's fake builder commits when it keeps every promise of the fixture. */
function kept(letter: PartLetter, scenario: Scenario): Files {
  const own = (path: string, body: string): [string, string] => [path, `// part ${letter}: ${path}\n${body}`];
  if (scenario === (TWO as Scenario)) {
    return letter === "A"
      ? Object.fromEntries([
          own("src/store.js", "export class CorruptNotesError extends Error {}\nexport async function load(filePath) { return []; }\nexport async function save(filePath, data) {}\nexport function addNote(data, text) { return { ...data, id: 1 }; }\n"),
          own("test/store.test.js", "import { load } from '../src/store.js';\nload('x');\n"),
        ])
      : Object.fromEntries([
          own("src/cli.js", "import { load, save, addNote, CorruptNotesError } from './store.js';\nexport const main = () => [load, save, addNote, CorruptNotesError];\n"),
          own("test/cli.test.js", "import { main } from '../src/cli.js';\nmain();\n"),
        ]);
  }
  if (letter === "A") {
    return Object.fromEntries([
      own("src/store.js", "export async function load(filePath) { return []; }\nexport async function save(filePath, data) {}\n"),
      own("test/store.test.js", "import { load } from '../src/store.js';\nload('x');\n"),
    ]);
  }
  if (letter === "B") {
    return Object.fromEntries([
      own("src/service.js", "import { load, save } from './store.js';\nexport async function addText(filePath, text) { await load(filePath); await save(filePath, [text]); return { id: 1 }; }\nexport async function listAll(filePath) { return load(filePath); }\n"),
      own("test/service.test.js", "import { addText } from '../src/service.js';\naddText('x', 'y');\n"),
    ]);
  }
  return Object.fromEntries([
    own("src/cli.js", "import { addText, listAll } from './service.js';\nexport const main = () => [addText, listAll];\n"),
    own("test/cli.test.js", "import { main } from '../src/cli.js';\nmain();\n"),
  ]);
}

interface Harness {
  readonly repo: string;
  readonly root: string;
  readonly base: string;
  readonly scenario: Scenario;
  readonly worktrees: Partial<Record<PartLetter, { readonly path: string; readonly branch: string }>>;
}

async function harness(t: { after: (fn: () => Promise<void>) => void }, scenario: Scenario): Promise<Harness> {
  const repo = await mkdtemp(join(tmpdir(), "osa-is-repo-"));
  const root = await mkdtemp(join(tmpdir(), "osa-is-root-"));
  t.after(async () => {
    await rm(repo, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    await rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  });
  git(repo, "init", "-q", "-b", "main");
  await writeFile(join(repo, "README.md"), "# fixture\n", "utf8");
  git(repo, "add", "README.md");
  git(repo, "commit", "-q", "-m", "base");
  const base = git(repo, "rev-parse", "HEAD");
  const worktrees: Harness["worktrees"] = {};
  for (const part of scenario.parts) {
    const created = await createPartWorktree({ repoDir: repo, root: join(root, "wt"), runId: OSA_RUN, part: partName(1, part.letter).toLowerCase(), baseSha: base });
    if (!created.created) throw new Error(`the test worktree was not created: ${created.reason}`);
    worktrees[part.letter] = { path: created.path, branch: created.branch };
  }
  return { repo, root, base, scenario, worktrees };
}

/** The fake builder of one part: commits `files` in its worktree and writes its own hand-over record. */
async function buildPart(h: Harness, letter: PartLetter, phaseRunId: string, files: Files): Promise<void> {
  const wt = (h.worktrees[letter] as { path: string; branch: string }).path;
  const paths = Object.keys(files);
  for (const path of paths) {
    await mkdir(dirname(join(wt, path)), { recursive: true });
    await writeFile(join(wt, path), files[path] as string, "utf8");
  }
  git(wt, "add", "--", ...paths);
  git(wt, "commit", "-q", "-m", `part ${letter} builds ${paths.join(" ")}`);
  const tip = git(wt, "rev-parse", "HEAD");
  const record: HandoffRecord = {
    schema_version: 1,
    run_id: phaseRunId,
    phase: 1,
    turn_index: 0,
    role: "executor",
    provider: "codex-cli",
    model_tier: "high-volume-low-effort",
    started_at: "2026-12-01T10:00:00Z",
    completed_at: "2026-12-01T10:05:00Z",
    repo: { branch: (h.worktrees[letter] as { branch: string }).branch, head_before: h.base, head_after: tip, commits: [tip] },
    spec_ref: { path: SPEC, sha256: sha256String("spec") },
    artifacts_read: [],
    // The bytes git stores (not the working copy, which a CRLF checkout can change), as the combine record hashes them.
    artifacts_written: paths.map((path) => ({ path, sha256: sha256Bytes(execFileSync("git", ["cat-file", "blob", `${tip}:${path}`], { cwd: wt, stdio: ["ignore", "pipe", "pipe"], timeout: GIT_TIMEOUT })) })),
    status: "completed",
    work_done: `built part ${letter}`,
    next_steps: [],
    open_questions: [],
    halt: null,
  };
  await writeHandoffRecord(handoffPath(wt, phaseRunId, 1, 0, "executor", "codex-cli"), record);
}

const turn = (archetype: "executor" | "reviewer", provider: "codex-cli" | "claude-code"): TurnAttemptSummary => ({ turnIndex: 0, archetype, provider, status: "completed", continuityVerdict: null, retried: false });

const done = (letter: PartLetter): PartReviewOutcome => ({ kind: "done", letter, part: partName(1, letter), complete: true, reason: null, reviewer: "claude-code", runId: "r", findings: [], fixed: [], startedAt: 0, endedAt: 1 });

const PASSED: SuiteVerdict = { kind: "passed", testedCommit: "c".repeat(40), reused: false, entryId: "e", durationMs: 5 };

interface Seen {
  seam: SeamCheck | undefined;
  note: string | undefined;
}

interface Options {
  /** Replaces the files a part's fake builder commits (other parts keep their kept-promise files). */
  readonly override?: Partial<Record<PartLetter, Files>>;
  readonly interfaceSplit?: boolean | "absent";
  readonly seamCheck?: "deterministic" | "model";
  readonly partReviewers?: boolean;
  /** Runs inside the fake review turn, on the main repository, with the note the turn was given: a fake repair. Returns whether the executor fix turn ran. */
  readonly onReview?: (note: string | undefined, repo: string) => Promise<boolean>;
  readonly afterSeal?: () => Promise<void>;
  readonly alreadyBuilt?: boolean;
  readonly noSpec?: boolean;
}

interface Setup {
  readonly sink: MemoryEventSink;
  readonly seen: Seen[];
  readonly gateCalls: number[];
  readonly input: ParallelPhaseInput;
  readonly deps: ParallelPhaseDeps;
}

function setup(h: Harness, opts: Options = {}): Setup {
  const sink = new MemoryEventSink(OSA_RUN);
  const seen: Seen[] = [];
  const gateCalls: number[] = [];
  const gate: PhaseSuiteGate = {
    verify: async () => {
      gateCalls.push(1);
      return PASSED;
    },
  };
  const input: ParallelPhaseInput = {
    repoDir: h.repo,
    osaRunId: OSA_RUN,
    runConfig: RunConfig.parse({ ...TEMPLATE, repo_dir: h.repo }),
    parts: h.scenario.parts.map((p) => ({ letter: p.letter, files: [...p.files] })),
    worktreeRoot: join(h.root, "wt"),
    limits: { "codex-cli": 3, "claude-code": 3 },
    partDeps: {},
    review: { suiteGate: gate, dispatchDeps: {} },
    events: sink,
    partReviewers: opts.partReviewers !== false,
    ...(opts.seamCheck !== undefined ? { seamCheck: opts.seamCheck } : {}),
    ...(opts.interfaceSplit === "absent" ? {} : { interfaceSplit: opts.interfaceSplit ?? true }),
  };
  const writeSpec = async (): Promise<void> => {
    if (opts.noSpec === true) return;
    await mkdir(join(h.repo, "runs", OSA_RUN, "spec"), { recursive: true });
    await writeFile(join(h.repo, SPEC), fixture(h.scenario.spec), "utf8");
  };
  const deps: ParallelPhaseDeps = {
    afterSeal: async () => {
      await writeSpec();
      await opts.afterSeal?.();
    },
    runPartsFn: async (partsInput: PartsRunInput) => {
      const outcomes: PartOutcome[] = [];
      for (const part of partsInput.parts) {
        const dir = h.worktrees[part.letter] as { path: string; branch: string };
        if (opts.alreadyBuilt !== true) await buildPart(h, part.letter, part.phaseRunId, opts.override?.[part.letter] ?? kept(part.letter, h.scenario));
        outcomes.push({ letter: part.letter, name: partName(1, part.letter), state: "built", worktreePath: dir.path, branch: dir.branch, runResult: { ok: true, exitCode: ExitCode.OK, turns: [turn("executor", "codex-cli")], halt: null, problems: [], warnings: [] }, reason: null });
      }
      return {
        parts: outcomes,
        halted: false,
        resumable: false,
        reason: null,
        tokens: { cap: null, used: 0, capReached: false, overshootTurns: 0, overshootTokens: 0, startedAfterCap: 0 },
        ...(opts.partReviewers !== false ? { partReviews: h.scenario.parts.map((p) => done(p.letter)) } : {}),
      } as PartsRunResult;
    },
    runCombinedReviewFn: async (_review, reviewDeps) => {
      const note = reviewDeps?.dispatchDeps?.combinedReviewNote;
      seen.push({ seam: reviewDeps?.dispatchDeps?.seamCheck, note });
      const fixTurn = (await opts.onReview?.(note, h.repo)) ?? false;
      return { ok: true, suite: null, fixTurnUsed: fixTurn, review: { ok: true, exitCode: ExitCode.OK, turns: [turn("reviewer", "claude-code")], halt: null, problems: [], warnings: [] }, reason: null };
    },
  };
  return { sink, seen, gateCalls, input, deps };
}

type Ev = { data: Record<string, unknown> };
const eventsOf = (s: Setup, name: string): Ev[] => s.sink.events.filter((e) => e.event === name) as unknown as Ev[];
const one = (s: Setup, name: string): Record<string, unknown> => {
  const found = eventsOf(s, name);
  assert.equal(found.length, 1, `exactly one ${name} event, found ${String(found.length)}`);
  return (found[0] as Ev).data;
};
const seamEvent = (s: Setup): { ok: boolean; failed: string | null; model_turn: string; checks: { name: string; result: string; detail: string }[] } => one(s, "seam_check_deterministic") as never;

/** A fake repair in the main repository: puts `load` back in src/store.js and commits. */
async function renameBack(_note: string | undefined, repo: string): Promise<boolean> {
  const path = join(repo, "src", "store.js");
  await writeFile(path, (await readFile(path, "utf8")).replace("loadAll", "load"), "utf8");
  git(repo, "add", "--", "src/store.js");
  git(repo, "commit", "-q", "-m", "seam repair: the export is called load again");
  return false;
}

const RENAMED: Files = {
  "src/store.js": "// part A renamed\nexport class CorruptNotesError extends Error {}\nexport async function loadAll(filePath) { return []; }\nexport async function save(filePath, data) {}\nexport function addNote(data, text) { return { ...data, id: 1 }; }\n",
  "test/store.test.js": "// part A renamed test\nimport { loadAll } from '../src/store.js';\nloadAll('x');\n",
};

test("promises kept, two parts: the interface check passes between contract and suite, the model turn stays narrow, and the numbers are in one event", async (t) => {
  const h = await harness(t, TWO);
  const s = setup(h);
  const result = await runParallelPhase(s.input, s.deps);
  assert.equal(result.ok, true, result.problems.join("; "));
  const e = seamEvent(s);
  assert.equal(e.ok, true);
  assert.equal(e.model_turn, "narrow");
  assert.deepEqual(e.checks.map((c) => `${c.name}:${c.result}`), ["part_reviews:passed", "part_files:passed", "contract:passed", "interface:passed", "suite:passed"]);
  assert.match(e.checks.find((c) => c.name === "interface")?.detail ?? "", /1 declared interface\(s\) kept/);
  assert.equal(eventsOf(s, "interface_mismatch").length, 0);
  assert.deepEqual(one(s, "interface_split_done"), { phase: 1, interfaces: 1, exports: 4, mismatches: 0, repair_turns: 0, seam_turn_told: false, fix_turn_used: false, mismatches_after: null, not_checked: 0, check_error: null, ok: true });
  assert.ok(s.seen[0]?.seam?.verified !== undefined, "the turn after the checks is told they passed");
  assert.equal(s.seen[0]?.note?.includes("INTERFACE PROMISES BROKEN") ?? false, false);
});

test("promises kept, a chain of three parts (A to B to C): both interfaces are checked and the phase passes", async (t) => {
  const h = await harness(t, THREE);
  const s = setup(h);
  const result = await runParallelPhase(s.input, s.deps);
  assert.equal(result.ok, true, result.problems.join("; "));
  assert.equal(seamEvent(s).ok, true);
  const summary = one(s, "interface_split_done");
  assert.equal(summary["interfaces"], 2);
  assert.equal(summary["exports"], 4);
  assert.equal(summary["mismatches"], 0);
});

test("a renamed export: the event names the parts and the name, the deterministic seam check fails on 'interface' before the suite, the review turn is told, and a repair that puts the name back is counted", async (t) => {
  const h = await harness(t, TWO);
  const s = setup(h, { override: { A: RENAMED }, onReview: renameBack });
  const result = await runParallelPhase(s.input, s.deps);
  assert.equal(result.ok, true, result.problems.join("; "));
  const mismatch = one(s, "interface_mismatch");
  assert.equal(mismatch["kind"], "missing_export");
  assert.equal(mismatch["provider_part"], "p1-a");
  assert.deepEqual(mismatch["consumer_parts"], ["p1-b"]);
  assert.equal(mismatch["file"], "src/store.js");
  assert.deepEqual(mismatch["names"], ["load"]);
  assert.match(String(mismatch["detail"]), /It exports: CorruptNotesError, loadAll, save, addNote/);
  assert.equal(mismatch["resumed"], false);
  const e = seamEvent(s);
  assert.equal(e.ok, false);
  assert.equal(e.failed, "interface");
  assert.equal(e.model_turn, "seam_check");
  assert.deepEqual(e.checks.map((c) => c.name), ["part_reviews", "part_files", "contract", "interface"], "the suite is not asked for after a cheaper failure");
  assert.equal(s.gateCalls.length, 0);
  assert.ok(eventsOf(s, "seam_check_started").length === 1, "the model seam check runs");
  assert.equal(s.seen[0]?.seam?.verified, undefined);
  assert.match(s.seen[0]?.note ?? "", /INTERFACE PROMISES BROKEN/);
  assert.match(s.seen[0]?.note ?? "", /missing_export: src\/store\.js \(Part A\) does not export load/);
  assert.match(s.seen[0]?.note ?? "", /PART REVIEWS/, "the part reviewers' note is kept");
  const summary = one(s, "interface_split_done");
  assert.equal(summary["mismatches"], 1);
  assert.equal(summary["repair_turns"], 1, "the review turn that was told the list");
  assert.equal(summary["seam_turn_told"], true);
  assert.equal(summary["fix_turn_used"], false);
  assert.equal(summary["mismatches_after"], 0, "the check on the new HEAD finds the promise kept again");
  assert.equal(result.warnings.some((w) => /still broken/.test(w)), false);
});

test("a repair that does not work: the mismatch is still there after the review, which is a warning and an event field, not a stop; a fix turn counts as a second repair turn", async (t) => {
  const h = await harness(t, TWO);
  const s = setup(h, { override: { A: RENAMED }, onReview: async () => true });
  const result = await runParallelPhase(s.input, s.deps);
  assert.equal(result.ok, true, "the suite and the review decide the phase, as before");
  const summary = one(s, "interface_split_done");
  assert.equal(summary["mismatches"], 1);
  assert.equal(summary["mismatches_after"], 1);
  assert.equal(summary["repair_turns"], 2);
  assert.equal(summary["fix_turn_used"], true);
  assert.ok(result.warnings.some((w) => /Phase 1: 1 promise\(s\) between the parts are still broken after the review: missing_export: src\/store\.js/.test(w)));
});

test("a consumer that imports a name nobody declared (and one that imports everything) is an undeclared_name mismatch, with the consuming part and the names", async (t) => {
  const h = await harness(t, TWO);
  const sneaky: Files = {
    "src/cli.js": "// part B sneaks\nimport { load, secret } from './store.js';\nexport const main = () => [load, secret];\n",
    "test/cli.test.js": "// part B sneaky test\nimport * as store from '../src/store.js';\nstore.load('x');\n",
  };
  const withSecret: Files = { ...kept("A", TWO), "src/store.js": `${kept("A", TWO)["src/store.js"]}export function secret() {}\n` };
  const s = setup(h, { override: { A: withSecret, B: sneaky } });
  const result = await runParallelPhase(s.input, s.deps);
  assert.equal(result.ok, true, result.problems.join("; "));
  const mismatch = one(s, "interface_mismatch");
  assert.equal(mismatch["kind"], "undeclared_name");
  assert.equal(mismatch["provider_part"], "p1-a");
  assert.deepEqual(mismatch["consumer_parts"], ["p1-b"]);
  assert.deepEqual(mismatch["names"], ["secret", "*"]);
  assert.equal(seamEvent(s).failed, "interface");
  assert.match(s.seen[0]?.note ?? "", /imports secret from src\/store\.js \(Part A\)/);
});

test("a part that depends on another with no interface written is an undeclared_dependency", async (t) => {
  const h = await harness(t, TWO);
  const reaches: Files = { ...kept("A", TWO), "src/store.js": `${kept("A", TWO)["src/store.js"]}import { main } from './cli.js';\nexport const back = main;\n` };
  const s = setup(h, { override: { A: reaches } });
  await runParallelPhase(s.input, s.deps);
  const mismatch = one(s, "interface_mismatch");
  assert.equal(mismatch["kind"], "undeclared_dependency");
  assert.equal(mismatch["provider_part"], "p1-b");
  assert.deepEqual(mismatch["consumer_parts"], ["p1-a"]);
});

test("the check is made on every review path: with seamCheck 'model', and with no part reviewers, the mismatch is in the review's note", async (t) => {
  for (const opts of [{ seamCheck: "model" as const }, { partReviewers: false }]) {
    const h = await harness(t, TWO);
    const s = setup(h, { override: { A: RENAMED }, ...opts });
    const result = await runParallelPhase(s.input, s.deps);
    assert.equal(result.ok, true, result.problems.join("; "));
    assert.equal(eventsOf(s, "interface_mismatch").length, 1, JSON.stringify(opts));
    assert.equal(eventsOf(s, "seam_check_deterministic").length, 0, "no deterministic seam check on this path");
    assert.match(s.seen[0]?.note ?? "", /INTERFACE PROMISES BROKEN/, JSON.stringify(opts));
    assert.equal(one(s, "interface_split_done")["mismatches"], 1);
  }
});

test("the setting false (or absent) changes nothing: the same broken promise gives no event, no check and no note, and the seam check passes as it did", async (t) => {
  for (const off of [{ interfaceSplit: false as const }, { interfaceSplit: "absent" as const }]) {
    const h = await harness(t, TWO);
    const s = setup(h, { override: { A: RENAMED }, ...off });
    assert.equal(s.input.interfaceSplit, off.interfaceSplit === "absent" ? undefined : false);
    const result = await runParallelPhase(s.input, s.deps);
    assert.equal(result.ok, true, result.problems.join("; "));
    const e = seamEvent(s);
    assert.equal(e.ok, true);
    assert.deepEqual(e.checks.map((c) => c.name), ["part_reviews", "part_files", "contract", "suite"]);
    assert.deepEqual(s.sink.names().filter((n) => n.startsWith("interface_")), []);
    assert.equal(s.seen[0]?.note?.includes("INTERFACE") ?? false, false);
  }
});

test("kill and resume: a kill in the review leaves the merge, and the resume checks the merge again and says it is a resume", async (t) => {
  const h = await harness(t, TWO);
  const first = setup(h, { override: { A: RENAMED } });
  const killed = await runParallelPhase(first.input, {
    ...first.deps,
    runCombinedReviewFn: async () => {
      throw new Error("the process was killed during the review");
    },
  });
  assert.equal(killed.ok, false);
  assert.match(String(killed.stopReason), /killed/);
  assert.equal(one(first, "interface_mismatch")["resumed"], false);
  assert.equal(eventsOf(first, "interface_split_done").length, 1, "the summary is written for the stopped attempt too");

  const again = setup(h, { override: { A: RENAMED }, alreadyBuilt: true, onReview: renameBack });
  const resumed = await runParallelPhase(again.input, again.deps);
  assert.equal(resumed.ok, true, resumed.problems.join("; "));
  const mismatch = one(again, "interface_mismatch");
  assert.equal(mismatch["resumed"], true);
  assert.deepEqual(mismatch["names"], ["load"]);
  assert.equal(one(again, "interface_split_done")["mismatches_after"], 0);
});

test("cancel: a cancel while the interfaces are being checked reports a cancel, keeps the merge and every part, and a resume goes on", async (t) => {
  const h = await harness(t, TWO);
  const controller = new AbortController();
  const first = setup(h, { afterSeal: async () => controller.abort() });
  const result = await runCancelScope(controller.signal, () => runParallelPhase(first.input, first.deps));
  assert.equal(result.ok, false);
  assert.equal(result.exitCode, ExitCode.RUN_CANCELLED);
  assert.match(String(result.stopReason), /cancelled while the interfaces/);
  assert.notEqual(git(h.repo, "rev-parse", "HEAD"), h.base, "the merge is kept");
  assert.equal(first.seen.length, 0, "no review ran");
  const again = setup(h, { alreadyBuilt: true });
  const resumed = await runParallelPhase(again.input, again.deps);
  assert.equal(resumed.ok, true, resumed.problems.join("; "));
  assert.equal(one(again, "interface_split_done")["mismatches"], 0);
});

test("a spec that cannot be read gives no interface to check, and the check for undeclared cross-part imports still runs; it never fails the phase by itself", async (t) => {
  const h = await harness(t, TWO);
  const s = setup(h, { noSpec: true });
  const result = await runParallelPhase(s.input, s.deps);
  assert.equal(result.ok, true, result.problems.join("; "));
  const summary = one(s, "interface_split_done");
  assert.equal(summary["interfaces"], 0);
  assert.equal(summary["mismatches"], 1, "B imports A's file and nothing declares it");
  assert.equal(one(s, "interface_mismatch")["kind"], "undeclared_dependency");
});
