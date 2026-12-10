// The review pilot's entry point.
//   node bench/review-pilot/run.ts                          fake mode: no model is called; checks the harness (default)
//   node bench/review-pilot/run.ts --mode real              prints what it would do, then refuses: a real run needs --confirm-spend
//   node bench/review-pilot/run.ts --mode real --confirm-spend --proof     one real review, to prove the path end to end
//   node bench/review-pilot/run.ts --mode real --confirm-spend             the pilot: 12 tasks x 2 arms x 2 repeats = 48 real reviews
//   node bench/review-pilot/run.ts --report DIR             print the tables from DIR/results.jsonl without running anything
// Options: --tasks a,b  --repeats 1|2  --seed TEXT  --out DIR  --timeout-min N  --fake-profile NAME  --retry-no-data
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { runProcess } from "../../src/util/exec.ts";
import { ADVERSARIAL_SECTION } from "./lib/arms.ts";
import type { Executor } from "./lib/executor.ts";
import { FakeExecutor, FAKE_PROFILES } from "./lib/fake.ts";
import type { FakeProfile } from "./lib/fake.ts";
import { createRealExecutor, REAL_MODEL, RealRunRefused } from "./lib/real.ts";
import { MAX_REVIEWS, planReviews, readRecords, runPilot } from "./lib/runner.ts";
import { applyAudit, latestRecords, renderPerTask, renderSummary } from "./lib/summary.ts";
import type { AuditEntry } from "./lib/summary.ts";
import { loadTasks, PILOT_DIR } from "./lib/tasks.ts";

const { values: v } = parseArgs({
  options: {
    mode: { type: "string", default: "fake" },
    tasks: { type: "string" },
    repeats: { type: "string", default: "2" },
    seed: { type: "string", default: "review-pilot-1" },
    out: { type: "string" },
    "timeout-min": { type: "string", default: "20" },
    "fake-profile": { type: "string", default: "fixer" },
    "confirm-spend": { type: "boolean", default: false },
    proof: { type: "boolean", default: false },
    "retry-no-data": { type: "boolean", default: false },
    report: { type: "string" },
  },
});

function fail(message: string, code = 2): never {
  process.stderr.write(`${message}\n`);
  process.exit(code);
}

async function printReport(dir: string, repeats: number): Promise<void> {
  const records = await readRecords(join(dir, "results.jsonl"));
  if (records.length === 0) fail(`no results in ${dir}`);
  let text = `As recorded by the runner:\n\n${renderSummary(records, repeats)}\n\n${renderPerTask(records, repeats)}\n`;
  const auditFile = join(dir, "audit.json");
  if (existsSync(auditFile)) {
    const audited = applyAudit(latestRecords(records), JSON.parse(await readFile(auditFile, "utf8")) as AuditEntry[]);
    text += `\nAfter the manual audit (audit.json):\n\n${renderSummary(audited, repeats)}\n\n${renderPerTask(audited, repeats)}\n`;
  }
  await writeFile(join(dir, "results.md"), text);
  await writeFile(join(dir, "summary.json"), JSON.stringify(latestRecords(records), null, 2));
  process.stdout.write(text);
}

const repeats = Number(v.repeats);
if (!Number.isInteger(repeats) || repeats < 1 || repeats > 2) fail("--repeats must be 1 or 2 (the pilot is capped at 48 reviews)");
if (v.mode !== "fake" && v.mode !== "real") fail("--mode must be fake or real");
const timeoutMin = Number(v["timeout-min"]);
if (!Number.isFinite(timeoutMin) || timeoutMin <= 0 || timeoutMin > 120) fail("--timeout-min must be a number from 0 to 120");

if (v.report !== undefined) {
  await printReport(v.report, repeats);
  process.exit(0);
}

let tasks = await loadTasks();
if (v.tasks !== undefined) {
  const want = v.tasks.split(",").map((s) => s.trim());
  const missing = want.filter((id) => !tasks.some((t) => t.id === id));
  if (missing.length > 0) fail(`unknown task(s): ${missing.join(", ")}; known: ${tasks.map((t) => t.id).join(", ")}`);
  tasks = tasks.filter((t) => want.includes(t.id));
}
const runRepeats = v.proof ? 1 : repeats;
let plan = planReviews(tasks, runRepeats, v.seed);
if (v.proof) {
  // The proof is one review: the adversarial arm on the first task asked for (the default task is `shipping`).
  const proofTask = v.tasks === undefined ? (tasks.find((t) => t.id === "shipping") ?? tasks[0]) : tasks[0];
  const one = plan.find((p) => p.task.id === proofTask?.id && p.arm === "adversarial");
  if (one === undefined) fail("no task for the proof run");
  plan = [one];
}

let executor: Executor;
let outDir: string;
if (v.mode === "fake") {
  const profile = v["fake-profile"] as FakeProfile;
  if (!FAKE_PROFILES.includes(profile)) fail(`--fake-profile must be one of: ${FAKE_PROFILES.join(", ")}`);
  if (v["confirm-spend"]) process.stderr.write("note: --confirm-spend is ignored in fake mode\n");
  executor = new FakeExecutor(profile);
  outDir = v.out ?? join(PILOT_DIR, "results", "fake");
} else {
  process.stdout.write(
    `Real mode: ${String(plan.length)} review(s) with kiro-cli and ${REAL_MODEL}, one at a time, each stopped after ${String(timeoutMin)} minutes. ` +
      `The pilot is capped at ${String(MAX_REVIEWS)} reviews. This spends provider credits.\n`,
  );
  if (!v["confirm-spend"]) fail("Real mode calls a paid model. Nothing was started. Re-run with --confirm-spend to accept this spend.");
  try {
    executor = createRealExecutor({ confirmSpend: true });
  } catch (err) {
    if (err instanceof RealRunRefused) fail(err.message);
    throw err;
  }
  outDir = v.out ?? join(PILOT_DIR, "results", v.proof ? "proof" : "real");
  await mkdir(outDir, { recursive: true });
  const kiro = await runProcess({ command: "kiro-cli", args: ["--version"], cwd: PILOT_DIR, timeoutMs: 30_000 }).catch(() => null);
  const head = await runProcess({ command: "git", args: ["rev-parse", "HEAD"], cwd: PILOT_DIR, timeoutMs: 30_000 }).catch(() => null);
  await writeFile(
    join(outDir, "meta.json"),
    JSON.stringify(
      {
        startedAt: new Date().toISOString(),
        model: REAL_MODEL,
        provider: "kiro-cli",
        kiroCli: kiro?.stdout.trim() ?? null,
        node: process.version,
        commit: head?.stdout.trim() ?? null,
        seed: v.seed,
        repeats: runRepeats,
        timeoutMin,
        plannedReviews: plan.length,
        adversarialSectionSha256: createHash("sha256").update(ADVERSARIAL_SECTION).digest("hex"),
        proof: v.proof,
      },
      null,
      2,
    ),
  );
}

const records = await runPilot({
  executor,
  plan,
  outDir,
  timeoutMs: timeoutMin * 60_000,
  retryNoData: v["retry-no-data"],
  onProgress: (l) => process.stderr.write(`${l}\n`),
});
process.stdout.write(`${String(records.length)} review(s) run. Results: ${join(outDir, "results.jsonl")}\n`);
await printReport(outDir, runRepeats);
