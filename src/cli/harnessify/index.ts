import { isVerb, parseVerb } from "./route.ts";
import { eventLogPath, readRunSnapshot } from "./run-store.ts";
import type { RunSnapshot } from "./run-store.ts";
import { EventTailer } from "./tailer.ts";
import { renderEventLine, renderFinalLine, renderSnapshotJson, renderStatus, renderUnknownJson, renderWatchJson } from "./render.ts";

export { isHarnessifyCommand } from "./route.ts";
export { readRunSnapshot } from "./run-store.ts";
export type { CheckState, RunSnapshot, RunStatus, VerificationView } from "./run-store.ts";
export { EventTailer } from "./tailer.ts";

export const DEFAULT_POLL_INTERVAL_MS = 300;

export interface HarnessifyDeps {
  runsDir: string;
  pollIntervalMs: number;
  now(): number;
  out: { write(chunk: string): void };
  err: { write(chunk: string): void };
  runFlow(argv: string[]): Promise<number>;
}

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

function exitFor(s: RunSnapshot): number {
  return s.status === "completed" ? 0 : 1;
}

function unknown(runId: string, json: boolean, deps: HarnessifyDeps): number {
  if (json) deps.out.write(renderUnknownJson(runId));
  else deps.err.write(`error: unknown run ${runId}\n`);
  return 1;
}

async function status(runId: string, json: boolean, deps: HarnessifyDeps): Promise<number> {
  const snap = await readRunSnapshot(deps.runsDir, runId);
  if (snap === null) return unknown(runId, json, deps);
  deps.out.write(json ? renderSnapshotJson(snap) : renderStatus(snap));
  return 0;
}

async function watch(runId: string, json: boolean, deps: HarnessifyDeps): Promise<number> {
  let snap = await readRunSnapshot(deps.runsDir, runId);
  if (snap === null) return unknown(runId, json, deps);
  const tailer = new EventTailer(eventLogPath(snap.folder), (m) => deps.err.write(m + "\n"));
  const print = (lines: string[]): void => {
    if (!json) for (const l of lines) deps.out.write(renderEventLine(l) + "\n");
  };
  for (;;) {
    if (snap.status !== "running") {
      print(await tailer.flush());
      break;
    }
    print(await tailer.poll());
    await sleep(deps.pollIntervalMs);
    const next = await readRunSnapshot(deps.runsDir, runId);
    if (next === null) return unknown(runId, json, deps);
    snap = next;
  }
  deps.out.write(json ? renderWatchJson(snap) : renderFinalLine(snap) + "\n");
  return exitFor(snap);
}

export async function runHarnessify(argv: string[], deps: HarnessifyDeps): Promise<number> {
  const verb = argv[0];
  if (!isVerb(verb)) return deps.runFlow(argv);
  const parsed = parseVerb(verb, argv.slice(1));
  if (parsed.kind === "usage") {
    deps.err.write(parsed.message + "\n");
    return 2;
  }
  switch (parsed.verb) {
    case "status":
      return status(parsed.runId, parsed.json, deps);
    case "watch":
      return watch(parsed.runId, parsed.json, deps);
    case "resume":
    case "cancel":
      deps.err.write(`error: harnessify ${parsed.verb} is not available yet\n`);
      return 1;
  }
}
