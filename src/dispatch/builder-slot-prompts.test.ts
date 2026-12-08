// Which part of the phase spec a builder owns, through runDispatch with scripted providers: every way a builder turn is dispatched (normal, retry after a
// missing hand-over record, retry after a network outage, continuity retry, role pins that put both builder turns on one seat, a spec with no Part A / Part B
// split) must hand the turn its own slot's wording, and no builder may be told to judge the whole phase before reporting "completed". The reviewer keeps its
// whole-phase rule. A real run had the first builder report "blocked" because Part B was undone, which stopped the phase before the second builder ran.

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { InternalError } from "../domain/errors.ts";
import type { FileRef, HandoffRecord } from "../domain/relay.ts";
import { writeHandoffRecord } from "../domain/relay.ts";
import type { ProviderId, RawInvocationResult, RunConfig, TurnOutcome, TurnRequest } from "../domain/run.ts";
import type { AdapterRegistry, Invocation, PreflightReport, ProviderAdapter } from "../ports/provider-adapter.ts";
import { runProcess } from "../util/exec.ts";
import { sha256File } from "../util/hash.ts";
import { handoffPath } from "../util/paths.ts";
import type { PreflightSummary } from "../verify/preflight.ts";
import { runDispatch } from "./run-loop.ts";
import type { PartLabel } from "./takeover-note.ts";

const RUN_ID = "3fa85f64-5717-4562-b3fc-2c963f66afa6";
const TEST_MS = 120_000;
const SPLIT_SPEC = "# Phase 1\n\n## Part A (first agent)\nthe core, plus the carried-over fix\n\n## Part B (second agent)\nedge cases and docs\n";
const UNSPLIT_SPEC = "# Phase 1\nbuild the whole thing\n";
const OUTAGE = "ERROR codex_models_manager: failed to refresh available models: unexpected status 502 Bad Gateway\nReconnecting... 5/5 (workspace routing discovery failed)";
const WHOLE_PHASE_SENTENCE = /Never report status: "completed" when the phase is not\s+actually done/;
const DECIDE_RULE = /Nobody can answer you during this turn[\s\S]*never end your turn to ask a question or to wait for a decision[\s\S]*pick the most conservative option[\s\S]*record the choice and the alternative you did not take in open_questions[\s\S]*A question is never, by itself, a reason to report status: "blocked"[\s\S]*Choosing never allows you to weaken, skip or delete a test or a check/;

function healthyPreflight(): Promise<PreflightSummary> {
  return Promise.resolve({
    node: { found: true, version: "24.15.0", inRange: true },
    git: { found: true, version: "2.54.0", inRange: true },
    providers: (["claude-code", "codex-cli"] as const).map((provider) => ({ provider, cliFound: true, version: "1.0.0", versionInRange: true, authenticated: true, authState: "authenticated" as const, problems: [] })),
    ok: true,
    problems: [],
  });
}

async function git(dir: string, args: readonly string[]): Promise<string> {
  const r = await runProcess({ command: "git", args, cwd: dir, timeoutMs: 120_000 });
  if (r.exitCode !== 0) throw new Error(`git ${args.join(" ")} failed: ${r.stderr}`);
  return r.stdout;
}

async function commitFiles(dir: string, files: Readonly<Record<string, string>>, message: string): Promise<void> {
  for (const [rel, content] of Object.entries(files)) {
    await writeFile(`${dir}/${rel}`, content, "utf8");
    await git(dir, ["add", rel]);
  }
  await git(dir, ["commit", "--quiet", "-m", message]);
}

class SinkAdapter implements ProviderAdapter {
  readonly id: ProviderId;
  private readonly sink: TurnRequest[];
  constructor(id: ProviderId, sink: TurnRequest[]) {
    this.id = id;
    this.sink = sink;
  }
  preflight(): Promise<PreflightReport> {
    return Promise.resolve({ provider: this.id, cliFound: true, version: "1.0.0", versionInRange: true, authenticated: true, authState: "authenticated", problems: [] });
  }
  resolveEffort(): string {
    return "low";
  }
  buildInvocation(req: TurnRequest): Invocation {
    this.sink.push(req);
    return { command: "fake-cli", args: [], env: {}, cwd: req.repoDir, stdin: req.prompt };
  }
  interpretResult(raw: RawInvocationResult): TurnOutcome {
    if (raw.exitCode !== 0) return { ok: false, record: null, failure: new InternalError(raw.stderr || "fake-cli failed") };
    return { ok: true, record: null, failure: null };
  }
}

const OK: RawInvocationResult = { exitCode: 0, signal: null, stdout: "", stderr: "", durationMs: 1, timedOut: false };

function draft(role: "executor" | "reviewer", read: readonly FileRef[], written: readonly FileRef[]): HandoffRecord {
  return {
    schema_version: 1,
    run_id: RUN_ID,
    phase: 1,
    turn_index: 0,
    role,
    provider: "claude-code",
    model_tier: "high-volume-low-effort",
    started_at: "2026-08-16T10:00:00Z",
    completed_at: "2026-08-16T10:05:00Z",
    repo: { branch: "placeholder", head_before: "0".repeat(40), head_after: "1".repeat(40), commits: ["1".repeat(40)] },
    spec_ref: { path: "PLACEHOLDER.md", sha256: "0".repeat(64) },
    artifacts_read: [...read],
    artifacts_written: [...written],
    status: "completed",
    work_done: "did work",
    next_steps: [],
    open_questions: [],
    halt: null,
  };
}

interface Scene {
  readonly dir: string;
  readonly base: readonly FileRef[];
}
type Step = (scene: Scene, turn: number) => Promise<RawInvocationResult>;

const ref = (path: string): FileRef => ({ path, sha256: "a".repeat(64) });
const record = (scene: Scene, turn: number, provider: ProviderId, role: "executor" | "reviewer", extraRead: readonly FileRef[], written: readonly FileRef[]) =>
  writeHandoffRecord(handoffPath(scene.dir, RUN_ID, 1, turn, role, provider), draft(role, [...scene.base, ...extraRead], written));

/** The first builder: commits foo.txt and writes its record. */
const firstBuilder = (provider: ProviderId): Step => async (scene, turn) => {
  await commitFiles(scene.dir, { "foo.txt": "v1\n" }, `turn ${String(turn)}`);
  await record(scene, turn, provider, "executor", [], [ref("foo.txt")]);
  return OK;
};
/** A first builder that does real work and ends without its record (the re-prompt case). */
const firstBuilderNoRecord: Step = async (scene, turn) => {
  await commitFiles(scene.dir, { "foo.txt": "v1\n" }, `turn ${String(turn)} (no record)`);
  return OK;
};
/** The re-prompted first builder: its work is already there, so it only writes the record. */
const firstBuilderRecordOnly = (provider: ProviderId): Step => async (scene, turn) => {
  await record(scene, turn, provider, "executor", [], [ref("foo.txt")]);
  return OK;
};
/** The first builder re-run after an outage, with no work kept from the cut-off attempt. */
const outage: Step = () => Promise.resolve({ exitCode: 1, signal: null, stdout: "", stderr: OUTAGE, durationMs: 1, timedOut: false });
const secondBuilder = (provider: ProviderId): Step => async (scene, turn) => {
  await commitFiles(scene.dir, { "bar.txt": "v1\n" }, `turn ${String(turn)}`);
  await record(scene, turn, provider, "executor", [ref("foo.txt")], [ref("bar.txt")]);
  return OK;
};
/** A second builder that reverts the first builder's work: the continuity check refuses it. */
const revertingSecondBuilder = (provider: ProviderId): Step => async (scene, turn) => {
  await commitFiles(scene.dir, { "foo.txt": "v0\n" }, `turn ${String(turn)} (reverts)`);
  await record(scene, turn, provider, "executor", [ref("foo.txt")], []);
  return OK;
};
const goodRetrySecondBuilder = (provider: ProviderId): Step => async (scene, turn) => {
  await commitFiles(scene.dir, { "foo.txt": "v1\n", "bar.txt": "v1\n" }, `turn ${String(turn)} (retry)`);
  await record(scene, turn, provider, "executor", [ref("foo.txt")], [ref("bar.txt")]);
  return OK;
};
/** A builder that commits what it did and ends "blocked" on one item it could not do; `next` is the unfinished item it hands on. */
const blockedBuilder = (position: "first" | "second", provider: ProviderId, next: string): Step => async (scene, turn) => {
  const isFirst = position === "first";
  const file = isFirst ? "foo.txt" : "bar.txt";
  await commitFiles(scene.dir, { [file]: "v1\n" }, `turn ${String(turn)} (blocked)`);
  const read = isFirst ? [] : [ref("foo.txt")];
  await writeHandoffRecord(handoffPath(scene.dir, RUN_ID, 1, turn, "executor", provider), {
    ...draft("executor", [...scene.base, ...read], [ref(file)]),
    status: "blocked",
    work_done: "Did the core; the carried-over fix could not run because its test needs a fixture I could not build.",
    next_steps: [next],
  });
  return OK;
};
const haltedFirstBuilder = (provider: ProviderId): Step => async (scene, turn) => {
  await writeHandoffRecord(handoffPath(scene.dir, RUN_ID, 1, turn, "executor", provider), {
    ...draft("executor", [...scene.base], []),
    status: "halted",
    halt: { code: "STOP", message: "stopped for test purposes" },
  });
  return OK;
};
const reviewer = (provider: ProviderId): Step => async (scene, turn) => {
  await commitFiles(scene.dir, { "PHASE_2_SPEC.md": "phase 2\n" }, `turn ${String(turn)}`);
  await record(scene, turn, provider, "reviewer", [ref("bar.txt")], [{ path: "PHASE_2_SPEC.md", sha256: await sha256File(`${scene.dir}/PHASE_2_SPEC.md`) }]);
  return OK;
};

async function scenario(o: { spec: string; steps: readonly Step[]; config?: Partial<RunConfig>; partLabel?: PartLabel }): Promise<{ prompts: string[]; ok: boolean; problems: string[] }> {
  const dir = await mkdtemp(`${tmpdir()}/osa-builder-slot-`);
  try {
    await git(dir, ["init", "--quiet", "-b", "main"]);
    await git(dir, ["config", "user.email", "test@example.com"]);
    await git(dir, ["config", "user.name", "Test"]);
    await commitFiles(dir, { "PHASE_1_SPEC.md": o.spec, "baby_prd.md": "baby prd\n", "context.md": "context\n", "foo.txt": "v0\n" }, "add the loopr artifacts");
    const base: FileRef[] = [];
    for (const f of ["baby_prd.md", "context.md", "PHASE_1_SPEC.md"]) base.push({ path: f, sha256: await sha256File(`${dir}/${f}`) });
    const scene: Scene = { dir, base };
    const sink: TurnRequest[] = [];
    const adapters: Partial<AdapterRegistry> = { "claude-code": new SinkAdapter("claude-code", sink), "codex-cli": new SinkAdapter("codex-cli", sink) };
    const config: RunConfig = {
      run_id: RUN_ID,
      repo_dir: dir,
      executor_providers: ["claude-code", "codex-cli"],
      reviewer_provider: null,
      turn_timeout_ms: 1_800_000,
      phase: 1,
      spec_path: "PHASE_1_SPEC.md",
      baby_prd_path: "baby_prd.md",
      context_path: "context.md",
      is_final_phase: false,
      chat_log_gitignored: true,
      ...o.config,
    };
    let call = 0;
    const runProcessFn: typeof runProcess = async () => {
      const step = o.steps[call];
      assert.ok(step !== undefined, `the run made a ${String(call + 1)}th provider call that the scenario did not expect`);
      const turn = call;
      call += 1;
      return step(scene, turn);
    };
    const result = await runDispatch(config, { adapters, runProcessFn, preflightFn: healthyPreflight, sleepFn: () => Promise.resolve(), networkRetryDelaysMs: [1], ...(o.partLabel !== undefined ? { partLabel: o.partLabel } : {}) });
    assert.equal(call, o.steps.length, "every scripted provider call happened");
    return { prompts: sink.map((r) => r.prompt), ok: result.ok, problems: [...result.problems] };
  } finally {
    await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}

function assertFirstBuilder(prompt: string, label: string): void {
  assert.ok(prompt.includes("you are the FIRST of the two builder turns"), `${label}: first`);
  assert.ok(prompt.includes("Your own part of the spec is Part A"), `${label}: Part A`);
  assert.ok(!prompt.includes("Your own part of the spec is Part B"), `${label}: not Part B`);
  assert.ok(!WHOLE_PHASE_SENTENCE.test(prompt), `${label}: no whole-phase completion sentence`);
  assert.ok(prompt.includes("Before you write the hand-over record, check your own part item by item"), `${label}: item-by-item check`);
  assert.match(prompt, DECIDE_RULE, `${label}: decide-for-yourself rule`);
}

function assertSecondBuilder(prompt: string, label: string): void {
  assert.ok(prompt.includes("you are the SECOND of the two builder turns"), `${label}: second`);
  assert.ok(prompt.includes("Your own part of the spec is Part B"), `${label}: Part B`);
  assert.ok(!prompt.includes("Your own part of the spec is Part A"), `${label}: not Part A`);
  assert.ok(!WHOLE_PHASE_SENTENCE.test(prompt), `${label}: no whole-phase completion sentence`);
  assert.ok(prompt.includes("continue its real work, not to restart it"), `${label}: continue the first builder's work`);
  assert.match(prompt, DECIDE_RULE, `${label}: decide-for-yourself rule`);
}

function assertReviewer(prompt: string, label: string): void {
  assert.ok(WHOLE_PHASE_SENTENCE.test(prompt), `${label}: the reviewer still judges the whole phase`);
  assert.ok(!prompt.includes("builder turns"), `${label}: no builder assignment`);
  assert.ok(!prompt.includes("Nobody can answer you during this turn"), `${label}: no decide-for-yourself rule`);
}

test("a normal run: the first builder gets Part A, the second Part B, the reviewer keeps its whole-phase rule", { timeout: TEST_MS }, async () => {
  const r = await scenario({ spec: SPLIT_SPEC, steps: [firstBuilder("claude-code"), secondBuilder("codex-cli"), reviewer("claude-code")] });
  assert.ok(r.ok, r.problems.join("; "));
  assertFirstBuilder(r.prompts[0] ?? "", "turn 0");
  assertSecondBuilder(r.prompts[1] ?? "", "turn 1");
  assertReviewer(r.prompts[2] ?? "", "turn 2");
});

test("the re-prompt after a missing hand-over record still tells the first builder it is the first builder", { timeout: TEST_MS }, async () => {
  const r = await scenario({ spec: SPLIT_SPEC, steps: [firstBuilderNoRecord, firstBuilderRecordOnly("claude-code"), secondBuilder("codex-cli"), reviewer("claude-code")] });
  assert.ok(r.ok, r.problems.join("; "));
  assertFirstBuilder(r.prompts[0] ?? "", "attempt 0");
  assertFirstBuilder(r.prompts[1] ?? "", "re-prompt");
  assert.ok((r.prompts[1] ?? "").includes("RETRY NOTICE"));
  assertSecondBuilder(r.prompts[2] ?? "", "second builder");
});

test("the re-run after a network outage still tells the first builder it is the first builder", { timeout: TEST_MS }, async () => {
  const r = await scenario({ spec: SPLIT_SPEC, steps: [outage, firstBuilder("claude-code"), secondBuilder("codex-cli"), reviewer("claude-code")] });
  assert.ok(r.ok, r.problems.join("; "));
  assertFirstBuilder(r.prompts[0] ?? "", "attempt 0");
  assertFirstBuilder(r.prompts[1] ?? "", "network re-run");
  assert.ok((r.prompts[1] ?? "").includes("cut off by a network or provider outage"));
});

test("the continuity retry of the second builder still tells it it is the second builder", { timeout: TEST_MS }, async () => {
  const r = await scenario({ spec: SPLIT_SPEC, steps: [firstBuilder("claude-code"), revertingSecondBuilder("codex-cli"), goodRetrySecondBuilder("codex-cli"), reviewer("claude-code")] });
  assert.ok(r.ok, r.problems.join("; "));
  assertFirstBuilder(r.prompts[0] ?? "", "turn 0");
  assertSecondBuilder(r.prompts[1] ?? "", "rejected attempt");
  assertSecondBuilder(r.prompts[2] ?? "", "continuity retry");
  assert.ok((r.prompts[2] ?? "").includes("RETRY NOTICE"));
  assertReviewer(r.prompts[3] ?? "", "reviewer");
});

test("role pins that put both builder turns on one seat: the slot, not the provider, decides the part", { timeout: TEST_MS }, async () => {
  const r = await scenario({
    spec: SPLIT_SPEC,
    config: { role_pins: { "claude-code": "executor", "codex-cli": "reviewer" } },
    steps: [firstBuilder("claude-code"), secondBuilder("claude-code"), reviewer("codex-cli")],
  });
  assert.ok(r.ok, r.problems.join("; "));
  assertFirstBuilder(r.prompts[0] ?? "", "turn 0 (claude-code)");
  assertSecondBuilder(r.prompts[1] ?? "", "turn 1 (claude-code again)");
  assertReviewer(r.prompts[2] ?? "", "reviewer");
});

test("a spec with no Part A / Part B split: each builder's assigned work is the whole phase, and no part is named", { timeout: TEST_MS }, async () => {
  const r = await scenario({ spec: UNSPLIT_SPEC, steps: [firstBuilder("claude-code"), secondBuilder("codex-cli"), reviewer("claude-code")] });
  assert.ok(r.ok, r.problems.join("; "));
  for (const [i, position] of [[0, "FIRST"], [1, "SECOND"]] as const) {
    const p = r.prompts[i] ?? "";
    assert.ok(p.includes(`you are the ${position} of the two builder turns`), position);
    assert.ok(p.includes("has no Part A / Part B split, so your assigned work is the whole phase"), position);
    assert.ok(!p.includes("Your own part of the spec is Part"), position);
    assert.ok(!WHOLE_PHASE_SENTENCE.test(p), position);
    assert.match(p, DECIDE_RULE, position);
  }
  assertReviewer(r.prompts[2] ?? "", "reviewer");
});

const CARRIED = "Finish the carried-over fix: make the parser accept empty input";

test("J2: a first builder that ends blocked does not stop the phase: the second builder runs with the unfinished item as its assignment", { timeout: TEST_MS }, async () => {
  const r = await scenario({ spec: SPLIT_SPEC, steps: [blockedBuilder("first", "claude-code", CARRIED), secondBuilder("codex-cli"), reviewer("claude-code")] });
  assert.ok(r.ok, r.problems.join("; "));
  assertFirstBuilder(r.prompts[0] ?? "", "first builder");
  assertSecondBuilder(r.prompts[1] ?? "", "second builder");
  assert.ok((r.prompts[1] ?? "").includes(CARRIED), "the second builder is handed the first builder's unfinished item");
  assertReviewer(r.prompts[2] ?? "", "reviewer");
});

test("J2: when the second builder is blocked too, the phase stops after it, with no review", { timeout: TEST_MS }, async () => {
  const r = await scenario({ spec: SPLIT_SPEC, steps: [blockedBuilder("first", "claude-code", CARRIED), blockedBuilder("second", "codex-cli", "Finish Part B edge cases")] });
  assert.equal(r.ok, false);
  assert.match(r.problems.join("; "), /blocked/);
  assert.ok((r.prompts[1] ?? "").includes(CARRIED), "the second builder still got the first builder's unfinished item");
});

test("J2: a first builder that ends halted still stops the phase at once, as before", { timeout: TEST_MS }, async () => {
  const r = await scenario({ spec: SPLIT_SPEC, steps: [haltedFirstBuilder("claude-code")] });
  assert.equal(r.ok, false);
  assert.equal(r.prompts.length, 1);
});

// SW5 parts: a part's worktree runs the normal two builder slots, but BOTH turns build that one part. A real gate run had the second slot told it was the
// second builder (so Part B), and each part built the whole phase.
const PART_FILES = ["src/clamp.ts", "src/clamp.test.ts"] as const;
const partLabel = (letter: string, files: readonly string[]): PartLabel => ({ name: `p1-${letter.toLowerCase()}`, worktree: "wt", letter, files });

function assertPartTurn(prompt: string, letter: "A" | "B", files: readonly string[], label: string, handedOn = false): void {
  const other = letter === "A" ? "B" : "A";
  assert.ok(prompt.includes(`this worktree builds Part ${letter} of the spec ONLY`), `${label}: names its part`);
  for (const f of files) assert.ok(prompt.includes(f), `${label}: lists ${f}`);
  assert.ok(prompt.includes("You may create or change ONLY these files"), `${label}: restricts the files`);
  assert.ok(prompt.includes("belong to other builders in other worktrees: do not build them"), `${label}: leaves the other parts alone`);
  assert.ok(!prompt.includes(`Part ${other}`), `${label}: never names Part ${other}`);
  assert.ok(!prompt.includes("Your own part of the spec is Part"), `${label}: no slot-based part`);
  assert.ok(!prompt.includes("builder turns, and the review follows both"), `${label}: no slot wording`);
  assert.ok(!prompt.includes("the SECOND of the two builder turns"), `${label}: no second-builder wording`);
  assert.ok(prompt.includes(`means that Part ${letter}, the only part this worktree builds, is done`), `${label}: completed means this part`);
  assert.ok(prompt.includes(handedOn ? `check Part ${letter} and the items handed on to you item by item` : `check Part ${letter} item by item`), `${label}: checks this part`);
  assert.match(prompt, DECIDE_RULE, `${label}: decide-for-yourself rule`);
}

for (const letter of ["A", "B"] as const) {
  test(`parts: in the worktree of Part ${letter} both builder slots build Part ${letter} and name its files`, { timeout: TEST_MS }, async () => {
    const r = await scenario({
      spec: SPLIT_SPEC,
      config: { builder_only: true },
      partLabel: partLabel(letter, PART_FILES),
      steps: [firstBuilder("claude-code"), secondBuilder("codex-cli")],
    });
    assert.ok(r.ok, r.problems.join("; "));
    assert.equal(r.prompts.length, 2);
    assertPartTurn(r.prompts[0] ?? "", letter, PART_FILES, "slot 0");
    assertPartTurn(r.prompts[1] ?? "", letter, PART_FILES, "slot 1");
    assert.ok((r.prompts[0] ?? "").includes("You are the first of the two builder turns in this worktree: build Part " + letter));
    assert.ok((r.prompts[1] ?? "").includes("continue its real work on Part " + letter) && (r.prompts[1] ?? "").includes("Do NOT start any other part"), "slot 1 continues the same part");
  });
}

test("parts: a first builder that ends blocked hands its unfinished items on as work of the same part", { timeout: TEST_MS }, async () => {
  const r = await scenario({
    spec: SPLIT_SPEC,
    config: { builder_only: true },
    partLabel: partLabel("A", PART_FILES),
    steps: [blockedBuilder("first", "claude-code", CARRIED), secondBuilder("codex-cli")],
  });
  assert.ok(r.ok, r.problems.join("; "));
  const second = r.prompts[1] ?? "";
  assertPartTurn(second, "A", PART_FILES, "slot 1", true);
  assert.ok(second.includes("before its work on Part A was finished"));
  assert.ok(second.includes(CARRIED));
});

test("parts: a part label without a letter and files (the takeover note's label alone) leaves the slot wording exactly as it is", { timeout: TEST_MS }, async () => {
  const plain = await scenario({ spec: SPLIT_SPEC, config: { builder_only: true }, steps: [firstBuilder("claude-code"), secondBuilder("codex-cli")] });
  const labelled = await scenario({
    spec: SPLIT_SPEC,
    config: { builder_only: true },
    partLabel: { name: "p1-a", worktree: "wt" },
    steps: [firstBuilder("claude-code"), secondBuilder("codex-cli")],
  });
  const unmask = (ps: readonly string[]) => ps.map((p) => p.replace(/osa-builder-slot-[A-Za-z0-9]+/g, "osa-builder-slot-X"));
  assert.deepEqual(unmask(labelled.prompts), unmask(plain.prompts));
  assertFirstBuilder(plain.prompts[0] ?? "", "slot 0");
  assertSecondBuilder(plain.prompts[1] ?? "", "slot 1");
});

/** The reviewer of a one-builder phase: it reads back the sole builder's file. */
const soleReviewer = (provider: ProviderId): Step => async (scene, turn) => {
  await commitFiles(scene.dir, { "PHASE_2_SPEC.md": "phase 2\n" }, `turn ${String(turn)}`);
  await record(scene, turn, provider, "reviewer", [ref("foo.txt")], [{ path: "PHASE_2_SPEC.md", sha256: await sha256File(`${scene.dir}/PHASE_2_SPEC.md`) }]);
  return OK;
};

test("a light run whose saved spec has Part A and Part B and no next-phase fields assigns both to the sole builder", { timeout: TEST_MS }, async () => {
  const r = await scenario({ spec: SPLIT_SPEC, config: { process_level: "light" }, steps: [firstBuilder("codex-cli"), soleReviewer("claude-code")] });
  assert.ok(r.ok, r.problems.join("; "));
  const [builder = "", review = ""] = r.prompts;
  assert.ok(builder.includes("you are the ONLY builder turn"));
  assert.ok(builder.includes("in both its Part A and its Part B sections"));
  assert.ok(!builder.includes("builder turns"));
  assert.ok(review.includes("no part counts as unassigned"));
  assertReviewer(review, "reviewer");
});
