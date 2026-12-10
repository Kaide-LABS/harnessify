// The benchmark entry point.
//   node bench/run.ts                       fake mode: no model, synthetic numbers, checks the harness (default)
//   node bench/run.ts --mode real --providers codex-cli,claude-code [--confirm-spend]
//                                           real mode: prints an estimate, then refuses to start unless --confirm-spend is given
// Options: --tasks a,b  --repeats N  --out DIR  --seed TEXT  --fake-profile typical|token-heavy|defect|no-engage
//          --usd-per-mtok N  --timeout-min N (per OSA build, default 60; raise it for the larger tasks)  --proof (only the smallest task, once)
// Larger tasks live in bench/tasks-large and run only when named, e.g. --tasks exprlang.
import { parseArgs } from "node:util";
import { join } from "node:path";
import { BENCH_DIR, LARGE_TASKS_DIR, loadAllTasks, smallestTask } from "./lib/tasks.ts";
import { FAKE_PROFILES } from "./lib/fake.ts";
import type { FakeProfile } from "./lib/fake.ts";
import { DEFAULT_USD_PER_MTOK, estimateSpend, parseProviders, renderEstimate } from "./lib/real.ts";
import { buildReport, runBench, writeResults } from "./lib/runner.ts";

const { values: v } = parseArgs({
  options: {
    mode: { type: "string", default: "fake" },
    tasks: { type: "string" },
    repeats: { type: "string", default: "1" },
    out: { type: "string" },
    seed: { type: "string", default: "bench-1" },
    "fake-profile": { type: "string", default: "typical" },
    providers: { type: "string" },
    "confirm-spend": { type: "boolean", default: false },
    "usd-per-mtok": { type: "string", default: String(DEFAULT_USD_PER_MTOK) },
    "timeout-min": { type: "string", default: "60" },
    proof: { type: "boolean", default: false },
    research: { type: "boolean", default: false },
    premortem: { type: "boolean", default: false },
    "overlap-review": { type: "boolean", default: false },
    "part-reviewers": { type: "boolean", default: false },
    seats: { type: "string", default: "1" },
    model: { type: "string" },
  },
});

function fail(message: string, code = 2): never {
  process.stderr.write(`${message}\n`);
  process.exit(code);
}

const mode = v.mode;
if (mode !== "fake" && mode !== "real") fail("--mode must be fake or real");
const repeats = Number(v.repeats);
if (!Number.isInteger(repeats) || repeats < 1 || repeats > 20) fail("--repeats must be an integer from 1 to 20");
const profile = v["fake-profile"] as FakeProfile;
if (!FAKE_PROFILES.includes(profile)) fail(`--fake-profile must be one of: ${FAKE_PROFILES.join(", ")}`);

let tasks = await loadAllTasks();
if (v.tasks !== undefined) {
  const want = v.tasks.split(",").map((s) => s.trim());
  // Ids not among the default tasks may name a task in bench/tasks-large (never run unless asked for by id).
  const large = want.some((id) => !tasks.some((t) => t.id === id)) ? await loadAllTasks(LARGE_TASKS_DIR).catch(() => []) : [];
  const known = [...tasks, ...large];
  const missing = want.filter((id) => !known.some((t) => t.id === id));
  if (missing.length > 0) fail(`unknown task(s): ${missing.join(", ")}; known: ${known.map((t) => t.id).join(", ")}`);
  tasks = known.filter((t) => want.includes(t.id));
}
if (v.proof) tasks = [smallestTask(tasks)];
const runs = v.proof ? 1 : repeats;

let providers: ReturnType<typeof parseProviders> | null = null;
if (mode === "real") {
  const usd = Number(v["usd-per-mtok"]);
  if (!Number.isFinite(usd) || usd <= 0) fail("--usd-per-mtok must be a positive number");
  process.stdout.write(`${renderEstimate(estimateSpend(tasks, runs, usd))}\n`);
  if (!v["confirm-spend"]) fail("Real mode calls paid model providers. Nothing was started. Re-run with --confirm-spend to accept this spend.");
  if (v.providers === undefined) fail("real mode needs --providers <a>,<b> (two providers) or <a> (one provider on both seats: use --seats 2 and --model <name>)");
  try {
    providers = parseProviders(v.providers);
  } catch (err) {
    fail(err instanceof Error ? err.message : String(err));
  }
} else if (v["confirm-spend"] || v.providers !== undefined) {
  process.stderr.write("note: --providers and --confirm-spend are ignored in fake mode\n");
}

const rows = await runBench({
  mode,
  tasks,
  repeats: runs,
  seed: v.seed,
  fakeProfile: profile,
  providers,
  timeoutMs: Number(v["timeout-min"]) * 60_000,
  layers: { research: v.research, premortem: v.premortem, overlapReview: v["overlap-review"], partReviewers: v["part-reviewers"], seats: Number(v.seats), ...(v.model !== undefined ? { providerModel: v.model } : {}) },
  onProgress: (l) => process.stderr.write(`running ${l}\n`),
});
const notes =
  mode === "fake"
    ? ["FAKE MODE: no model was called. Wall times and tokens are synthetic and say nothing about the swarm; this output only shows the harness works."]
    : [
        `Real providers: ${providers?.join(" + ") ?? ""}. The swarm ran with a benchmark-only gate record written to a temporary file (OSA_PARALLEL_GATE); the real gate (three real runs) was not earned for this build.`,
        `Stages around the build: research ${v.research ? "ON" : "OFF"}, pre-mortem ${v.premortem ? "ON" : "OFF"} (default off: the swarm is a build-layer feature, and the pre-mortem's fix phases run one after another).`,
        `${String(runs)} run(s) per variant per task. Fewer than 3 repeats is not enough for a claim (docs/osa/MEASURING.md).`,
      ];
const report = buildReport(rows, mode === "fake" ? "Swarm benchmark (fake mode)" : "Swarm benchmark (real providers)", notes);
const out = v.out ?? join(BENCH_DIR, "results", mode);
await writeResults(out, rows, report);
process.stdout.write(`${report.markdown}\nWrote ${join(out, "results.md")} and results.json\n`);
process.exitCode = report.comparison.overall === "PASS" ? 0 : 1;
