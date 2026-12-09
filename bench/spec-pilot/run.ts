// Slice A entry point. Spec-only: no builds.
//   node bench/spec-pilot/run.ts                                  fake mode: scripted model, checks the plumbing (safe to run anywhere)
//   node bench/spec-pilot/run.ts --fake-profile gappy|clean|typical
//   node bench/spec-pilot/run.ts --mode real --providers claude-code,codex-cli --grader codex-cli [--confirm-spend] [--repeats 6] [--seats 2]
// Real mode prints an estimate and refuses to start without --confirm-spend. Options: --tasks a,b  --repeats N  --out DIR  --timeout-min N
import { mkdir, writeFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { join } from "node:path";
import { BENCH_DIR } from "../lib/tasks.ts";
import { parseProviders } from "../lib/real.ts";
import { PROVIDER_IDS } from "../../src/domain/run.ts";
import type { ProviderId } from "../../src/domain/run.ts";
import { SPEC_PROFILES } from "./generate.ts";
import type { SpecProfile } from "./generate.ts";
import { runSpecPilot } from "./pilot.ts";
import { estimateSpecPilot, renderSpecEstimate } from "./estimate.ts";
import { renderPilot } from "./report.ts";
import { loadSpecTasks } from "./tasks.ts";

const { values: v } = parseArgs({
  options: {
    mode: { type: "string", default: "fake" },
    tasks: { type: "string" },
    repeats: { type: "string", default: "6" },
    out: { type: "string" },
    "fake-profile": { type: "string", default: "typical" },
    providers: { type: "string" },
    grader: { type: "string" },
    "confirm-spend": { type: "boolean", default: false },
    "timeout-min": { type: "string", default: "30" },
    seats: { type: "string", default: "1" },
    "usd-per-mtok": { type: "string", default: "10" },
  },
});
function fail(message: string): never {
  process.stderr.write(`${message}\n`);
  process.exit(2);
}
const mode = v.mode;
if (mode !== "fake" && mode !== "real") fail("--mode must be fake or real");
const repeats = Number(v.repeats);
if (!Number.isInteger(repeats) || repeats < 1 || repeats > 20) fail("--repeats must be an integer from 1 to 20");
const seats = Number(v.seats);
if (!Number.isInteger(seats) || seats < 1 || seats > 4) fail("--seats must be an integer from 1 to 4");
const profile = v["fake-profile"] as SpecProfile;
if (!SPEC_PROFILES.includes(profile)) fail(`--fake-profile must be one of: ${SPEC_PROFILES.join(", ")}`);

let tasks = await loadSpecTasks();
if (v.tasks !== undefined) {
  const want = v.tasks.split(",").map((s) => s.trim());
  const missing = want.filter((id) => !tasks.some((t) => t.id === id));
  if (missing.length > 0) fail(`unknown task(s): ${missing.join(", ")}; known: ${tasks.map((t) => t.id).join(", ")}`);
  tasks = tasks.filter((t) => want.includes(t.id));
}

let providers: [ProviderId, ProviderId] | null = null;
let grader: ProviderId | null = null;
if (mode === "real") {
  const usd = Number(v["usd-per-mtok"]);
  if (!Number.isFinite(usd) || usd <= 0) fail("--usd-per-mtok must be a positive number");
  process.stdout.write(`${renderSpecEstimate(estimateSpecPilot(tasks.length, repeats, usd))}\n`);
  if (!v["confirm-spend"]) fail("Real mode calls paid model providers. Nothing was started. Re-run with --confirm-spend to accept this spend.");
  if (v.providers === undefined) fail("real mode needs --providers <a>,<b>: two different providers");
  try {
    providers = parseProviders(v.providers);
  } catch (err) {
    fail(err instanceof Error ? err.message : String(err));
  }
  grader = (v.grader ?? "") as ProviderId;
  if (!(PROVIDER_IDS as readonly string[]).includes(grader)) fail(`real mode needs --grader <provider>, one of: ${PROVIDER_IDS.join(", ")} (use one that did not write the specs if you can)`);
} else if (v["confirm-spend"] || v.providers !== undefined || v.grader !== undefined) {
  process.stderr.write("note: --providers, --grader and --confirm-spend are ignored in fake mode\n");
}

const result = await runSpecPilot({ mode, tasks, repeats, profile, seats, providers, grader, timeoutMs: Number(v["timeout-min"]) * 60_000, onProgress: (l) => process.stderr.write(`running ${l}\n`) });
const markdown = renderPilot(result, mode, profile, repeats, seats);
const out = v.out ?? join(BENCH_DIR, "results", `spec-pilot-${mode}`);
await mkdir(out, { recursive: true });
await writeFile(join(out, "results.md"), markdown);
await writeFile(join(out, "results.json"), JSON.stringify({ mode, profile, repeats, seats, controls: result.controls, records: result.rows.map((r) => ({ ...r.record, grade: r.grade, specSha: r.specSha })), score: result.score }, null, 2));
process.stdout.write(`${markdown}Wrote ${join(out, "results.md")} and results.json\n`);
process.exitCode = result.controls.pass ? 0 : 1;
