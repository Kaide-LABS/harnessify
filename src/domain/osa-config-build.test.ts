// The `build.parallel` config section (PHASE_6_SPEC.md, B4a): off by default with a part limit of 2 (AC28), and its refusals.

import { test } from "node:test";
import assert from "node:assert/strict";
import { OsaConfig, defaultOsaConfig } from "./osa-config.ts";

test("an existing config without a build section parses with parallel parts off and a part limit of 2 (AC28)", () => {
  const config = OsaConfig.parse({ process: { level: "auto" } });
  assert.deepEqual(config.build.parallel, { enabled: false, maxParts: 2, secondPass: "when-blocked" });
  assert.equal(defaultOsaConfig().build.parallel.enabled, false);
  assert.equal(defaultOsaConfig().build.parallel.maxParts, 2);
});

test("maxParts 1 to 5 are accepted (the default stays 2); above 5, below 1, and a relative worktreeRoot are refused", () => {
  for (const n of [1, 2, 3, 4, 5]) assert.equal(OsaConfig.parse({ build: { parallel: { maxParts: n } } }).build.parallel.maxParts, n);
  assert.throws(() => OsaConfig.parse({ build: { parallel: { maxParts: 6 } } }));
  assert.throws(() => OsaConfig.parse({ build: { parallel: { maxParts: 0 } } }));
  assert.throws(() => OsaConfig.parse({ build: { parallel: { worktreeRoot: "wt" } } }));
  assert.throws(() => OsaConfig.parse({ build: { parallel: { worktreeRoot: "./wt" } } }));
});

test("an absolute worktreeRoot in either style is accepted", () => {
  assert.equal(OsaConfig.parse({ build: { parallel: { worktreeRoot: "C:\\osa-wt" } } }).build.parallel.worktreeRoot, "C:\\osa-wt");
  assert.equal(OsaConfig.parse({ build: { parallel: { worktreeRoot: "/var/tmp/osa-wt" } } }).build.parallel.worktreeRoot, "/var/tmp/osa-wt");
});

test("installCommand must be a non-empty argv array; it is validated and never run here", () => {
  assert.throws(() => OsaConfig.parse({ build: { parallel: { installCommand: [] } } }));
  assert.throws(() => OsaConfig.parse({ build: { parallel: { installCommand: [""] } } }));
  assert.throws(() => OsaConfig.parse({ build: { parallel: { installCommand: "npm ci" } } }));
  assert.deepEqual(OsaConfig.parse({ build: { parallel: { installCommand: ["npm", "ci"] } } }).build.parallel.installCommand, ["npm", "ci"]);
});

test("unknown keys inside build.parallel are a loud error", () => {
  assert.throws(() => OsaConfig.parse({ build: { parallel: { enabled: true, maxParts2: 2 } } }));
});

test('build.parallel.secondPass takes "never", "when-blocked" or "always" and nothing else', () => {
  for (const secondPass of ["never", "when-blocked", "always"] as const) {
    assert.equal(OsaConfig.parse({ build: { parallel: { secondPass } } }).build.parallel.secondPass, secondPass);
  }
  assert.throws(() => OsaConfig.parse({ build: { parallel: { secondPass: "twice" } } }), /secondPass/);
});
