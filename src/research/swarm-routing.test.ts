// The research swarm's provider choice and per-item routing (SW3 step 3a, parts 2 and 3). Fake providers and fake researchers only:
// no provider is called. The eligible list is pure; each item must run on the provider it was leased for.

import { test } from "node:test";
import assert from "node:assert/strict";
import { defaultOsaConfig } from "../domain/osa-config.ts";
import type { Outline, OutlineItem } from "../domain/research.ts";
import type { ProviderId } from "../domain/run.ts";
import type { EventSink, OsaEventName } from "../osa/events.ts";
import { samplePrd } from "../osa/fixtures.test.ts";
import type { TextCall } from "../ports/text-provider.ts";
import { runAllItems } from "./agent.ts";
import type { ResearchRunContext } from "./agent.ts";
import { buildFields, buildOutline } from "./outline.ts";
import { pickResearchSwarm, swarmFileAccessWarnings } from "./routing.ts";

const base = buildOutline(samplePrd(), defaultOsaConfig());
const ALL = (): boolean => true;

test("pickResearchSwarm excludes a provider without web search", () => {
  const picked = pickResearchSwarm({ pool: ["claude-code", "opencode-cli"], crossChecker: "codex-cli", hasWebSearch: (p) => p !== "opencode-cli", hasNoFileAccess: ALL });
  assert.deepEqual(picked, ["claude-code"]);
});

test("pickResearchSwarm keeps a provider that has file access when the user listed it in the pool", () => {
  const picked = pickResearchSwarm({ pool: ["claude-code", "codex-cli"], crossChecker: "opencode-cli", hasWebSearch: ALL, hasNoFileAccess: (p) => p === "claude-code" });
  assert.deepEqual(picked, ["claude-code", "codex-cli"]);
});

test("a pool provider with file access that joins the swarm gets exactly one warning", () => {
  const noFiles = (p: ProviderId): boolean => p === "claude-code";
  const picked = pickResearchSwarm({ pool: ["claude-code", "codex-cli"], crossChecker: "opencode-cli", hasWebSearch: ALL, hasNoFileAccess: noFiles });
  assert.deepEqual(picked, ["claude-code", "codex-cli"]);
  assert.deepEqual(swarmFileAccessWarnings(picked ?? [], noFiles), [
    "codex-cli researches in the swarm because you listed it in providers.pool. It can read files on this machine while browsing the web.",
  ]);
});

test("a provider with no file access produces no swarm warning", () => {
  assert.deepEqual(swarmFileAccessWarnings(["claude-code"], () => true), []);
});

test("the cross-checker's provider stays excluded even when it has file access", () => {
  const noFiles = (p: ProviderId): boolean => p !== "codex-cli";
  const picked = pickResearchSwarm({ pool: ["claude-code", "codex-cli"], crossChecker: "codex-cli", hasWebSearch: ALL, hasNoFileAccess: noFiles });
  assert.deepEqual(picked, ["claude-code"]);
  assert.deepEqual(swarmFileAccessWarnings(picked ?? [], noFiles), []);
});

test("with claude-code, codex-cli and opencode-cli in the pool and opencode-cli as cross-checker, the swarm is claude-code and codex-cli", () => {
  const noFiles = (p: ProviderId): boolean => p !== "codex-cli";
  const picked = pickResearchSwarm({ pool: ["claude-code", "codex-cli", "opencode-cli"], crossChecker: "opencode-cli", hasWebSearch: (p) => p !== "opencode-cli", hasNoFileAccess: noFiles });
  assert.deepEqual(picked, ["claude-code", "codex-cli"]);
});

test("pickResearchSwarm excludes the cross-checker's provider", () => {
  const picked = pickResearchSwarm({ pool: ["claude-code", "codex-cli"], crossChecker: "codex-cli", hasWebSearch: ALL, hasNoFileAccess: ALL });
  assert.deepEqual(picked, ["claude-code"]);
});

test("pickResearchSwarm returns the eligible providers in pool order", () => {
  const picked = pickResearchSwarm({ pool: ["opencode-cli", "claude-code", "antigravity-cli"], crossChecker: "codex-cli", hasWebSearch: (p) => p !== "antigravity-cli", hasNoFileAccess: ALL });
  assert.deepEqual(picked, ["opencode-cli", "claude-code"]);
});

test("pickResearchSwarm returns null when nothing eligible remains", () => {
  assert.equal(pickResearchSwarm({ pool: ["claude-code"], crossChecker: "claude-code", hasWebSearch: ALL, hasNoFileAccess: ALL }), null);
  assert.equal(pickResearchSwarm({ pool: ["claude-code"], crossChecker: "codex-cli", hasWebSearch: () => false, hasNoFileAccess: ALL }), null);
  assert.equal(pickResearchSwarm({ pool: [], crossChecker: "codex-cli", hasWebSearch: ALL, hasNoFileAccess: ALL }), null);
});

function outlineOf(count: number, batchSize: number): Outline {
  const modules = base.items[0]?.modules ?? [];
  const items = Array.from({ length: count }, (_, i): OutlineItem => ({ slug: `item-${String(i)}`, title: `Item ${String(i)}`, question: `Question ${String(i)}?`, kind: "research", modules }));
  return { ...base, items, execution: { ...base.execution, batchSize, resume: false } };
}

/** A researcher that records its own name and each call, then fails the call as a modelled failure (so nothing is written to disk). */
function namedResearcher(name: string, calls: { researcher: string; provider: ProviderId; purpose: string }[]): TextCall {
  return (provider, _req, purpose) => {
    calls.push({ researcher: name, provider, purpose });
    return Promise.resolve({ provider, outcome: { ok: false, text: null, failure: null }, durationMs: 1 });
  };
}

class CollectingEvents implements EventSink {
  readonly done: { slug: string; status: string; provider: unknown }[] = [];
  emit(event: OsaEventName, data: Readonly<Record<string, unknown>> = {}): Promise<void> {
    if (event === "research_item_done") this.done.push({ slug: String(data["slug"]), status: String(data["status"]), provider: data["provider"] });
    return Promise.resolve();
  }
}

function contextOf(outline: Outline, textCall: TextCall, events: EventSink, swarm: NonNullable<ResearchRunContext["swarm"]>): ResearchRunContext {
  return { textCall, researcher: "claude-code", cwd: "unused", timeoutMs: 1000, events, resultsDir: "unused", outline, fields: buildFields(outline), prdBrief: "brief", academicLeads: [], swarm };
}

function swarmOver(providers: readonly ProviderId[], researchers?: Partial<Record<ProviderId, TextCall>>): NonNullable<ResearchRunContext["swarm"]> {
  return {
    providers,
    acquire: () => Promise.resolve({ release: () => undefined }),
    ...(researchers === undefined ? {} : { researchers }),
  };
}

test("item i calls the researcher of the provider it was leased for", async () => {
  const calls: { researcher: string; provider: ProviderId; purpose: string }[] = [];
  const events = new CollectingEvents();
  const claude = namedResearcher("claude", calls);
  const opencode = namedResearcher("opencode", calls);
  await runAllItems(contextOf(outlineOf(4, 4), claude, events, swarmOver(["claude-code", "opencode-cli"], { "claude-code": claude, "opencode-cli": opencode })));
  const ranOn = (slug: string): string | undefined => calls.find((c) => c.purpose === `research:${slug}`)?.researcher;
  assert.equal(ranOn("item-0"), "claude");
  assert.equal(ranOn("item-1"), "opencode");
  assert.equal(ranOn("item-2"), "claude");
  assert.equal(ranOn("item-3"), "opencode");
  assert.ok(calls.every((c) => c.provider === (c.researcher === "claude" ? "claude-code" : "opencode-cli")));
  const doneBy = new Map(events.done.map((d) => [d.slug, d.provider]));
  assert.equal(doneBy.get("item-0"), "claude-code");
  assert.equal(doneBy.get("item-1"), "opencode-cli");
});

test("a leased provider with no researcher in the map fails that item, and no other provider runs it", async () => {
  const calls: { researcher: string; provider: ProviderId; purpose: string }[] = [];
  const events = new CollectingEvents();
  const claude = namedResearcher("claude", calls);
  const outcomes = await runAllItems(contextOf(outlineOf(2, 2), claude, events, swarmOver(["claude-code", "opencode-cli"], { "claude-code": claude })));
  assert.equal(outcomes[1]?.status, "failed");
  assert.match(outcomes[1]?.problems.join(" ") ?? "", /opencode-cli/);
  assert.ok(!calls.some((c) => c.purpose === "research:item-1"), "item-1 never reached a researcher");
  assert.ok(calls.every((c) => c.researcher === "claude" && c.provider === "claude-code"));
  assert.deepEqual(events.done.find((d) => d.slug === "item-1"), { slug: "item-1", status: "failed", provider: "opencode-cli" });
});
