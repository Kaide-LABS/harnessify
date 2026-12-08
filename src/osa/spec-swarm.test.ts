import { test } from "node:test";
import assert from "node:assert/strict";
import type { Seat } from "../domain/independence.ts";
import { StageError } from "../domain/errors.ts";
import type { ProviderId } from "../domain/run.ts";
import type { TextCall, TextRequest } from "../ports/text-provider.ts";
import { MemoryEventSink } from "./events.ts";
import { runSpecCritics } from "./spec-swarm.ts";
import type { CriticRun, SpecCritic, SwarmScheduler } from "./spec-swarm.ts";
import type { SpecCriticChoice } from "./spec-swarm-routing.ts";

const planner: Seat = { provider: "claude-code", model: null };
const pool: Seat[] = [
  { provider: "claude-code", model: null },
  { provider: "codex-cli", model: null },
  { provider: "antigravity-cli", model: null },
];
const req = { prompt: "p", cwd: ".", timeoutMs: 1, tier: "verification-grade", webSearch: false, modelOverride: null } as TextRequest;

/** A scheduler that enforces `limit` slots per provider and counts how many slots were held at once. */
function countingScheduler(limit: number) {
  const active = new Map<ProviderId, number>();
  const queues = new Map<ProviderId, (() => void)[]>();
  const peakPerProvider = new Map<ProviderId, number>();
  const acquired: ProviderId[] = [];
  let inFlight = 0;
  const stats = { acquired, peakTotal: 0, peakPerProvider, inFlight: () => inFlight };
  const start = (p: ProviderId) => {
    const n = (active.get(p) ?? 0) + 1;
    active.set(p, n);
    peakPerProvider.set(p, Math.max(n, peakPerProvider.get(p) ?? 0));
    inFlight += 1;
    stats.peakTotal = Math.max(stats.peakTotal, inFlight);
    return {
      release: () => {
        active.set(p, (active.get(p) ?? 1) - 1);
        inFlight -= 1;
        queues.get(p)?.shift()?.();
      },
    };
  };
  const scheduler: SwarmScheduler = {
    acquire(provider) {
      acquired.push(provider);
      if ((active.get(provider) ?? 0) < limit) return Promise.resolve(start(provider));
      return new Promise((resolve) => {
        queues.set(provider, [...(queues.get(provider) ?? []), () => resolve(start(provider))]);
      });
    },
    capReached: () => false,
  };
  return { scheduler, stats };
}

/** A text call that fails with `kind` on the listed providers and succeeds everywhere else. */
function textCallFailing(failing: Partial<Record<ProviderId, string>>): TextCall {
  return (provider) => {
    const kind = failing[provider];
    if (kind === undefined) return Promise.resolve({ provider, outcome: { ok: true, text: "{}", failure: null }, durationMs: 1 });
    return Promise.resolve({ provider, outcome: { ok: false, text: null, failure: new StageError("provider refused", { failureKind: kind }) }, durationMs: 1 });
  };
}

/** A critic that makes one model call on its seat and reports what came back. */
function critic(name: string, named: Seat | null = null, slowMs = 0): SpecCritic<string> {
  return {
    name,
    named,
    async run(choice: SpecCriticChoice, call: TextCall): Promise<CriticRun<string>> {
      if (slowMs > 0) await new Promise((resolve) => setTimeout(resolve, slowMs));
      const r = await call(choice.seat.provider, req, name);
      return r.outcome.ok ? { ok: true, output: `${name} on ${choice.seat.provider}`, failure: null } : { ok: false, output: null, failure: r.outcome.failure?.message ?? "failed" };
    },
  };
}

test("critics run at the same time: each holds a slot on its own provider, and none runs on the planner's provider", async () => {
  const { scheduler, stats } = countingScheduler(1);
  const events = new MemoryEventSink();
  const out = await runSpecCritics({ planner, pool, critics: [critic("architecture", null, 10), critic("implication", null, 10), critic("fidelity", null, 10)], scheduler, textCall: textCallFailing({}), events });
  assert.equal(out.length, 3);
  for (const o of out) {
    assert.equal(o.ok, true);
    assert.notEqual(o.provider, "claude-code");
  }
  assert.equal(stats.peakTotal, 2, "two critics ran at once on two providers, the third waited for a slot");
  for (const peak of stats.peakPerProvider.values()) assert.equal(peak, 1, "no provider ever held more slots than its limit");
  assert.equal(stats.inFlight(), 0, "every slot was released");
});

test("each critic takes exactly one lease, and the outcomes keep the order the critics were given", async () => {
  const { scheduler, stats } = countingScheduler(2);
  const out = await runSpecCritics({ planner, pool, critics: [critic("a"), critic("b"), critic("c")], scheduler, textCall: textCallFailing({}), events: new MemoryEventSink() });
  assert.deepEqual(out.map((o) => o.name), ["a", "b", "c"]);
  assert.equal(stats.acquired.length, 3, "one lease per critic when nothing fails");
});

test("a critic that fails with rate_limit is run once more on another pool provider, after its first lease is released", async () => {
  const { scheduler, stats } = countingScheduler(1);
  const events = new MemoryEventSink();
  const out = await runSpecCritics({ planner, pool: pool.slice(0, 2), critics: [critic("architecture", { provider: "codex-cli", model: null })], scheduler, textCall: textCallFailing({ "codex-cli": "rate_limit" }), events });
  const o = out[0];
  assert.ok(o !== undefined);
  assert.equal(o.ok, true, "the second provider answered");
  assert.equal(o.provider, "claude-code", "the retry went to the other pool provider");
  assert.equal(o.retriedOn?.provider, "claude-code");
  assert.match(o.warning ?? "", /weakly independent/, "the retry landed on the writer's own provider, so the warning is kept");
  assert.deepEqual(stats.acquired, ["codex-cli", "claude-code"], "two leases, one after the other");
  assert.equal(stats.peakTotal, 1, "the first lease was released before the retry took its own");
});

test("a failure kind is cleared by a later successful call: a critic that hit rate_limit and then got an unreadable reply is not retried", async () => {
  const { scheduler, stats } = countingScheduler(1);
  let calls = 0;
  const textCall: TextCall = (provider) => {
    calls += 1;
    if (calls === 1) return Promise.resolve({ provider, outcome: { ok: false, text: null, failure: new StageError("provider refused", { failureKind: "rate_limit" }) }, durationMs: 1 });
    return Promise.resolve({ provider, outcome: { ok: true, text: "not json", failure: null }, durationMs: 1 });
  };
  const flaky: SpecCritic<string> = {
    name: "architecture",
    named: { provider: "codex-cli", model: null },
    async run(_choice: SpecCriticChoice, call: TextCall): Promise<CriticRun<string>> {
      await call("codex-cli", req, "architecture");
      await call("codex-cli", req, "architecture");
      return { ok: false, output: null, failure: "unreadable reply" };
    },
  };
  const out = await runSpecCritics({ planner, pool: pool.slice(0, 2), critics: [flaky], scheduler, textCall, events: new MemoryEventSink() });
  assert.equal(out[0]?.ok, false);
  assert.equal(out[0]?.retriedOn, null, "the rate_limit from the first call is not the failure of the last one");
  assert.deepEqual(stats.acquired, ["codex-cli"], "one lease: no retry");
});

test("a retry happens at most once: a second fallback failure is reported, not retried again", async () => {
  const { scheduler, stats } = countingScheduler(1);
  const out = await runSpecCritics({ planner, pool, critics: [critic("fidelity", { provider: "codex-cli", model: null })], scheduler, textCall: textCallFailing({ "codex-cli": "auth", "antigravity-cli": "cli_missing" }), events: new MemoryEventSink() });
  assert.equal(out[0]?.ok, false);
  assert.match(out[0]?.failure ?? "", /provider refused/);
  assert.equal(stats.acquired.length, 2, "one first attempt and one retry, no third");
});

test("a failure outside the fallback kinds is not retried on another provider", async () => {
  const { scheduler, stats } = countingScheduler(1);
  const out = await runSpecCritics({ planner, pool, critics: [critic("implication", { provider: "codex-cli", model: null })], scheduler, textCall: textCallFailing({ "codex-cli": "timeout" }), events: new MemoryEventSink() });
  assert.equal(out[0]?.ok, false);
  assert.deepEqual(stats.acquired, ["codex-cli"]);
});

test("a critic that throws is reported as failed, and the other critics still finish", async () => {
  const { scheduler } = countingScheduler(1);
  const broken: SpecCritic<string> = { name: "red-team", named: null, run: () => Promise.reject(new Error("boom")) };
  const out = await runSpecCritics({ planner, pool, critics: [broken, critic("architecture")], scheduler, textCall: textCallFailing({}), events: new MemoryEventSink() });
  assert.equal(out[0]?.ok, false);
  assert.match(out[0]?.failure ?? "", /could not run: boom/);
  assert.equal(out[1]?.ok, true);
});

test("a named seat is used as given, and every critic emits one spec_critic_done event", async () => {
  const { scheduler } = countingScheduler(1);
  const events = new MemoryEventSink();
  const out = await runSpecCritics({ planner, pool, critics: [critic("architecture", { provider: "claude-code", model: "named-model" }), critic("fidelity")], scheduler, textCall: textCallFailing({}), events });
  assert.equal(out[0]?.provider, "claude-code");
  assert.equal(out[0]?.model, "named-model");
  assert.equal(events.names().filter((n) => n === "spec_critic_done").length, 2);
});
