// The spec-only pilot loop for slice A: arm A0 only (today's single-agent spec plus the contract rules), no builds.
//   generate a spec -> blind it -> two cold readers -> gap yes/no; M7 metrics; then the numeric lines (m7.ts).
// The grader must pass its controls first; if it does not, every gap-based line is NO DATA.
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { makeTextCall } from "../../src/dispatch/text-call.ts";
import type { ProviderId } from "../../src/domain/run.ts";
import type { TaskDef } from "../lib/types.ts";
import { loadControls, runControls, cannedCall } from "./controls.ts";
import type { ControlResult } from "./controls.ts";
import { blindSpec, gradeSpec, loadReaderPrompt } from "./grader.ts";
import type { Grade, ReaderCall } from "./grader.ts";
import { generateFake, generateReal } from "./generate.ts";
import type { GeneratedSpec, SpecProfile } from "./generate.ts";
import { scorePilot, specMetrics } from "./m7.ts";
import type { PilotScore, SpecRecord } from "./m7.ts";
import { loadAnswerSheet } from "./tasks.ts";

/** FAKE reader: answers from the Contract section of the prompt (its bullet lines), and when there is none, invents its own name. Plumbing only. */
export function simulatedReader(): ReaderCall {
  return (prompt, role) => {
    const contract = prompt.split("=== CONTRACT BETWEEN PARTS ===")[1] ?? "";
    const items = contract
      .split("\n")
      .map((l) => /^\s*-\s+`?([^`|]+?)`?\s*\|\s*([^|]+?)\s*\|/.exec(l))
      .filter((m): m is RegExpExecArray => m !== null)
      .map((m) => ({ name: m[1] as string, shape: m[2] as string }));
    return Promise.resolve(JSON.stringify({ items: items.length > 0 ? items : [{ name: `shared shape as ${role} guesses it`, shape: `the ${role} reader's own idea` }] }));
  };
}

/** REAL reader: a text call to one provider, from an empty folder, so the reader has nothing but the prompt. */
export function realReader(provider: ProviderId, timeoutMs: number): ReaderCall {
  const call = makeTextCall();
  return async (prompt) => {
    const cwd = await mkdtemp(join(tmpdir(), "osa-cold-reader-"));
    const r = await call(provider, { prompt, cwd, timeoutMs, tier: "research-grade", webSearch: false, modelOverride: null }, "spec-pilot-cold-reader");
    if (!r.outcome.ok || r.outcome.text === null) throw new Error(r.outcome.failure?.message ?? "reader call failed");
    return r.outcome.text;
  };
}

export interface PilotOptions {
  readonly mode: "fake" | "real";
  readonly tasks: readonly TaskDef[];
  readonly repeats: number;
  readonly profile: SpecProfile;
  readonly seats: number;
  /** Real mode: the two providers that write the specs. */
  readonly providers: readonly [ProviderId, ProviderId] | null;
  /** Real mode: the provider that reads and grades; should not be one that wrote the specs when another exists. */
  readonly grader: ProviderId | null;
  readonly timeoutMs: number;
  readonly onProgress?: (line: string) => void;
}

export interface PilotRow {
  readonly record: SpecRecord;
  readonly grade: Grade;
  readonly specSha: string;
  readonly repoDir: string;
}

export interface PilotResult {
  readonly controls: ControlResult;
  readonly rows: readonly PilotRow[];
  readonly score: PilotScore;
}

export async function runSpecPilot(o: PilotOptions): Promise<PilotResult> {
  const template = await loadReaderPrompt();
  const reader = o.mode === "fake" ? simulatedReader() : realReader(o.grader ?? "claude-code", o.timeoutMs);
  const fixtures = await loadControls();
  o.onProgress?.(`grader controls (${String(fixtures.length)} fixtures)`);
  const controls = await runControls(fixtures, o.mode === "fake" ? cannedCall : () => reader, template);
  const rows: PilotRow[] = [];
  for (const task of o.tasks) {
    const sheet = await loadAnswerSheet(task);
    for (let repeat = 0; repeat < o.repeats; repeat++) {
      o.onProgress?.(`A0 ${task.id} #${String(repeat + 1)}`);
      let gen: GeneratedSpec;
      if (o.mode === "fake") gen = await generateFake(task, sheet, o.profile, repeat);
      else {
        if (o.providers === null) throw new Error("real mode needs two providers");
        gen = await generateReal(task, { providers: o.providers, seats: o.seats, timeoutMs: o.timeoutMs });
      }
      const blind = blindSpec(gen.specMd);
      const grade = controls.pass ? await gradeSpec(blind, reader, sheet, template) : { status: "not-gradable" as const, hasGap: null, gaps: [], sheetNamed: 0, sheetTotal: 0, note: "The grader failed its controls: grades are void." };
      const m = specMetrics(gen.specMd);
      rows.push({
        record: { arm: "A0", task: task.id, repeat, gap: grade.hasGap, bytes: m.bytes, densityPerK: m.densityPerK, hedgePerK: m.hedgePerK, riskyCount: m.riskyCount, declaredNotIndependent: m.notIndependent, tokens: gen.tokens, wallMs: gen.wallMs },
        grade,
        specSha: (await import("node:crypto")).createHash("sha256").update(gen.specMd).digest("hex").slice(0, 12),
        repoDir: gen.repoDir,
      });
    }
  }
  const score = scorePilot({ records: rows.map((r) => r.record), graderValid: controls.pass, twoProviders: o.mode === "real" && o.providers !== null && o.providers[0] !== o.providers[1], repeatsPerTask: o.repeats });
  return { controls, rows, score };
}
