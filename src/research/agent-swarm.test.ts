// The research swarm seam (SW3 step 3a, part 1): each item may hold a lease on one pool provider while it runs. Fake items, a fake
// text call and a fake acquire; no provider is called. With no swarm (or an empty provider list) the run is as before.

import { test } from "node:test";
import assert from "node:assert/strict";
import { createScheduler } from "../dispatch/scheduler.ts";
import { StageError } from "../domain/errors.ts";
import { defaultOsaConfig } from "../domain/osa-config.ts";
import type { Outline, OutlineItem } from "../domain/research.ts";
import type { ProviderId } from "../domain/run.ts";
import type { EventSink, OsaEventName } from "../osa/events.ts";
import { samplePrd } from "../osa/fixtures.test.ts";
import type { TextCall } from "../ports/text-provider.ts";
import { runAllItems, runItem } from "./agent.ts";
import type { ItemOutcome, ResearchRunContext } from "./agent.ts";
import { buildFields, buildOutline } from "./outline.ts";

const base = buildOutline(samplePrd(), defaultOsaConfig());
function seedItem(): OutlineItem {
  const item = base.items[0];
  if (item === undefined) throw new Error("the sample PRD has no items");
  return item;
}

function itemsOf(count: number): OutlineItem[] {
  const modules = seedItem().modules;
  return Array.from({ length: count }, (_, i): OutlineItem => ({ slug: `item-${String(i)}`, title: `Item ${String(i)}`, question: `Question ${String(i)}?`, kind: "research", modules }));
}

function outlineOf(count: number, batchSize: number): Outline {
  return { ...base, items: itemsOf(count), execution: { ...base.execution, batchSize, resume: false } };
}

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** Every call fails with no text (a modelled failure, so nothing is written to disk); the item's start and any throw are logged. */
function fakeCall(log: string[], delayMs: (slug: string) => number = () => 0, throwFor: ReadonlySet<string> = new Set()): TextCall {
  return async (_provider, _req, purpose) => {
    const slug = purpose.replace(/^research:/, "");
    log.push(`start:${slug}`);
    await sleep(delayMs(slug));
    if (throwFor.has(slug)) throw new Error(`boom ${slug}`);
    return { provider: "claude-code", outcome: { ok: false, text: null, failure: null }, durationMs: 1 };
  };
}

/** Logs each item's finish (its research_item_done event) into the shared log. */
class LoggingEvents implements EventSink {
  private readonly log: string[];
  constructor(log: string[]) {
    this.log = log;
  }
  emit(event: OsaEventName, data: Readonly<Record<string, unknown>> = {}): Promise<void> {
    if (event === "research_item_done") this.log.push(`finish:${String(data["slug"])}`);
    return Promise.resolve();
  }
}

function fakeSwarm(log: string[], providers: readonly ProviderId[]): NonNullable<ResearchRunContext["swarm"]> {
  return {
    providers,
    acquire: (provider) => {
      log.push(`acquire:${provider}`);
      return Promise.resolve({ release: () => log.push(`release:${provider}`) });
    },
  };
}

function contextOf(outline: Outline, textCall: TextCall, events: EventSink, swarm?: ResearchRunContext["swarm"]): ResearchRunContext {
  return {
    textCall,
    researcher: "claude-code",
    cwd: "unused",
    timeoutMs: 1000,
    events,
    resultsDir: "unused",
    outline,
    fields: buildFields(outline),
    prdBrief: "brief",
    academicLeads: [],
    ...(swarm === undefined ? {} : { swarm }),
  };
}

test("no swarm: runAllItems returns the same outcomes as running each item through runItem in outline order", async () => {
  const outline = outlineOf(5, 2);
  const delays: Record<string, number> = { "item-0": 20, "item-1": 0, "item-2": 10, "item-3": 0, "item-4": 5 };
  const delay = (slug: string): number => delays[slug] ?? 0;
  const batched = await runAllItems(contextOf(outline, fakeCall([], delay), new LoggingEvents([])));
  const sequential: ItemOutcome[] = [];
  for (const item of outline.items) sequential.push(await runItem(contextOf(outline, fakeCall([], delay), new LoggingEvents([])), item));
  assert.deepEqual(batched, sequential);
  assert.deepEqual(batched.map((o) => o.slug), ["item-0", "item-1", "item-2", "item-3", "item-4"]);
});

test("swarm: item i leases providers[i % n] (round-robin over two providers)", async () => {
  const log: string[] = [];
  const outline = outlineOf(3, 1);
  await runAllItems(contextOf(outline, fakeCall(log), new LoggingEvents(log), fakeSwarm(log, ["claude-code", "codex-cli"])));
  assert.deepEqual(
    log.filter((line) => line.startsWith("acquire:") || line === "start:item-0" || line === "start:item-1" || line === "start:item-2"),
    [
      "acquire:claude-code", "start:item-0", "start:item-0",
      "acquire:codex-cli", "start:item-1", "start:item-1",
      "acquire:claude-code", "start:item-2", "start:item-2",
    ],
  );
});

test("swarm: each item holds its lease while it runs and releases it afterwards", async () => {
  const log: string[] = [];
  await runAllItems(contextOf(outlineOf(1, 1), fakeCall(log), new LoggingEvents(log), fakeSwarm(log, ["codex-cli"])));
  assert.deepEqual(log, ["acquire:codex-cli", "start:item-0", "start:item-0", "finish:item-0", "release:codex-cli"]);
});

test("swarm: a lease is released when its item throws", async () => {
  const log: string[] = [];
  const outline = outlineOf(3, 1);
  await assert.rejects(runAllItems(contextOf(outline, fakeCall(log, () => 0, new Set(["item-1"])), new LoggingEvents(log), fakeSwarm(log, ["claude-code", "codex-cli"]))), /boom item-1/);
  assert.deepEqual(log, [
    "acquire:claude-code", "start:item-0", "start:item-0", "finish:item-0", "release:claude-code",
    "acquire:codex-cli", "start:item-1",
    "release:codex-cli",
  ]);
});

test("swarm: batchSize caps how many items run at once", async () => {
  let inFlight = 0;
  let peak = 0;
  const counting: TextCall = async (provider, req, purpose) => {
    inFlight += 1;
    peak = Math.max(peak, inFlight);
    try {
      return await fakeCall([], () => 5)(provider, req, purpose);
    } finally {
      inFlight -= 1;
    }
  };
  await runAllItems(contextOf(outlineOf(5, 2), counting, new LoggingEvents([]), fakeSwarm([], ["claude-code", "codex-cli"])));
  assert.equal(peak, 2);
});

test("swarm: outcomes come back in outline order even when items finish out of order", async () => {
  const log: string[] = [];
  const delays: Record<string, number> = { "item-0": 40, "item-1": 15, "item-2": 0 };
  const outcomes = await runAllItems(contextOf(outlineOf(3, 3), fakeCall(log, (slug) => delays[slug] ?? 0), new LoggingEvents(log), fakeSwarm(log, ["claude-code", "codex-cli"])));
  assert.deepEqual(log.filter((line) => line.startsWith("finish:")), ["finish:item-2", "finish:item-1", "finish:item-0"]);
  assert.deepEqual(outcomes.map((o) => o.slug), ["item-0", "item-1", "item-2"]);
});

test("swarm: an empty providers list behaves as no swarm", async () => {
  const log: string[] = [];
  const outline = outlineOf(4, 2);
  const withEmpty = await runAllItems(contextOf(outline, fakeCall(log), new LoggingEvents(log), fakeSwarm(log, [])));
  const without = await runAllItems(contextOf(outline, fakeCall([]), new LoggingEvents([])));
  assert.deepEqual(withEmpty, without);
  assert.equal(log.some((line) => line.startsWith("acquire:") || line.startsWith("release:")), false);
});

/** A call that fails every time, with the given failure kind on the given provider (and no text, so nothing is written to disk). */
function failingWith(kindOf: Partial<Record<ProviderId, string>>, calls: { provider: ProviderId; purpose: string; modelOverride: string | null }[] = []): TextCall {
  return (provider, req, purpose) => {
    calls.push({ provider, purpose, modelOverride: req.modelOverride ?? null });
    const kind = kindOf[provider];
    const failure = kind === undefined ? null : new StageError(`${provider} failed`, { failureKind: kind });
    return Promise.resolve({ provider, outcome: { ok: false, text: null, failure }, durationMs: 1 });
  };
}

test("each item calls with the model of the provider it was leased for", async () => {
  const calls: { provider: ProviderId; purpose: string; modelOverride: string | null }[] = [];
  const models: Partial<Record<ProviderId, string | null>> = { "claude-code": "lead-model", "opencode-cli": "open-model" };
  const context = { ...contextOf(outlineOf(4, 4), failingWith({}, calls), new LoggingEvents([]), fakeSwarm([], ["claude-code", "opencode-cli"])), modelOverride: "lead-model" };
  await runAllItems({ ...context, swarm: { ...fakeSwarm([], ["claude-code", "opencode-cli"]), models } });
  const modelOf = (slug: string): string | null | undefined => calls.find((c) => c.purpose === `research:${slug}`)?.modelOverride;
  assert.equal(modelOf("item-0"), "lead-model");
  assert.equal(modelOf("item-1"), "open-model");
  assert.equal(modelOf("item-2"), "lead-model");
  assert.equal(modelOf("item-3"), "open-model");
});

test("a real scheduler with one slot per provider and batchSize 4 runs every item to the end, including a retry on the lead", { timeout: 10_000 }, async () => {
  const scheduler = createScheduler({ limits: { "claude-code": 1, "opencode-cli": 1 } });
  const swarm: NonNullable<ResearchRunContext["swarm"]> = { providers: ["claude-code", "opencode-cli"], acquire: (p) => scheduler.acquire(p) };
  const calls: { provider: ProviderId; purpose: string; modelOverride: string | null }[] = [];
  const outcomes = await runAllItems(contextOf(outlineOf(8, 4), failingWith({ "opencode-cli": "auth" }, calls), new LoggingEvents([]), swarm));
  assert.equal(outcomes.length, 8);
  assert.ok(outcomes.every((o) => o.status === "failed"));
  assert.equal(calls.filter((c) => c.provider === "claude-code" && c.purpose === "research:item-1").length, 2, "item-1 ran on the lead after its auth failure");
});

test("a swarm provider failing with auth moves its item to the lead, releasing the first lease before taking the lead's", async () => {
  const log: string[] = [];
  const calls: { provider: ProviderId; purpose: string; modelOverride: string | null }[] = [];
  const outcomes = await runAllItems(contextOf(outlineOf(2, 1), failingWith({ "opencode-cli": "auth" }, calls), new LoggingEvents(log), fakeSwarm(log, ["claude-code", "opencode-cli"])));
  assert.ok(calls.some((c) => c.provider === "claude-code" && c.purpose === "research:item-1"), "item-1 was run again on the lead");
  assert.equal(outcomes[1]?.status, "failed", "the lead failed too, so the item fails as today");
  assert.deepEqual(log.filter((line) => line.startsWith("acquire:") || line.startsWith("release:")), [
    "acquire:claude-code",
    "release:claude-code",
    "acquire:opencode-cli",
    "release:opencode-cli",
    "acquire:claude-code",
    "release:claude-code",
  ]);
});

test("a swarm provider failing with a kind other than auth, cli_missing or rate_limit does not move its item", async () => {
  const calls: { provider: ProviderId; purpose: string; modelOverride: string | null }[] = [];
  const outcomes = await runAllItems(contextOf(outlineOf(2, 1), failingWith({ "opencode-cli": "network" }, calls), new LoggingEvents([]), fakeSwarm([], ["claude-code", "opencode-cli"])));
  assert.ok(!calls.some((c) => c.provider === "claude-code" && c.purpose === "research:item-1"), "item-1 never reached the lead");
  assert.equal(outcomes[1]?.status, "failed");
});
