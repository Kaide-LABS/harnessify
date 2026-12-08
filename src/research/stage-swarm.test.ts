// Stage wiring for the research swarm (SW3 step 3a): the swarm exists only when a provider pool is set, leases each item's provider from the
// scheduler, and falls back to today's run with a warning when no provider is eligible. Fake models, fake scheduler and fake HTTP: no provider is called.

import { test } from "node:test";
import assert from "node:assert/strict";
import { StageError } from "../domain/errors.ts";
import { OsaConfig, defaultOsaConfig } from "../domain/osa-config.ts";
import type { ProviderId } from "../domain/run.ts";
import type { TextCall } from "../ports/text-provider.ts";
import { MemoryEventSink } from "../osa/events.ts";
import { fakeModel, researchFetch as fetchFn, samplePrd, tempGitRepo } from "../osa/fixtures.test.ts";
import { MinIntervalLimiter } from "./net/http.ts";
import { buildOutline } from "./outline.ts";
import { runResearchStage } from "./stage.ts";
import type { ResearchStageInput } from "./stage.ts";

type Options = Partial<Pick<ResearchStageInput, "scheduler" | "hasWebSearch" | "hasNoFileAccess" | "textCall">>;

async function run(model: ReturnType<typeof fakeModel>, config: OsaConfig, options: Options = {}) {
  const events = new MemoryEventSink();
  const result = await runResearchStage({
    repoDir: await tempGitRepo(),
    runId: "77777777-7777-4777-8777-777777777777",
    prd: samplePrd(),
    config,
    textCall: model.call,
    events,
    http: { fetchFn, sleepFn: () => Promise.resolve() },
    arxivLimiter: new MinIntervalLimiter(0),
    env: {},
    nowIso: () => "2026-10-17T00:00:00.000Z",
    ...options,
  });
  return { events, result };
}

/** A scheduler that records each acquire and release, and grants every lease at once. */
function fakeScheduler(log: string[]): NonNullable<Options["scheduler"]> {
  return {
    acquire: (provider: ProviderId) => {
      log.push(`acquire:${provider}`);
      return Promise.resolve({ release: () => log.push(`release:${provider}`) });
    },
  };
}

/** The pool names claude-code, codex-cli (the default pair: the cross-checker) and opencode-cli. With everything granted web search and no file access, the eligible providers are claude-code and opencode-cli. */
const POOLED = OsaConfig.parse({ providers: { pool: [{ provider: "claude-code" }, { provider: "codex-cli" }, { provider: "opencode-cli" }] } });
const ALL_CAPABLE: Options = { hasWebSearch: () => true, hasNoFileAccess: () => true };

test("with a pool set, item i runs on the eligible provider it was leased for (round-robin, cross-checker excluded)", async () => {
  const model = fakeModel();
  const acquired: string[] = [];
  const { result } = await run(model, POOLED, { ...ALL_CAPABLE, scheduler: fakeScheduler(acquired) });
  const outline = buildOutline(samplePrd(), POOLED);
  const eligible: ProviderId[] = ["claude-code", "opencode-cli"];
  // The items run at once, so which one asks for its lease first is not fixed; the leases asked for are compared in sorted order. Each item's own
  // provider is checked below, against the calls it made.
  assert.deepEqual(acquired.filter((line) => line.startsWith("acquire:")).sort(), outline.items.map((_, i) => `acquire:${eligible[i % 2] ?? ""}`).sort());
  assert.equal(acquired.filter((line) => line.startsWith("release:")).length, outline.items.length, "every lease is released");
  const itemCalls = model.log.filter((l) => l.purpose.startsWith("research:"));
  assert.ok(itemCalls.length > 0);
  for (const [i, item] of outline.items.entries()) {
    const calls = itemCalls.filter((l) => l.purpose === `research:${item.slug}`);
    assert.ok(calls.length > 0, `item ${item.slug} was called`);
    assert.ok(calls.every((l) => l.provider === eligible[i % 2]), `item ${item.slug} ran on ${eligible[i % 2] ?? ""}`);
  }
  assert.equal(model.log.find((l) => l.purpose === "research-crosscheck")?.provider, "codex-cli");
  assert.equal(result.routing?.researcher, "claude-code");
  assert.equal(result.routing?.reviewer, "codex-cli");
});

test("with no pool, no swarm is created: no lease is taken and the calls are exactly as without a scheduler", async () => {
  const plain = fakeModel();
  await run(plain, defaultOsaConfig(), ALL_CAPABLE);
  const withScheduler = fakeModel();
  const acquired: string[] = [];
  await run(withScheduler, defaultOsaConfig(), { ...ALL_CAPABLE, scheduler: fakeScheduler(acquired) });
  assert.deepEqual(acquired, []);
  const callsOf = (log: typeof plain.log): string[] => log.map((l) => `${l.provider}|${l.purpose}|${String(l.req.webSearch)}`).sort();
  assert.deepEqual(callsOf(withScheduler.log), callsOf(plain.log));
});

test("with a pool but nothing eligible, the stage runs as today on the researcher and says so in a warning", async () => {
  const model = fakeModel();
  const acquired: string[] = [];
  // The only provider with web search is also the pinned cross-checker, so the swarm has nobody left to lease.
  const config = OsaConfig.parse({ providers: POOLED.providers, research: { crossChecker: { provider: "claude-code" } } });
  const { result } = await run(model, config, { hasWebSearch: (p) => p === "claude-code", hasNoFileAccess: () => true, scheduler: fakeScheduler(acquired) });
  assert.deepEqual(acquired, []);
  assert.ok(result.warnings.some((w) => /no eligible research provider/.test(w)));
  const itemCalls = model.log.filter((l) => l.purpose.startsWith("research:"));
  assert.ok(itemCalls.length > 0 && itemCalls.every((l) => l.provider === "claude-code"));
});

test("with no pool, no swarm is used and no swarm warning is raised", async () => {
  const acquired: string[] = [];
  const { result } = await run(fakeModel(), defaultOsaConfig(), { hasWebSearch: () => true, hasNoFileAccess: () => false, scheduler: fakeScheduler(acquired) });
  assert.deepEqual(acquired, []);
  assert.ok(!result.warnings.some((w) => /in the swarm/.test(w)));
});

test("with a pool, each swarm provider with file access gets a warning, and only when the swarm is used", async () => {
  const { result } = await run(fakeModel(), POOLED, { hasWebSearch: () => true, hasNoFileAccess: () => false, scheduler: fakeScheduler([]) });
  for (const p of ["claude-code", "opencode-cli"]) {
    assert.ok(result.warnings.includes(`${p} researches in the swarm because you listed it in providers.pool. It can read files on this machine while browsing the web.`), `warning for ${p}`);
  }
  assert.ok(!result.warnings.some((w) => w.startsWith("codex-cli researches in the swarm")), "the cross-checker is not in the swarm");
});

test("with a pool and an eligible provider, no 'no eligible' warning is raised", async () => {
  const { result } = await run(fakeModel(), POOLED, { ...ALL_CAPABLE, scheduler: fakeScheduler([]) });
  assert.ok(!result.warnings.some((w) => /no eligible research provider/.test(w)));
});

test("a pool with no scheduler says that no scheduler was there, not that no provider is eligible", async () => {
  const { result } = await run(fakeModel(), POOLED, ALL_CAPABLE);
  assert.ok(!result.warnings.some((w) => /no eligible research provider/.test(w)));
  assert.ok(result.warnings.some((w) => /no dispatch scheduler/.test(w)));
});

test("a pinned research.researcher turns the swarm off and says so", async () => {
  const model = fakeModel();
  const acquired: string[] = [];
  const config = OsaConfig.parse({ providers: POOLED.providers, research: { researcher: { provider: "claude-code" } } });
  const { result } = await run(model, config, { ...ALL_CAPABLE, scheduler: fakeScheduler(acquired) });
  assert.deepEqual(acquired, []);
  assert.ok(result.warnings.includes("The research swarm is off because research.researcher is pinned to claude-code."));
  const itemCalls = model.log.filter((l) => l.purpose.startsWith("research:"));
  assert.ok(itemCalls.length > 0 && itemCalls.every((l) => l.provider === "claude-code"));
});

test("each item's model is the model of the provider it was leased for", async () => {
  const model = fakeModel();
  const config = OsaConfig.parse({ providers: { pool: [{ provider: "claude-code" }, { provider: "codex-cli" }, { provider: "opencode-cli", model: "open-model" }] } });
  await run(model, config, { ...ALL_CAPABLE, scheduler: fakeScheduler([]) });
  const outline = buildOutline(samplePrd(), config);
  for (const [i, item] of outline.items.entries()) {
    const calls = model.log.filter((l) => l.purpose === `research:${item.slug}`);
    assert.ok(calls.length > 0, `item ${item.slug} was called`);
    assert.ok(calls.every((l) => l.req.modelOverride === (i % 2 === 0 ? null : "open-model")), `item ${item.slug} used its leased provider's model`);
  }
});

test("a swarm provider failing with auth has its item run again on the lead, with one warning", async () => {
  const model = fakeModel();
  const textCall: TextCall = (provider, req, purpose) =>
    provider === "opencode-cli" && purpose.startsWith("research:")
      ? Promise.resolve({ provider, outcome: { ok: false, text: null, failure: new StageError("opencode-cli is not signed in", { failureKind: "auth" }) }, durationMs: 1 })
      : model.call(provider, req, purpose);
  const { result } = await run(model, POOLED, { ...ALL_CAPABLE, scheduler: fakeScheduler([]), textCall });
  const moved = buildOutline(samplePrd(), POOLED).items.filter((_, i) => i % 2 === 1);
  for (const item of moved) {
    assert.ok(model.log.some((l) => l.provider === "claude-code" && l.purpose === `research:${item.slug}`), `${item.slug} ran on the lead`);
    assert.equal(result.outcomes.find((o) => o.slug === item.slug)?.status, "done");
  }
  assert.deepEqual(result.warnings.filter((w) => /opencode-cli/.test(w) && /run again/.test(w)), [
    "The research swarm provider opencode-cli failed with auth, so 1 research item was run again on claude-code, the lead researcher.",
  ]);
});

test("a swarm provider failing with another kind does not move its items to the lead", async () => {
  const model = fakeModel();
  const textCall: TextCall = (provider, req, purpose) =>
    provider === "opencode-cli" && purpose.startsWith("research:")
      ? Promise.resolve({ provider, outcome: { ok: false, text: null, failure: new StageError("opencode-cli timed out", { failureKind: "timeout" }) }, durationMs: 1 })
      : model.call(provider, req, purpose);
  const { result } = await run(model, POOLED, { ...ALL_CAPABLE, scheduler: fakeScheduler([]), textCall });
  const opencodeItems = buildOutline(samplePrd(), POOLED).items.filter((_, i) => i % 2 === 1);
  assert.ok(opencodeItems.length > 0);
  for (const item of opencodeItems) assert.ok(!model.log.some((l) => l.purpose === `research:${item.slug}`), `${item.slug} never reached the lead`);
  assert.ok(!result.warnings.some((w) => /run again/.test(w)));
});

test("a resumed item takes no lease and is not credited to the provider it would have been leased for", async () => {
  const repoDir = await tempGitRepo();
  const runId = "44444444-4444-4444-8444-444444444444";
  const first = fakeModel();
  const config = POOLED;
  const stageInput = (model: ReturnType<typeof fakeModel>, events: MemoryEventSink, extra: Partial<ResearchStageInput>): ResearchStageInput => ({
    repoDir,
    runId,
    prd: samplePrd(),
    config,
    textCall: model.call,
    events,
    http: { fetchFn, sleepFn: () => Promise.resolve() },
    arxivLimiter: new MinIntervalLimiter(0),
    env: {},
    nowIso: () => "2026-10-17T00:00:00.000Z",
    commit: false,
    ...ALL_CAPABLE,
    ...extra,
  });
  await runResearchStage(stageInput(first, new MemoryEventSink(), {}));

  const second = fakeModel();
  const acquired: string[] = [];
  const events = new MemoryEventSink();
  const result = await runResearchStage(stageInput(second, events, { scheduler: fakeScheduler(acquired) }));
  assert.deepEqual(acquired, []);
  assert.equal(second.log.filter((l) => l.purpose.startsWith("research:")).length, 0);
  const resumed = result.outcomes.filter((o) => o.status === "resumed");
  assert.equal(resumed.length, buildOutline(samplePrd(), config).items.length);
  const doneEvents = events.events.filter((e) => e.event === "research_item_done");
  assert.ok(doneEvents.every((e) => e.data["status"] === "resumed" && e.data["provider"] === "claude-code"));
});

test("with a swarm, the report and the cross-check name every provider that researched, and one research_swarm event lists the swarm", async () => {
  const events = new MemoryEventSink();
  const model = fakeModel();
  const result = await runResearchStage({
    repoDir: await tempGitRepo(),
    runId: "55555555-5555-4555-8555-555555555555",
    prd: samplePrd(),
    config: POOLED,
    textCall: model.call,
    events,
    http: { fetchFn, sleepFn: () => Promise.resolve() },
    arxivLimiter: new MinIntervalLimiter(0),
    env: {},
    nowIso: () => "2026-10-17T00:00:00.000Z",
    scheduler: fakeScheduler([]),
    ...ALL_CAPABLE,
  });
  assert.match(result.reportMd, /Researched by claude-code and opencode-cli using/);
  assert.match(result.reportMd, /## Independent check[\s\S]*Researched by claude-code and opencode-cli; checked by codex-cli/);
  const swarmEvents = events.events.filter((e) => e.event === "research_swarm");
  assert.equal(swarmEvents.length, 1);
  assert.deepEqual(swarmEvents[0]?.data["providers"], ["claude-code", "opencode-cli"]);
});

test("a swarm provider in the cross-checker's model family is compared and reported the way the lead is", async () => {
  const model = fakeModel();
  const config = OsaConfig.parse({ providers: { pool: [{ provider: "claude-code" }, { provider: "codex-cli" }, { provider: "opencode-cli", model: "gpt-5-mini" }] }, research: { crossChecker: { provider: "codex-cli", model: "gpt-5" } } });
  const { events, result } = await run(model, config, { ...ALL_CAPABLE, scheduler: fakeScheduler([]) });
  const compared = events.events.filter((e) => e.event === "review_independence" && (e.data["author"] as { provider?: string } | undefined)?.provider === "opencode-cli");
  assert.equal(compared.length, 1);
  assert.match(result.reportMd, /reviewed work written by opencode-cli \(gpt-5-mini\)/);
});

