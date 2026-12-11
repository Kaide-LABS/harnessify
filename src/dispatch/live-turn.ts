// The live monitor of one running turn: reads the provider's streamed output while the turn runs and keeps a short record of it where `harnessify
// watch` and `status` can read it. It only OBSERVES. It never changes what a turn returns, never stops or restarts a turn, and anything it throws is
// swallowed: a monitor must never break a run.
//
// Where things go:
//   * `.osa/runs/<osa-run-id>/live-turns.json`  the records of the turns running now (written at most once a second, and once more when a turn ends).
//   * `events.jsonl`  sparse events only: `turn_activity` (at most every 15 s per turn), `turn_quiet` (once per quiet spell), `turn_failed`, `turn_retried`.
// The run it belongs to comes from an ambient context the pipeline sets once (`enterLiveContext`), so no dispatch signature has to change.

import { AsyncLocalStorage } from "node:async_hooks";
import { mkdir, rename, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { LiveCounters, LiveTurnRecord } from "../adapters/live-activity.ts";
import { LineSplitter, applyLiveEvent, liveParserFor, newCounters } from "../adapters/live-activity.ts";
import type { ProviderId } from "../domain/run.ts";
import type { EventSink, OsaEventName } from "../osa/events.ts";
import { osaDir } from "../util/paths.ts";
import { redactJson } from "../util/redact.ts";

/** The file of the running turns of one OSA run, inside its run folder. */
export const LIVE_TURNS_FILE = "live-turns.json";
/** Default seconds without provider output before a turn is marked quiet (`monitor.stallSeconds`). */
export const DEFAULT_STALL_SECONDS = 120;
const WRITE_EVERY_MS = 1000;
const ACTIVITY_EVENT_EVERY_MS = 15_000;
const TICK_MS = 5000;
const REASON_CHARS = 160;

/** The path of the live file for an OSA run. */
export function liveTurnsPath(repoDir: string, osaRunId: string): string {
  return join(osaDir(repoDir), "runs", osaRunId, LIVE_TURNS_FILE);
}

/** What a turn's monitor needs to know about its run. Set once by the pipeline. */
export interface LiveContext {
  readonly repoDir: string;
  readonly osaRunId: string;
  readonly events: EventSink;
  readonly stallSeconds: number;
  /** Tests only. */
  readonly now?: () => number;
  readonly noTimers?: boolean;
}

const store = new AsyncLocalStorage<LiveContext>();

/** Makes `ctx` the live context of everything that runs on from here (the pipeline calls this once, after its event sink exists). */
export function enterLiveContext(ctx: LiveContext): void {
  try {
    store.enterWith(ctx);
  } catch {
    // never breaks a run
  }
}

/** Runs `fn` with `ctx` as the live context (tests). */
export function withLiveContext<T>(ctx: LiveContext, fn: () => T): T {
  return store.run(ctx, fn);
}

/** The first line of an error text, short and with no control characters. */
export function firstLine(text: string): string {
  // eslint-disable-next-line no-control-regex
  const line = (text.split(/\r?\n/).find((l) => l.trim() !== "") ?? "").replace(/[\u0000-\u001f\u007f]+/g, " ").trim();
  return line.length > REASON_CHARS ? `${line.slice(0, REASON_CHARS - 1)}…` : line;
}

/** Emits an event through the live context, if there is one. Never throws and never waits for the log. */
export function liveEmit(event: OsaEventName, data: Readonly<Record<string, unknown>>): void {
  try {
    const ctx = store.getStore();
    if (ctx === undefined) return;
    void ctx.events.emit(event, data).catch(() => undefined);
  } catch {
    // never breaks a run
  }
}

/** One shared registry per live file, so parallel turns of a run write one file. */
interface Registry {
  readonly path: string;
  readonly turns: Map<string, LiveTurnRecord>;
  lastWriteAt: number;
  timer: NodeJS.Timeout | undefined;
  writing: Promise<void>;
}
const registries = new Map<string, Registry>();

async function writeRegistry(reg: Registry): Promise<void> {
  // The record is built from counters and short summaries; redaction here is a second guard in case a summary ever carries provider text.
  const body = JSON.stringify(redactJson({ schema_version: 1, updated_at: new Date().toISOString(), turns: [...reg.turns.values()] }));
  try {
    await mkdir(dirname(reg.path), { recursive: true });
    const tmp = `${reg.path}.${String(process.pid)}.tmp`;
    await writeFile(tmp, body, "utf8");
    try {
      await rename(tmp, reg.path);
    } catch {
      // Windows can refuse to replace a file that is being read: write it in place instead.
      await writeFile(reg.path, body, "utf8");
      await rm(tmp, { force: true });
    }
  } catch {
    // a failed write is lost, never reported as a run failure
  }
}

function scheduleWrite(reg: Registry, now: number, immediate: boolean, noTimers: boolean): void {
  const run = (): void => {
    reg.timer = undefined;
    reg.lastWriteAt = now;
    reg.writing = reg.writing.then(() => writeRegistry(reg));
  };
  if (immediate || now - reg.lastWriteAt >= WRITE_EVERY_MS) {
    if (reg.timer !== undefined) clearTimeout(reg.timer);
    run();
    return;
  }
  if (reg.timer !== undefined || noTimers) return;
  reg.timer = setTimeout(run, WRITE_EVERY_MS - (now - reg.lastWriteAt));
  reg.timer.unref();
}

/** Waits for the writes in flight and drops the ones still waiting (a throttled write that has not run). For tests and a clean shutdown. */
export async function flushLiveTurns(): Promise<void> {
  for (const reg of registries.values()) {
    if (reg.timer !== undefined) clearTimeout(reg.timer);
    reg.timer = undefined;
    await reg.writing;
  }
}

/** The turn facts the monitor shows. */
export interface LiveTurnInfo {
  readonly turnId: string;
  readonly role: string;
  readonly part: string | null;
  readonly provider: ProviderId;
  readonly repoDir: string;
}

/** The handle of one monitored turn. */
export interface LiveTurnHandle {
  /** A chunk of the provider's stdout. Never throws. */
  onStdout(chunk: Buffer): void;
  /** Checks for a quiet spell now (the timer calls this; tests call it with their own clock). Never throws. */
  tick(): void;
  /** The turn ended: its record leaves the live file. Never throws. */
  finish(): void;
  /** The current record (tests). */
  snapshot(): LiveTurnRecord;
}

/** Starts the monitor of one turn under `ctx`. */
export function startLiveTurn(ctx: LiveContext, info: LiveTurnInfo): LiveTurnHandle {
  const now = ctx.now ?? Date.now;
  const path = liveTurnsPath(ctx.repoDir, ctx.osaRunId);
  let reg = registries.get(path);
  if (reg === undefined) {
    reg = { path, turns: new Map(), lastWriteAt: 0, timer: undefined, writing: Promise.resolve() };
    registries.set(path, reg);
  }
  const registry = reg;
  const parser = liveParserFor(info.provider, info.repoDir);
  const splitter = new LineSplitter();
  const counters: LiveCounters = newCounters();
  const startedAt = now();
  let lastActivityAt = startedAt;
  let quiet = false;
  let lastActivityEventAt = startedAt;
  let ended = false;

  const record = (): LiveTurnRecord => ({
    turn_id: info.turnId,
    role: info.role,
    part: info.part,
    provider: info.provider,
    started_at: new Date(startedAt).toISOString(),
    last_activity_at: new Date(lastActivityAt).toISOString(),
    tool_calls: counters.toolCalls,
    last_action: counters.lastAction,
    files_touched: [...counters.files],
    bytes_received: splitter.bytes,
    quiet,
    last_event: counters.lastEvent,
  });
  const publish = (immediate: boolean): void => {
    registry.turns.set(info.turnId, record());
    scheduleWrite(registry, now(), immediate, ctx.noTimers === true);
  };
  const counterData = (): Record<string, unknown> => ({
    turn_id: info.turnId,
    role: info.role,
    ...(info.part !== null ? { part: info.part } : {}),
    provider: info.provider,
    elapsed_s: Math.round((now() - startedAt) / 1000),
    tool_calls: counters.toolCalls,
    bytes_received: splitter.bytes,
    last_action: counters.lastAction,
  });
  const emit = (event: OsaEventName, data: Readonly<Record<string, unknown>>): void => {
    void ctx.events.emit(event, data).catch(() => undefined);
  };
  const maybeActivityEvent = (at: number): void => {
    if (at - lastActivityEventAt < ACTIVITY_EVENT_EVERY_MS) return;
    lastActivityEventAt = at;
    emit("turn_activity", counterData());
  };

  let timer: NodeJS.Timeout | undefined;
  const handle: LiveTurnHandle = {
    onStdout(chunk: Buffer): void {
      try {
        if (ended) return;
        const at = now();
        lastActivityAt = at;
        quiet = false;
        splitter.push(chunk, (line) => {
          const ev = parser.parse(line);
          if (ev !== null) applyLiveEvent(counters, ev);
        });
        publish(false);
        maybeActivityEvent(at);
      } catch {
        // never breaks a run
      }
    },
    tick(): void {
      try {
        if (ended) return;
        const at = now();
        if (!quiet && at - lastActivityAt >= ctx.stallSeconds * 1000) {
          quiet = true;
          // Worded as an observation, not a verdict: a turn may think for a long time.
          emit("turn_quiet", { ...counterData(), quiet_s: Math.round((at - lastActivityAt) / 1000), message: `no output for ${String(ctx.stallSeconds)} s` });
          publish(true);
        } else {
          publish(false);
        }
        maybeActivityEvent(at);
      } catch {
        // never breaks a run
      }
    },
    finish(): void {
      try {
        ended = true;
        if (timer !== undefined) clearInterval(timer);
        registry.turns.delete(info.turnId);
        scheduleWrite(registry, now(), true, ctx.noTimers === true);
      } catch {
        // never breaks a run
      }
    },
    snapshot: record,
  };
  if (ctx.noTimers !== true) {
    timer = setInterval(() => handle.tick(), TICK_MS);
    timer.unref();
  }
  publish(true);
  return handle;
}

/** Starts the monitor of a turn from the ambient context, or returns null when there is none (or it cannot start). Never throws. */
export function startLiveTurnFromContext(info: LiveTurnInfo): LiveTurnHandle | null {
  try {
    const ctx = store.getStore();
    return ctx === undefined ? null : startLiveTurn(ctx, info);
  } catch {
    return null;
  }
}
