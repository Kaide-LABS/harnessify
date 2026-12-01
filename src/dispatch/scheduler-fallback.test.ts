// Step 4 of SW2 -- the backup provider choice: pickBackup picks the first healthy provider in the pool that is not the one that failed, and only
// for the failure kinds that mean "this provider cannot be used right now". Everything is in memory; these tests never start a process.

import { test } from "node:test";
import assert from "node:assert/strict";
import { createScheduler } from "./scheduler.ts";
import type { ProviderHealth } from "./scheduler.ts";

const pool = { "claude-code": 1, "codex-cli": 1, "opencode-cli": 1 } as const;

test("cli_missing with a healthy backup returns the backup", () => {
  const s = createScheduler({ limits: pool });
  assert.equal(s.pickBackup("claude-code", "cli_missing", {}), "codex-cli");
});

test("auth is a fallback trigger", () => {
  const s = createScheduler({ limits: pool });
  assert.equal(s.pickBackup("claude-code", "auth", {}), "codex-cli");
});

test("rate_limit is a fallback trigger", () => {
  const s = createScheduler({ limits: pool });
  assert.equal(s.pickBackup("claude-code", "rate_limit", {}), "codex-cli");
});

test("timeout, stalled, ceiling, malformed_output and network are not fallback triggers", () => {
  const s = createScheduler({ limits: pool });
  for (const kind of ["timeout", "stalled", "ceiling", "malformed_output", "network"]) {
    assert.equal(s.pickBackup("claude-code", kind, {}), null, `kind ${kind} must not pick a backup`);
  }
});

test("a null kind returns null", () => {
  const s = createScheduler({ limits: pool });
  assert.equal(s.pickBackup("claude-code", null, {}), null);
});

test("the backup is the first healthy candidate in pool order", () => {
  const s = createScheduler({ limits: { "opencode-cli": 1, "codex-cli": 1, "claude-code": 1 } });
  assert.equal(s.pickBackup("claude-code", "auth", {}), "opencode-cli");
});

test("an unhealthy candidate is skipped; when every other candidate is unhealthy the result is null", () => {
  const s = createScheduler({ limits: pool });
  const health: ProviderHealth = { "codex-cli": "unhealthy" };
  assert.equal(s.pickBackup("claude-code", "auth", health), "opencode-cli");
  assert.equal(s.pickBackup("claude-code", "auth", { "codex-cli": "unhealthy", "opencode-cli": "unhealthy" }), null);
});

test("a provider missing from the health map counts as healthy", () => {
  const s = createScheduler({ limits: pool });
  assert.equal(s.pickBackup("claude-code", "auth", { "codex-cli": "healthy" }), "codex-cli");
  assert.equal(s.pickBackup("claude-code", "auth", {}), "codex-cli");
});

test("the failed provider is never returned", () => {
  const s = createScheduler({ limits: { "claude-code": 1, "opencode-cli": 1 } });
  assert.notEqual(s.pickBackup("claude-code", "rate_limit", {}), "claude-code");
  assert.equal(s.pickBackup("opencode-cli", "rate_limit", {}), "claude-code");
});

test("returns null when the pool has only the failed provider", () => {
  const s = createScheduler({ limits: { "claude-code": 1 } });
  assert.equal(s.pickBackup("claude-code", "cli_missing", {}), null);
});

test("pickBackup takes no config: the same inputs always give the same answer", () => {
  const s = createScheduler({ limits: pool });
  const health: ProviderHealth = { "codex-cli": "unhealthy" };
  const first = s.pickBackup("claude-code", "rate_limit", health);
  for (let i = 0; i < 5; i += 1) assert.equal(s.pickBackup("claude-code", "rate_limit", health), first);
});
