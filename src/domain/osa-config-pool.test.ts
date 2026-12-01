// The provider pool config (`providers.pool`, `providers.fallback`, `providers.maxRunTokens`, `tests.queueWaitMs`) and resolvePool. Config only: no run behaviour depends on these keys yet.

import { test } from "node:test";
import assert from "node:assert/strict";
import { knownModels } from "../adapters/model-classes.ts";
import { planSeats } from "../osa/seats.ts";
import { UsageError } from "./errors.ts";
import { OsaConfig, resolvePool } from "./osa-config.ts";

const [TOP, MID] = knownModels("claude-code");

test("an old config with no pool, fallback, maxRunTokens or queueWaitMs still parses, and resolves to the seats the plan chose at maxConcurrent 1", () => {
  const config = OsaConfig.parse({ process: { level: "auto" } });
  assert.equal(config.providers.pool, undefined);
  assert.equal(config.providers.fallback, "off");
  assert.equal(config.providers.maxRunTokens, undefined);
  assert.equal(config.tests.queueWaitMs, 1_800_000);
  const plan = planSeats({ config, pairSet: false, healthy: ["claude-code", "codex-cli"] });
  assert.deepEqual(resolvePool(config, plan), [
    { provider: plan.pair[0], model: plan.seatModels[0], maxConcurrent: 1 },
    { provider: plan.pair[1], model: plan.seatModels[1], maxConcurrent: 1 },
  ]);
});

test("with no pool, resolvePool returns the plan's providers with its seat models", () => {
  const config = OsaConfig.parse({ providers: { pair: ["codex", "codex-cli"], seatModels: ["gpt-a", "gpt-b"], models: { "codex-cli": ["gpt-a", "gpt-b"] } } });
  const plan = planSeats({ config, pairSet: true, healthy: [] });
  assert.deepEqual(resolvePool(config, plan), [
    { provider: "codex-cli", model: "gpt-a", maxConcurrent: 1 },
    { provider: "codex-cli", model: "gpt-b", maxConcurrent: 1 },
  ]);
});

test("a pool of three providers that includes both pair providers parses and resolvePool returns those three", () => {
  const config = OsaConfig.parse({
    providers: {
      pair: ["claude-code", "codex-cli"],
      pool: [
        { provider: "claude-code", model: "opus", maxConcurrent: 2 },
        { provider: "codex-cli" },
        { provider: "opencode-cli", model: "m1", maxConcurrent: 4 },
      ],
    },
  });
  const plan = planSeats({ config, pairSet: true, healthy: [] });
  assert.deepEqual(resolvePool(config, plan), [
    { provider: "claude-code", model: "opus", maxConcurrent: 2 },
    { provider: "codex-cli", model: null, maxConcurrent: 1 },
    { provider: "opencode-cli", model: "m1", maxConcurrent: 4 },
  ]);
});

test("a pool that does not include a seat's provider throws a UsageError, and the message names that provider", () => {
  const config = OsaConfig.parse({
    providers: { pair: ["claude-code", "codex-cli"], pool: [{ provider: "claude-code" }, { provider: "opencode-cli" }] },
  });
  const plan = planSeats({ config, pairSet: true, healthy: [] });
  assert.throws(
    () => resolvePool(config, plan),
    (err: unknown) => err instanceof UsageError && err.message.includes("codex-cli") && !err.message.includes("claude-code"),
  );
});

test("no pair written and one provider installed: resolvePool returns exactly the seats planSeats chose", () => {
  const config = OsaConfig.parse({});
  const plan = planSeats({ config, pairSet: false, healthy: ["claude-code"] });
  assert.deepEqual(plan.seatModels, [TOP, MID]);
  assert.deepEqual(resolvePool(config, plan), [
    { provider: "claude-code", model: TOP, maxConcurrent: 1 },
    { provider: "claude-code", model: MID, maxConcurrent: 1 },
  ]);
});

test("no pair written and a pool without claude-code: no error about claude-code, and the error (if any) names the provider the plan uses", () => {
  const without = OsaConfig.parse({ providers: { pool: [{ provider: "codex-cli" }, { provider: "opencode-cli" }] } });
  const plan = planSeats({ config: without, pairSet: false, healthy: ["codex-cli"] });
  assert.deepEqual(plan.pair, ["codex-cli", "codex-cli"]);
  assert.deepEqual(
    resolvePool(without, plan).map((s) => s.provider),
    ["codex-cli", "opencode-cli"],
  );

  const missing = OsaConfig.parse({ providers: { pool: [{ provider: "claude-code" }, { provider: "opencode-cli" }] } });
  const planMissing = planSeats({ config: missing, pairSet: false, healthy: ["codex-cli"] });
  assert.throws(
    () => resolvePool(missing, planMissing),
    (err: unknown) => err instanceof UsageError && err.message.includes("codex-cli") && !err.message.includes("claude-code"),
  );
});

test("same provider on both seats (independence auto, no pool): resolvePool passes through the models sameProviderSeats chose", () => {
  const config = OsaConfig.parse({ providers: { pair: ["claude-code", "claude-code"] } });
  const plan = planSeats({ config, pairSet: true, healthy: [] });
  assert.deepEqual(plan.seatModels, [TOP, MID], "seat 0 reviews on the strongest model, seat 1 writes on the mid-size one");
  assert.deepEqual(resolvePool(config, plan), [
    { provider: "claude-code", model: TOP, maxConcurrent: 1 },
    { provider: "claude-code", model: MID, maxConcurrent: 1 },
  ]);
});

test("an entry without a model takes the model the plan gave its provider's seat", () => {
  const config = OsaConfig.parse({ providers: { pair: ["codex-cli", "claude-code"], seatModels: ["gpt-a", null], pool: [{ provider: "codex-cli" }, { provider: "claude-code" }] } });
  const plan = planSeats({ config, pairSet: true, healthy: [] });
  assert.deepEqual(resolvePool(config, plan), [
    { provider: "codex-cli", model: "gpt-a", maxConcurrent: 1 },
    { provider: "claude-code", model: plan.seatModels[1], maxConcurrent: 1 },
  ]);
});

test("a pool entry with a model overrides the model the plan gave its provider's seat", () => {
  const config = OsaConfig.parse({ providers: { pair: ["codex-cli", "claude-code"], seatModels: ["gpt-a", null], pool: [{ provider: "codex-cli", model: "pool-model" }, { provider: "claude-code" }] } });
  const plan = planSeats({ config, pairSet: true, healthy: [] });
  assert.equal(plan.seatModels[0], "gpt-a");
  assert.equal(resolvePool(config, plan)[0]?.model, "pool-model");
});

test("a provider holding both seats on different models needs a model on its pool entry: otherwise a UsageError", () => {
  const config = OsaConfig.parse({ providers: { pair: ["claude-code", "claude-code"], pool: [{ provider: "claude-code" }] } });
  const plan = planSeats({ config, pairSet: true, healthy: [] });
  assert.throws(
    () => resolvePool(config, plan),
    (err: unknown) => err instanceof UsageError && err.message.includes("claude-code"),
  );
});

test("duplicate providers in providers.pool throw a UsageError", () => {
  const config = OsaConfig.parse({
    providers: { pair: ["claude-code", "codex-cli"], pool: [{ provider: "claude-code" }, { provider: "claude-code", model: "x" }, { provider: "codex-cli" }] },
  });
  const plan = planSeats({ config, pairSet: true, healthy: [] });
  assert.throws(
    () => resolvePool(config, plan),
    (err: unknown) => err instanceof UsageError && err.message.includes("claude-code") && err.message.includes("more than once"),
  );
});

test("a pool of one to three entries passes the schema check only: whether it holds the seats' providers is checked by resolvePool, not the schema", () => {
  assert.equal(OsaConfig.safeParse({ providers: { pool: [] } }).success, false);
  assert.equal(OsaConfig.safeParse({ providers: { pool: [{ provider: "claude-code" }, { provider: "codex-cli" }, { provider: "opencode-cli" }, { provider: "copilot-cli" }] } }).success, false);
  assert.equal(OsaConfig.safeParse({ providers: { pool: [{ provider: "claude-code" }] } }).success, true);
  assert.equal(OsaConfig.safeParse({ providers: { pool: [{ provider: "claude-code" }, { provider: "codex-cli" }, { provider: "opencode-cli" }] } }).success, true);
});

test("a pool entry with unknown keys is a loud error", () => {
  assert.equal(OsaConfig.safeParse({ providers: { pool: [{ provider: "claude-code", maxConcurent: 2 }] } }).success, false);
});

test("maxConcurrent 0 and 5 are rejected; 1 and 4 are accepted", () => {
  assert.equal(OsaConfig.safeParse({ providers: { pool: [{ provider: "claude-code", maxConcurrent: 0 }] } }).success, false);
  assert.equal(OsaConfig.safeParse({ providers: { pool: [{ provider: "claude-code", maxConcurrent: 5 }] } }).success, false);
  assert.equal(OsaConfig.safeParse({ providers: { pool: [{ provider: "claude-code", maxConcurrent: 1 }] } }).success, true);
  assert.equal(OsaConfig.safeParse({ providers: { pool: [{ provider: "claude-code", maxConcurrent: 4 }] } }).success, true);
});

test("fallback accepts off and auto, defaults to off, and rejects anything else", () => {
  assert.equal(OsaConfig.parse({}).providers.fallback, "off");
  assert.equal(OsaConfig.parse({ providers: { fallback: "off" } }).providers.fallback, "off");
  assert.equal(OsaConfig.parse({ providers: { fallback: "auto" } }).providers.fallback, "auto");
  assert.equal(OsaConfig.safeParse({ providers: { fallback: "on" } }).success, false);
  assert.equal(OsaConfig.safeParse({ providers: { fallback: true } }).success, false);
});

test("maxRunTokens: 999 is rejected, 1000 is accepted, and absent is accepted", () => {
  assert.equal(OsaConfig.safeParse({ providers: { maxRunTokens: 999 } }).success, false);
  assert.equal(OsaConfig.parse({ providers: { maxRunTokens: 1000 } }).providers.maxRunTokens, 1000);
  assert.equal(OsaConfig.parse({}).providers.maxRunTokens, undefined);
});

test("queueWaitMs defaults to 1800000 when absent, accepts 0, and rejects negative values", () => {
  assert.equal(OsaConfig.parse({}).tests.queueWaitMs, 1_800_000);
  assert.equal(OsaConfig.parse({ tests: {} }).tests.queueWaitMs, 1_800_000);
  assert.equal(OsaConfig.parse({ tests: { queueWaitMs: 0 } }).tests.queueWaitMs, 0);
  assert.equal(OsaConfig.safeParse({ tests: { queueWaitMs: -1 } }).success, false);
});
