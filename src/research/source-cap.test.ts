// A light run's cap on a documentation item's sources (PHASE_6_SPEC.md, carry-over 5): the first N sources are kept in the agent's order, the number cut
// is reported, and a full run is unchanged.

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { defaultOsaConfig } from "../domain/osa-config.ts";
import { MemoryEventSink } from "../osa/events.ts";
import { samplePrd } from "../osa/fixtures.test.ts";
import type { TextCall } from "../ports/text-provider.ts";
import { capSources, runItem } from "./agent.ts";
import type { ResearchRunContext } from "./agent.ts";
import { buildFields, buildOutline } from "./outline.ts";
import type { OutlineItem } from "../domain/research.ts";

const RUN = "5a5a5a5a-1111-4222-8333-444444444444";

function source(n: number): Record<string, string> {
  return { title: `Doc ${String(n)}`, url: `https://example.org/doc-${String(n)}`, type: "official-docs", quote: `quote ${String(n)}` };
}

function reply(sourceCount: number): string {
  return JSON.stringify({
    summary: "It works like this.",
    current_version: "1.2.3",
    api_surface: ["fn()"],
    pitfalls: ["none known"],
    key_findings: ["finding one"],
    recommendations: ["do this"],
    as_of: "2026-10-01",
    sources: Array.from({ length: sourceCount }, (_, i) => source(i + 1)),
    uncertain: [],
  });
}

function fakeCall(text: string): TextCall {
  return () => Promise.resolve({ provider: "claude-code", outcome: { ok: true, text, failure: null }, durationMs: 1 });
}

async function contextFor(text: string, maxSourcesPerTarget: number | undefined): Promise<{ ctx: ResearchRunContext; item: OutlineItem }> {
  const outline = buildOutline(samplePrd(), defaultOsaConfig(), maxSourcesPerTarget);
  const item = outline.items.find((it) => it.kind === "docs");
  if (item === undefined) throw new Error("the sample PRD has no documentation item");
  const dir = await mkdtemp(join(tmpdir(), "osa-source-cap-"));
  const ctx: ResearchRunContext = {
    textCall: fakeCall(text),
    researcher: "claude-code",
    cwd: dir,
    timeoutMs: 1000,
    events: new MemoryEventSink(RUN),
    resultsDir: join(dir, "results"),
    outline,
    fields: buildFields(outline),
    prdBrief: "brief",
    academicLeads: [],
  };
  return { ctx, item };
}

test("capSources keeps the first N in order and counts the cut; a result within the cap is returned unchanged", () => {
  const five = { sources: [source(1), source(2), source(3), source(4), source(5)] };
  const capped = capSources(five, 3);
  assert.equal(capped.cut, 2);
  assert.deepEqual((capped.result["sources"] as { title: string }[]).map((s) => s.title), ["Doc 1", "Doc 2", "Doc 3"]);
  const two = { sources: [source(1), source(2)] };
  const within = capSources(two, 3);
  assert.equal(within.cut, 0);
  assert.equal(within.result, two);
});

test("a light run cuts a documentation item that cites more sources than the cap, keeping the first ones and reporting the cut", async () => {
  const { ctx, item } = await contextFor(reply(5), 3);
  const outcome = await runItem(ctx, item);
  assert.equal(outcome.status, "done", outcome.problems.join("; "));
  assert.equal(outcome.sourcesCut, 2);
  assert.deepEqual((outcome.result?.["sources"] as { title: string }[]).map((s) => s.title), ["Doc 1", "Doc 2", "Doc 3"]);
});

test("a full run keeps every source a documentation item cites", async () => {
  const { ctx, item } = await contextFor(reply(5), undefined);
  const outcome = await runItem(ctx, item);
  assert.equal(outcome.status, "done", outcome.problems.join("; "));
  assert.equal(outcome.sourcesCut, undefined);
  assert.equal((outcome.result?.["sources"] as unknown[]).length, 5);
});

test("a light run that cites no more than the cap is not cut", async () => {
  const { ctx, item } = await contextFor(reply(2), 3);
  const outcome = await runItem(ctx, item);
  assert.equal(outcome.status, "done", outcome.problems.join("; "));
  assert.equal(outcome.sourcesCut, undefined);
  assert.equal((outcome.result?.["sources"] as unknown[]).length, 2);
});
