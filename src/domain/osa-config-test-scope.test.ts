// `build.testScope`: "touched" by default, "full" is the opt-out, anything else is refused.

import { test } from "node:test";
import assert from "node:assert/strict";
import { OsaConfig, defaultOsaConfig } from "./osa-config.ts";

test("testScope defaults to touched, with or without a build section", () => {
  assert.equal(defaultOsaConfig().build.testScope, "touched");
  assert.equal(OsaConfig.parse({}).build.testScope, "touched");
  assert.equal(OsaConfig.parse({ build: { parallel: { enabled: true } } }).build.testScope, "touched");
});

test("testScope accepts touched and full only", () => {
  assert.equal(OsaConfig.parse({ build: { testScope: "full" } }).build.testScope, "full");
  assert.equal(OsaConfig.parse({ build: { testScope: "touched" } }).build.testScope, "touched");
  assert.throws(() => OsaConfig.parse({ build: { testScope: "some" } }));
  assert.throws(() => OsaConfig.parse({ build: { testScope: true } }));
});

test("testScope does not disturb the parallel settings", () => {
  const config = OsaConfig.parse({ build: { testScope: "full" } });
  assert.deepEqual(config.build.parallel, { enabled: false, maxParts: 2, secondPass: "when-blocked" });
});
