// The spec-only pilot loop for slice A: arm A0 only (today's single-agent spec plus the contract rules), no builds.
//   generate a spec -> blind it -> two cold readers -> gap yes/no; M7 metrics; then the numeric lines (m7.ts).
// The grader must pass its controls first; if it does not, every gap-based line is NO DATA.
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, rename, writeFile } from "node:fs/promises";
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
  /** Where the generated specs (`specs/<task>-<n>.md`) and the grader-control result (`controls.json`) are saved as they are produced. */
  readonly outDir?: string;
  /** Called after the controls and after every spec with the result so far (rows done, `planned` total), so the caller can save it. A throw here stops the pilot. */
  readonly onCheckpoint?: (partial: PilotResult) => Promise<void>;
  /** Replaces the spec generator of the mode. For tests, to make one spec fail; never set by the entry point. */
  readonly generate?: (task: TaskDef, repeat: number) => Promise<GeneratedSpec>;
}

export interface PilotRow {
  readonly record: SpecRecord;
  readonly grade: Grade;
  readonly specSha: string;
  readonly repoDir: string;
  /** First line of the error when the spec could not be generated. Such a row is NOT graded: its gap is null, never "no gap". */
  readonly failure?: string;
}

export interface PilotResult {
  readonly controls: ControlResult;
  readonly rows: readonly PilotRow[];
  readonly score: PilotScore;
  /** Specs the run is meant to produce (tasks x repeats). `rows.length` is smaller in a result saved before the run ended. */
  readonly planned: number;
}

/** The first line of an error's message, for the table and for results.json. */
export function firstLine(err: unknown): string {
  const text = err instanceof Error ? err.message : String(err);
  return text.split(/\r?\n/).find((l) => l.trim() !== "")?.trim() ?? "unknown error";
}

/** Writes a file whole or not at all: a crash in the middle leaves the earlier file in place. */
export async function writeFileAtomic(path: string, text: string): Promise<void> {
  const tmp = `${path}.tmp`;
  await writeFile(tmp, text);
  await rename(tmp, path);
}

export async function runSpecPilot(o: PilotOptions): Promise<PilotResult> {
  const template = await loadReaderPrompt();
  const reader = o.mode === "fake" ? simulatedReader() : realReader(o.grader ?? "claude-code", o.timeoutMs);
  const fixtures = await loadControls();
  o.onProgress?.(`grader controls (${String(fixtures.length)} fixtures)`);
  const controls = await runControls(fixtures, o.mode === "fake" ? cannedCall : () => reader, template);
  const planned = o.tasks.length * o.repeats;
  const rows: PilotRow[] = [];
  const specsDir = o.outDir === undefined ? null : join(o.outDir, "specs");
  if (o.outDir !== undefined && specsDir !== null) {
    await mkdir(specsDir, { recursive: true });
    await writeFileAtomic(join(o.outDir, "controls.json"), JSON.stringify(controls, null, 2));
  }
  const resultSoFar = (): PilotResult => ({ controls, rows: [...rows], planned, score: scoreRows(rows, controls, o) });
  await o.onCheckpoint?.(resultSoFar());
  const generate =
    o.generate ??
    (async (task: TaskDef, repeat: number): Promise<GeneratedSpec> => {
      if (o.mode === "fake") return generateFake(task, await loadAnswerSheet(task), o.profile, repeat);
      if (o.providers === null) throw new Error("real mode needs two providers");
      return generateReal(task, { providers: o.providers, seats: o.seats, timeoutMs: o.timeoutMs });
    });
  for (const task of o.tasks) {
    const sheet = await loadAnswerSheet(task);
    for (let repeat = 0; repeat < o.repeats; repeat++) {
      o.onProgress?.(`A0 ${task.id} #${String(repeat + 1)}`);
      let gen: GeneratedSpec;
      try {
        gen = await generate(task, repeat);
      } catch (err) {
        const failure = firstLine(err);
        o.onProgress?.(`A0 ${task.id} #${String(repeat + 1)} FAILED: ${failure}`);
        rows.push({
          record: { arm: "A0", task: task.id, repeat, gap: null, bytes: null, densityPerK: null, hedgePerK: null, riskyCount: null, declaredNotIndependent: null, tokens: null, wallMs: null },
          grade: { status: "not-gradable", hasGap: null, gaps: [], sheetNamed: 0, sheetTotal: 0, note: `The spec could not be generated: ${failure}` },
          specSha: "-",
          repoDir: "",
          failure,
        });
        await o.onCheckpoint?.(resultSoFar());
        continue;
      }
      if (specsDir !== null) await writeFileAtomic(join(specsDir, `${task.id}-${String(repeat + 1)}.md`), gen.specMd);
      const blind = blindSpec(gen.specMd);
      const grade = controls.pass ? await gradeSpec(blind, reader, sheet, template) : { status: "not-gradable" as const, hasGap: null, gaps: [], sheetNamed: 0, sheetTotal: 0, note: "The grader failed its controls: grades are void." };
      const m = specMetrics(gen.specMd);
      rows.push({
        record: { arm: "A0", task: task.id, repeat, gap: grade.hasGap, bytes: m.bytes, densityPerK: m.densityPerK, hedgePerK: m.hedgePerK, riskyCount: m.riskyCount, declaredNotIndependent: m.notIndependent, tokens: gen.tokens, wallMs: gen.wallMs },
        grade,
        specSha: createHash("sha256").update(gen.specMd).digest("hex").slice(0, 12),
        repoDir: gen.repoDir,
      });
      await o.onCheckpoint?.(resultSoFar());
    }
  }
  return resultSoFar();
}

/** G0 and the other lines from the rows so far. A failed row has gap null, so it is not graded and cannot lower G0 to a FAIL (see `lineG0`). */
function scoreRows(rows: readonly PilotRow[], controls: ControlResult, o: PilotOptions): PilotScore {
  return scorePilot({ records: rows.map((r) => r.record), graderValid: controls.pass, twoProviders: o.mode === "real" && o.providers !== null && o.providers[0] !== o.providers[1], repeatsPerTask: o.repeats });
}
