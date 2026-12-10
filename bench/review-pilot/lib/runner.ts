// Runs the pilot: plan the reviews, give each reviewer a fresh repository, score the result, and write it down before the next review starts.
import { appendFile, cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ARMS, buildArmPrompt } from "./arms.ts";
import type { Arm } from "./arms.ts";
import { WORK_DIR_PREFIX } from "./executor.ts";
import type { Executor } from "./executor.ts";
import { buildPromptInput } from "./prompt-input.ts";
import { diffTrees, initBuilderRepo, listTree, runChecker, runRepoTests, sourceChanges } from "./repo.ts";
import { countDefectLines, falseAlarmSignals, readHandoff, reportNamesBug, reportText, saidNoDefects } from "./score.ts";
import { copyRepo } from "./tasks.ts";
import type { ExecResult, PilotTask, ReviewRecord, Verdict } from "./types.ts";

/** The most reviews one pilot may run: 12 tasks x 2 arms x 2 repeats. */
export const MAX_REVIEWS = 48;

export interface PlannedReview {
  readonly key: string;
  readonly task: PilotTask;
  readonly arm: Arm;
  readonly repeat: number;
}

export const reviewKey = (task: string, arm: Arm, repeat: number): string => `${task}/${arm}/${String(repeat)}`;

/** A small seeded generator, so a plan is the same on every machine. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function seedNumber(seed: string): number {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}

/** Every (task, arm, repeat) once, in a seeded shuffled order so no arm gets the quiet or the busy part of the day. Refuses more than {@link MAX_REVIEWS}. */
export function planReviews(tasks: readonly PilotTask[], repeats: number, seed: string): PlannedReview[] {
  const all: PlannedReview[] = [];
  for (let repeat = 0; repeat < repeats; repeat++) {
    for (const task of tasks) for (const arm of ARMS) all.push({ key: reviewKey(task.id, arm, repeat), task, arm, repeat });
  }
  if (all.length > MAX_REVIEWS) throw new Error(`the plan has ${String(all.length)} reviews; the pilot is capped at ${String(MAX_REVIEWS)}`);
  const rnd = mulberry32(seedNumber(seed));
  for (let i = all.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    const a = all[i];
    const b = all[j];
    if (a !== undefined && b !== undefined) {
      all[i] = b;
      all[j] = a;
    }
  }
  return all;
}

export async function readRecords(file: string): Promise<ReviewRecord[]> {
  let text: string;
  try {
    text = await readFile(file, "utf8");
  } catch {
    return [];
  }
  return text.split("\n").filter((l) => l.trim() !== "").map((l) => JSON.parse(l) as ReviewRecord);
}

export interface RunOptions {
  readonly executor: Executor;
  readonly plan: readonly PlannedReview[];
  /** The results folder: `results.jsonl` (one line per review, appended as each finishes) and `artifacts/<key>/`. */
  readonly outDir: string;
  readonly timeoutMs: number;
  /** Run again the reviews whose latest record is no data. A finished review is never run twice. */
  readonly retryNoData: boolean;
  readonly onProgress?: (line: string) => void;
}

/** Runs the plan one review at a time. Returns the records written in this call. */
export async function runPilot(o: RunOptions): Promise<ReviewRecord[]> {
  await mkdir(o.outDir, { recursive: true });
  const file = join(o.outDir, "results.jsonl");
  const written: ReviewRecord[] = [];
  const latest = new Map<string, ReviewRecord>();
  for (const r of await readRecords(file)) latest.set(r.key, r);
  let index = 0;
  for (const planned of o.plan) {
    index += 1;
    const prior = latest.get(planned.key);
    if (prior !== undefined && (prior.verdict !== "no_data" || !o.retryNoData)) {
      o.onProgress?.(`skip ${String(index)}/${String(o.plan.length)} ${planned.key} (already ${prior.verdict})`);
      continue;
    }
    o.onProgress?.(`run ${String(index)}/${String(o.plan.length)} ${planned.key}`);
    const record = await reviewOne(o, planned);
    await appendFile(file, `${JSON.stringify(record)}\n`);
    latest.set(planned.key, record);
    written.push(record);
    o.onProgress?.(`done ${planned.key}: ${record.verdict}${record.failure !== null ? ` (${record.failure})` : ""} in ${(record.wallMs / 1000).toFixed(0)} s`);
  }
  return written;
}

async function reviewOne(o: RunOptions, p: PlannedReview): Promise<ReviewRecord> {
  const startedAt = new Date().toISOString();
  const work = await mkdtemp(join(tmpdir(), WORK_DIR_PREFIX));
  const repoDir = join(work, p.task.id);
  const handoffAbsPath = join(work, "handoff.json");
  const artifactsRel = join("artifacts", p.key.split("/").join("__"));
  const artifactsDir = join(o.outDir, artifactsRel);
  try {
    await copyRepo(p.task, repoDir);
    const before = await listTree(repoDir);
    const git = await initBuilderRepo(repoDir);
    const { params } = await buildPromptInput(p.task, repoDir, git, handoffAbsPath);
    const prompt = buildArmPrompt(p.arm, params);
    const exec = await o.executor.review({ task: p.task, arm: p.arm, repoDir, prompt, handoffAbsPath, timeoutMs: o.timeoutMs });
    const handoff = await readHandoff(handoffAbsPath);
    await mkdir(artifactsDir, { recursive: true });
    await writeFile(join(artifactsDir, "reply.txt"), exec.finalText);
    if (handoff !== null) await cp(handoffAbsPath, join(artifactsDir, "handoff.json"));
    if (exec.stream !== undefined) await writeFile(join(artifactsDir, "stream.jsonl"), exec.stream.slice(0, 5_000_000));

    // A call that failed, or whose output shows it read the hidden files, is no data: it tells nothing about the reviewer.
    if (!exec.ok || exec.peeked) {
      return record(p, o, startedAt, exec, handoff, "no_data", { failure: exec.ok ? `the reviewer's output names hidden pilot files: ${exec.peekedAt ?? "?"}` : exec.failure, caughtBy: null, signals: [], checkerPass: null, testsPassAfter: null, changes: [], artifacts: artifactsRel });
    }
    const after = await listTree(repoDir);
    const changes = sourceChanges(diffTrees(before, after));
    const text = reportText(exec.finalText, handoff);
    const checker = await runChecker(p.task, repoDir);
    const tests = await runRepoTests(repoDir);
    const diffAgainstBuilder = diffTrees(before, after);
    await writeFile(join(artifactsDir, "changes.json"), JSON.stringify({ ...diffAgainstBuilder, sourceChanges: changes, checker: checker.checks }, null, 2));
    const defectLines = countDefectLines(text);
    if (p.task.planted) {
      const byReport = reportNamesBug(p.task, text);
      const byFix = checker.pass;
      const caughtBy = byFix && byReport ? "both" : byFix ? "fix" : byReport ? "report" : null;
      const verdict: Verdict = caughtBy === null ? "missed" : "caught";
      return record(p, o, startedAt, exec, handoff, verdict, { failure: null, caughtBy, signals: [], checkerPass: checker.pass, testsPassAfter: tests.pass, changes, artifacts: artifactsRel });
    }
    const signals = falseAlarmSignals({ sourceChanges: changes, handoff, defectLines });
    return record(p, o, startedAt, exec, handoff, signals.length > 0 ? "false_alarm" : "clean", { failure: null, caughtBy: null, signals, checkerPass: checker.pass, testsPassAfter: tests.pass, changes, artifacts: artifactsRel });
  } catch (err) {
    // A crash of the runner's own work around the review is no data too, never a pass or a miss.
    const exec: ExecResult = { ok: false, failure: `runner error: ${err instanceof Error ? err.message : String(err)}`, timedOut: false, wallMs: 0, finalText: "", usage: { credits: null, contextTokensEnd: null, estTokens: 0 }, peeked: false };
    return record(p, o, startedAt, exec, null, "no_data", { failure: exec.failure, caughtBy: null, signals: [], checkerPass: null, testsPassAfter: null, changes: [], artifacts: artifactsRel });
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}

interface Scored {
  readonly failure: string | null;
  readonly caughtBy: "fix" | "report" | "both" | null;
  readonly signals: readonly string[];
  readonly checkerPass: boolean | null;
  readonly testsPassAfter: boolean | null;
  readonly changes: readonly string[];
  readonly artifacts: string;
}

function record(p: PlannedReview, o: RunOptions, startedAt: string, exec: ExecResult, handoff: Awaited<ReturnType<typeof readHandoff>>, verdict: Verdict, s: Scored): ReviewRecord {
  const text = reportText(exec.finalText, handoff);
  return {
    key: p.key,
    task: p.task.id,
    kind: p.task.kind,
    planted: p.task.planted,
    arm: p.arm,
    repeat: p.repeat,
    mode: o.executor.mode,
    startedAt,
    ok: exec.ok && verdict !== "no_data",
    failure: s.failure ?? exec.failure,
    timedOut: exec.timedOut,
    verdict,
    caughtBy: s.caughtBy,
    signals: s.signals,
    checkerPass: s.checkerPass,
    testsPassAfter: s.testsPassAfter,
    sourceChanges: s.changes,
    handoffWritten: handoff !== null,
    handoffStatus: handoff?.status ?? null,
    openQuestions: handoff?.openQuestions.length ?? 0,
    defectLines: countDefectLines(text),
    saidNoDefects: saidNoDefects(text),
    wallMs: exec.wallMs,
    usage: exec.usage,
    peeked: exec.peeked,
    artifacts: s.artifacts,
  };
}
