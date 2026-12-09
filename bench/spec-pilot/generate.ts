// Spec-only generation: runs the existing pipeline up to the spec gate (`stopAfterSpec`) and returns the spec. No build.
//   FAKE: runOsaCommand in this process with a scripted text call (intake and spec answered from the task and a profile). The pipeline code
//         that runs is the real one; only the model is replaced. It proves the plumbing, never the quality of a spec.
//   REAL: `dist/cli/main.js "<goal>" --yes --accept-risky --level full --spec-only` in a fresh git repository, like bench/lib/real.ts. Run by a person.
import { execFile } from "node:child_process";
import { cp, mkdtemp, readFile, readdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { OsaConfig } from "../../src/domain/osa-config.ts";
import type { BabyPrd } from "../../src/domain/intake.ts";
import type { ProviderId } from "../../src/domain/run.ts";
import type { TextCall } from "../../src/ports/text-provider.ts";
import { MemoryEventSink } from "../../src/osa/events.ts";
import { runOsaCommand } from "../../src/osa/pipeline.ts";
import { NoopTrimmer } from "../../src/trim/trimmer.ts";
import { MinIntervalLimiter } from "../../src/research/net/http.ts";
import { seeded } from "../lib/fake.ts";
import { tokensFromEvents } from "../lib/measure.ts";
import { realCommand, realConfig } from "../lib/real.ts";
import type { TaskDef } from "../lib/types.ts";
import type { AnswerSheet } from "./tasks.ts";

export const SPEC_PROFILES = ["typical", "clean", "gappy"] as const;
export type SpecProfile = (typeof SPEC_PROFILES)[number];

export interface GeneratedSpec {
  readonly specMd: string;
  readonly source: "fake" | "real";
  readonly repoDir: string;
  readonly runId: string | null;
  /** Tokens of the run up to the spec gate (reported, else estimated), or null when not measured. */
  readonly tokens: number | null;
  readonly wallMs: number | null;
  readonly warnings: readonly string[];
}

// ---------------------------------------------------------------- fake

/** Whether the fake spec for (profile, task, repeat) leaves the seam open. `typical`: even repeats of T6 and T7 do (so A0 shows 6 of 18, the G0 line). */
export function fakeLeavesGap(profile: SpecProfile, sheet: AnswerSheet, repeat: number): boolean {
  if (!sheet.independent) return profile === "gappy";
  return profile === "gappy" || (profile === "typical" && repeat % 2 === 0);
}

function contractLines(sheet: AnswerSheet, gap: boolean): string[] {
  if (gap) return ["Part A produces what Part B uses. Both follow the description of the work above."];
  return sheet.items.map((it) => `- \`${it.id}\` | ${it.what} | owner A | used by B`);
}

/** The scripted planner reply: the four sections the real stage reads. */
export function fakeSpecReply(task: TaskDef, sheet: AnswerSheet, profile: SpecProfile, repeat: number): string {
  const gap = fakeLeavesGap(profile, sheet, repeat);
  const [a, b] = task.parts;
  const wrongParallel = !sheet.independent && profile === "gappy";
  const sequential = !sheet.independent && !wrongParallel;
  const files = (files: readonly string[] | undefined): string => `Files: ${(files ?? []).join(", ")}`;
  const bFiles = wrongParallel ? ["src/job-pause.js", ...(b?.files.filter((f) => f.startsWith("test/")) ?? [])] : b?.files;
  const phase = [
    "# Phase 1",
    task.title,
    "",
    ...(sequential ? [NOT_INDEPENDENT, "Reason: both behaviours change the same transition table in the same source file.", ""] : []),
    "## Part A (first agent)",
    `Build the first part: ${(a?.files ?? []).join(", ")}.`,
    ...(sequential ? [] : [files(a?.files)]),
    "",
    "## Part B (second agent)",
    `Build the second part: ${(b?.files ?? []).join(", ")}.`,
    ...(sequential ? [] : [files(bFiles)]),
    "",
    ...(sequential ? [] : ["## Contract between parts", ...contractLines(sheet, gap), ""]),
    "## Acceptance-criteria mapping",
    "- AC1: the behaviours in the goal (the acceptance checks)",
    "- AC2: each part has its own tests (the part tests)",
    "",
    "## Documentation sources",
    "- https://nodejs.org/api/test.html",
  ];
  return [
    "=== TOTAL_PHASES ===",
    "1",
    "=== SPEC_ASSUMPTIONS ===",
    "- [safe] Node 22 with node:test; no dependencies.",
    "- [safe] Nothing from the unconfirmed claims was relied on.",
    "=== CONTEXT.MD ===",
    "# Context",
    task.title,
    "",
    "## Acceptance-criteria mapping",
    "| Criterion | Phase |",
    "|---|---|",
    "| AC1 | 1 |",
    "| AC2 | 1 |",
    "=== PHASE_1_SPEC.MD ===",
    ...phase,
  ].join("\n");
}
const NOT_INDEPENDENT = "Parts are not independent.";

export function fakePrd(task: TaskDef): BabyPrd {
  return {
    tldr: [`A small library: ${task.title}.`, "It is built as two parts.", "You will know it works when the task's acceptance checks pass."],
    problem: `Build: ${task.title}.`,
    users: "Developers who use the library from Node 22.",
    inScope: ["Everything the goal describes"],
    outOfScope: ["Anything the goal does not describe"],
    acceptanceCriteria: ["Every behaviour in the goal works as described.", "Each part has its own tests and they pass."],
    constraints: ["Node 22, node:test, no dependencies, no build step"],
    scope: "narrow",
    recommendedQuestions: [],
    request: task.goal,
    researchPlan: { topic: task.title, timeRange: "last 3 years", items: [{ slug: "node-test-conventions", title: "Node test conventions", question: "How are node:test files laid out?", modules: ["general-web"] }], docsTargets: [], academicQueries: [], priorArtQueries: [] },
    assumptions: [{ text: "Plain ES modules with no build step.", risk: "safe" }],
  };
}

async function gitInit(dir: string): Promise<void> {
  const env = { ...process.env, GIT_AUTHOR_NAME: "bench", GIT_AUTHOR_EMAIL: "bench@example.invalid", GIT_COMMITTER_NAME: "bench", GIT_COMMITTER_EMAIL: "bench@example.invalid" };
  for (const args of [["init", "-q"], ["add", "-A"], ["commit", "-q", "-m", "fixture"]]) {
    await new Promise<void>((resolve, reject) => execFile("git", args, { cwd: dir, env }, (err) => (err === null ? resolve() : reject(err))));
  }
}

async function readSpec(repoDir: string): Promise<string> {
  const runsDir = join(repoDir, "runs");
  for (const id of (await readdir(runsDir)).sort().reverse()) {
    try {
      return await readFile(join(runsDir, id, "spec", "PHASE_1_SPEC.md"), "utf8");
    } catch {
      continue;
    }
  }
  throw new Error(`no runs/<id>/spec/PHASE_1_SPEC.md under ${runsDir}`);
}

/** The fake pipeline run. `seats` is recorded by the caller; the fake path has no provider pool (see the doc). */
export async function generateFake(task: TaskDef, sheet: AnswerSheet, profile: SpecProfile, repeat: number, seed = "spec-pilot-1"): Promise<GeneratedSpec> {
  const repoDir = await mkdtemp(join(tmpdir(), `osa-specpilot-${task.id}-`));
  await cp(join(task.dir, "fixture"), repoDir, { recursive: true });
  await gitInit(repoDir);
  const reply = fakeSpecReply(task, sheet, profile, repeat);
  const prd = fakePrd(task);
  const events = new MemoryEventSink();
  const started = Date.now();
  const call: TextCall = (provider, req, purpose) => {
    const text = purpose === "intake" ? JSON.stringify(prd) : purpose === "spec" ? reply : "{}";
    return Promise.resolve({ provider, outcome: { ok: true as const, text, failure: null }, durationMs: 1 });
  };
  const config = OsaConfig.parse({
    research: { enabled: false },
    premortem: { mode: "off" },
    agents: { implication: false, lateralArchitecture: false, redTeam: false, application: false },
    memory: { global: { capture: false, reuse: { enabled: false } } },
    build: { parallel: { enabled: true, maxParts: 2, secondPass: "never" } },
  });
  const report = await runOsaCommand(
    { prompt: task.goal, files: [], repoDir, yes: true, json: false, build: false, stopAfterSpec: true, level: "full" },
    {
      events,
      io: { show: () => undefined, choose: () => Promise.resolve("cancel" as const), edit: () => Promise.resolve() },
      interactive: false,
      config,
      textCall: call,
      research: { http: { fetchFn: () => Promise.resolve(new Response("", { status: 404 })), sleepFn: () => Promise.resolve() }, arxivLimiter: new MinIntervalLimiter(0), env: {} },
      trimmer: { trimmer: new NoopTrimmer("noop in the spec pilot"), note: null },
      planOut: { write: () => undefined },
    },
  );
  if (!report.ok) throw new Error(`fake spec run failed: ${report.problems.join("; ")}`);
  const breakdown = events.events.filter((e) => e.event === "token_breakdown").map((e) => JSON.stringify(e)).join("\n");
  const counted = tokensFromEvents(breakdown).tokens;
  return {
    specMd: await readSpec(repoDir),
    source: "fake",
    repoDir,
    runId: report.run_id,
    // Synthetic when the fake run reported none: same text, same number, on every machine.
    tokens: counted ?? Math.round(40_000 * (0.9 + seeded(`${seed}|${task.id}|${String(repeat)}`) * 0.2)),
    wallMs: Date.now() - started,
    warnings: report.warnings,
  };
}

// ---------------------------------------------------------------- real

export interface RealSpecOptions {
  readonly providers: readonly [ProviderId, ProviderId];
  readonly seats: number;
  readonly timeoutMs: number;
}

/** One real spec-only run: fresh repository, the documented config, `--spec-only`. Spends money: only the entry point's --confirm-spend path calls it. */
export async function generateReal(task: TaskDef, o: RealSpecOptions): Promise<GeneratedSpec> {
  const repoDir = await mkdtemp(join(tmpdir(), `osa-specpilot-${task.id}-`));
  await cp(join(task.dir, "fixture"), repoDir, { recursive: true });
  const base = realConfig("swarm", o.providers, { research: false, premortem: false, seats: o.seats });
  // A0 is today's single planner call (plus the contract rules the spec prompt already carries): the later agents that rewrite the spec are off.
  const config = { ...base, agents: { ...base.agents, implication: false, lateralArchitecture: false, redTeam: false, application: false } };
  await writeFile(join(repoDir, "osa.config.json"), JSON.stringify(config, null, 2));
  await gitInit(repoDir);
  const { command, args } = realCommand(task, repoDir);
  const started = Date.now();
  const exit = await new Promise<{ code: number; stderr: string }>((resolve) => {
    execFile(command, [...args, "--spec-only"], { cwd: repoDir, env: process.env, timeout: o.timeoutMs, maxBuffer: 64 * 1024 * 1024 }, (err, _out, stderr) => {
      resolve({ code: err === null ? 0 : typeof (err as { code?: unknown }).code === "number" ? (err as { code: number }).code : 1, stderr });
    });
  });
  const wallMs = Date.now() - started;
  if (exit.code !== 0) throw new Error(`osa --spec-only exited ${String(exit.code)}: ${exit.stderr.trim().split("\n").pop() ?? ""}`);
  const osaRuns = join(repoDir, ".osa", "runs");
  const id = (await readdir(osaRuns).catch(() => [] as string[])).sort().reverse()[0] ?? null;
  const events = id === null ? "" : await readFile(join(osaRuns, id, "events.jsonl"), "utf8").catch(() => "");
  return { specMd: await readSpec(repoDir), source: "real", repoDir, runId: id, tokens: tokensFromEvents(events).tokens, wallMs, warnings: [] };
}

