// Runs root: <repo>/.osa/runs/<run-id> (eventsPath in src/osa/events.ts), not <cwd>/runs, which holds only tracked artifacts.
// EVENT_LOG = events.jsonl, one {schema_version, at, run_id, event, data} object per line (src/osa/events.ts).
// FINAL_STATE = mcp-result.json {finished_at, report, error, cancelled} (launchRunJob / osa_cancel in src/mcp/tools/osa.ts); CLI foreground runs write none.
// VERIFICATION.tests = result of the last entry in suite-runs.json ("passed" / "failed"); typecheck has no existing record.
// VERIFICATION.reviewVerdict = report.review.level from mcp-result.json, verbatim.
// stage = report.stage from mcp-result.json, else the latest stage in progress.json.

import { readFile, stat } from "node:fs/promises";
import { join, resolve } from "node:path";
import { isValidRunId } from "./route.ts";

export type RunStatus = "running" | "completed" | "failed" | "cancelled";
export type CheckState = "passed" | "failed" | "not recorded";

export interface VerificationView {
  tests: CheckState;
  typecheck: CheckState;
  reviewVerdict: string;
}

export interface RunSnapshot {
  runId: string;
  folder: string;
  status: RunStatus;
  stage: string | null;
  eventCount: number;
  lastEventType: string | null;
  verification: VerificationView;
}

export const EVENT_LOG = "events.jsonl";
export const FINAL_STATE = "mcp-result.json";
export const SUITE_RUNS = "suite-runs.json";
export const PROGRESS = "progress.json";
export const NOT_RECORDED = "not recorded";

export function eventLogPath(folder: string): string {
  return join(folder, EVENT_LOG);
}

async function readText(path: string): Promise<string | null> {
  try {
    return await readFile(path, "utf8");
  } catch {
    return null;
  }
}

async function readJsonObject(path: string): Promise<Record<string, unknown> | null> {
  const text = await readText(path);
  if (text === null) return null;
  try {
    const v: unknown = JSON.parse(text);
    return typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function asObject(v: unknown): Record<string, unknown> | null {
  return typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
}

function statusFromFinal(final: Record<string, unknown> | null): RunStatus {
  if (final === null || typeof final["finished_at"] !== "string") return "running";
  if (final["cancelled"] === true) return "cancelled";
  if (typeof final["error"] === "string") return "failed";
  const report = asObject(final["report"]);
  return report !== null && report["ok"] === true ? "completed" : "failed";
}

function testsState(suite: Record<string, unknown> | null): CheckState {
  const runs = suite?.["runs"];
  if (!Array.isArray(runs) || runs.length === 0) return "not recorded";
  const result = asObject(runs[runs.length - 1])?.["result"];
  return result === "passed" ? "passed" : result === "failed" ? "failed" : "not recorded";
}

function stageFromProgress(progress: Record<string, unknown> | null): string | null {
  if (progress === null) return null;
  let best: string | null = null;
  let bestAt = "";
  for (const [key, value] of Object.entries(progress)) {
    if (key === "schema_version" || key === "run_id" || key === "updated_at" || typeof value !== "string") continue;
    if (value >= bestAt) {
      best = key;
      bestAt = value;
    }
  }
  return best;
}

function countEvents(text: string | null): { count: number; last: string | null } {
  if (text === null) return { count: 0, last: null };
  let count = 0;
  let last: string | null = null;
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (line === "") continue;
    count += 1;
    try {
      const ev = asObject(JSON.parse(line))?.["event"];
      last = typeof ev === "string" ? ev : last;
    } catch {
      // A malformed line still counts as an event line.
    }
  }
  return { count, last };
}

export async function readRunSnapshot(runsDir: string, runId: string): Promise<RunSnapshot | null> {
  if (!isValidRunId(runId)) return null;
  const folder = resolve(runsDir, runId);
  try {
    if (!(await stat(folder)).isDirectory()) return null;
  } catch {
    return null;
  }
  const final = await readJsonObject(join(folder, FINAL_STATE));
  const status = statusFromFinal(final);
  const report = status === "running" ? null : asObject(final?.["report"]);
  const review = asObject(report?.["review"]);
  const verdict = review?.["level"];
  const events = countEvents(await readText(eventLogPath(folder)));
  const reportStage = report?.["stage"];
  return {
    runId,
    folder,
    status,
    stage: typeof reportStage === "string" ? reportStage : stageFromProgress(await readJsonObject(join(folder, PROGRESS))),
    eventCount: events.count,
    lastEventType: events.last,
    verification: {
      tests: testsState(await readJsonObject(join(folder, SUITE_RUNS))),
      typecheck: "not recorded",
      reviewVerdict: typeof verdict === "string" && verdict !== "" ? verdict : NOT_RECORDED,
    },
  };
}
