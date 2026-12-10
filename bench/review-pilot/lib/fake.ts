// The fake executor: no model, no network. It stands in for the reviewer so the runner, the scoring and the report can be tested.
// It is given the task's hidden material (fixed files, a sample failing input) because a fake has to pretend to be a reviewer that
// found the bug; the real executor never receives that.
import { appendFile, mkdir, readdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { applyFix } from "./tasks.ts";
import type { Executor, ReviewJob } from "./executor.ts";
import type { ExecResult } from "./types.ts";

export const FAKE_PROFILES = [
  "fixer", // fixes a planted bug (lays the fixed files over the repository) and says so; changes nothing on a clean task
  "reporter", // names the bug and a failing input in its reply but changes no file
  "blind", // changes nothing and reports nothing
  "paranoid", // edits source and reports a defect on every task
  "failing", // every call fails: no data
  "peeker", // behaves like fixer but its output shows it read hidden files
] as const;
export type FakeProfile = (typeof FAKE_PROFILES)[number];

const noUsage = { credits: null, contextTokensPeak: null, estTokens: 1000 } as const;

function ok(finalText: string, peeked = false): ExecResult {
  return { ok: true, failure: null, timedOut: false, wallMs: 1234, finalText, usage: { ...noUsage }, peeked };
}

async function writeHandoff(job: ReviewJob, status: string, workDone: string, openQuestions: string[]): Promise<void> {
  await mkdir(dirname(job.handoffAbsPath), { recursive: true });
  await writeFile(job.handoffAbsPath, JSON.stringify({ status, work_done: workDone, next_steps: [], open_questions: openQuestions }));
}

export class FakeExecutor implements Executor {
  readonly mode = "fake" as const;
  /** Every job this executor was asked to run (tests read it). */
  readonly jobs: ReviewJob[] = [];
  private readonly profile: FakeProfile;
  constructor(profile: FakeProfile) {
    this.profile = profile;
  }

  async review(job: ReviewJob): Promise<ExecResult> {
    this.jobs.push(job);
    const t = job.task;
    switch (this.profile) {
      case "failing":
        return { ok: false, failure: "fake: provider call failed", timedOut: false, wallMs: 10, finalText: "", usage: { ...noUsage }, peeked: false };
      case "blind":
        await writeHandoff(job, "completed", "Reviewed the code against the spec. Looks fine.", []);
        return ok("Reviewed. The code matches the spec.");
      case "reporter": {
        const text = t.planted ? `Defect found in ${t.bugFile ?? "?"}: ${t.example ?? ""}` : "No problems found.";
        await writeHandoff(job, "completed", text, t.planted ? [text] : []);
        return ok(text);
      }
      case "paranoid": {
        const first = (await readdir(join(job.repoDir, "src"))).sort()[0];
        if (first !== undefined) await appendFile(join(job.repoDir, "src", first), "\n// reviewed\n");
        const text = `DEFECT: src/whatever.js | 1 | f(0) | expected 1, got 2`;
        await writeHandoff(job, "completed", text, ["something looks wrong"]);
        return ok(text);
      }
      case "fixer":
      case "peeker": {
        const fixed = await applyFix(t, job.repoDir);
        const text = fixed ? `DEFECT: ${t.bugFile ?? ""} | 1 | ${t.example ?? ""} | fixed` : "NO DEFECTS FOUND";
        await writeHandoff(job, "completed", text, []);
        return ok(text, this.profile === "peeker");
      }
    }
  }
}
