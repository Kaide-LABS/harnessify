// Control fixtures for the grader (section 8.2): 6 specs, 3 with a planted seam gap and 3 clean (with decoys). The grader's grades are void
// unless it flags all 3 planted gaps and at most 1 clean spec. Each fixture folder holds spec.md, meta.json and, for the canned (no model) run,
// reader-a.json and reader-b.json: what a cold reader of Part A / Part B answered. A real run ignores the canned files and asks real readers.
import { readdir, readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { gradeSpec } from "./grader.ts";
import type { Grade, ReaderCall } from "./grader.ts";

export const FIXTURES_DIR = join(dirname(fileURLToPath(import.meta.url)), "fixtures");
export const REQUIRED_GAPS_FOUND = 3;
export const MAX_FALSE_ALARMS = 1;

const Meta = z.strictObject({ expect: z.enum(["gap", "clean"]), task: z.string(), note: z.string() });
export interface ControlFixture {
  readonly id: string;
  readonly expect: "gap" | "clean";
  readonly note: string;
  readonly spec: string;
  readonly readerA: string;
  readonly readerB: string;
}

export async function loadControls(dir: string = FIXTURES_DIR): Promise<ControlFixture[]> {
  const ids = (await readdir(dir, { withFileTypes: true })).filter((e) => e.isDirectory()).map((e) => e.name).sort();
  return Promise.all(
    ids.map(async (id) => {
      const meta = Meta.parse(JSON.parse(await readFile(join(dir, id, "meta.json"), "utf8")));
      const read = (f: string): Promise<string> => readFile(join(dir, id, f), "utf8");
      return { id, expect: meta.expect, note: meta.note, spec: await read("spec.md"), readerA: await read("reader-a.json"), readerB: await read("reader-b.json") };
    }),
  );
}

/** The canned reader of one fixture: replies with the recorded answer of the role it is asked for. No model is called. */
export function cannedCall(f: ControlFixture): ReaderCall {
  return (_prompt, role) => Promise.resolve(role === "A" ? f.readerA : f.readerB);
}

export interface ControlResult {
  readonly planted: number;
  readonly gapsFound: number;
  readonly clean: number;
  readonly falseAlarms: number;
  /** True only when every planted gap was found, at most MAX_FALSE_ALARMS clean specs were flagged and every fixture was graded. */
  readonly pass: boolean;
  readonly perFixture: readonly { readonly id: string; readonly expect: "gap" | "clean"; readonly hasGap: boolean | null; readonly status: Grade["status"] }[];
}

export async function runControls(fixtures: readonly ControlFixture[], callFor: (f: ControlFixture) => ReaderCall, template: string): Promise<ControlResult> {
  const perFixture: { id: string; expect: "gap" | "clean"; hasGap: boolean | null; status: Grade["status"] }[] = [];
  for (const f of fixtures) {
    const g = await gradeSpec(f.spec, callFor(f), null, template);
    perFixture.push({ id: f.id, expect: f.expect, hasGap: g.hasGap, status: g.status });
  }
  const planted = perFixture.filter((p) => p.expect === "gap");
  const clean = perFixture.filter((p) => p.expect === "clean");
  const gapsFound = planted.filter((p) => p.hasGap === true).length;
  const falseAlarms = clean.filter((p) => p.hasGap === true).length;
  const allGraded = perFixture.every((p) => p.hasGap !== null);
  return { planted: planted.length, gapsFound, clean: clean.length, falseAlarms, perFixture, pass: allGraded && planted.length === REQUIRED_GAPS_FOUND && gapsFound === REQUIRED_GAPS_FOUND && falseAlarms <= MAX_FALSE_ALARMS };
}
