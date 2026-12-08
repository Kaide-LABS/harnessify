// `build.reviewDuringSuite`: off by default, a boolean, and independent of the other build settings.

import { test } from "node:test";
import assert from "node:assert/strict";
import { OsaConfig, defaultOsaConfig } from "./osa-config.ts";

test("reviewDuringSuite defaults to false, with or without a build section", () => {
  assert.equal(defaultOsaConfig().build.reviewDuringSuite, false);
  assert.equal(OsaConfig.parse({}).build.reviewDuringSuite, false);
  assert.equal(OsaConfig.parse({ build: { testScope: "full" } }).build.reviewDuringSuite, false);
});

test("reviewDuringSuite accepts true and false only", () => {
  assert.equal(OsaConfig.parse({ build: { reviewDuringSuite: true } }).build.reviewDuringSuite, true);
  assert.equal(OsaConfig.parse({ build: { reviewDuringSuite: false } }).build.reviewDuringSuite, false);
  assert.throws(() => OsaConfig.parse({ build: { reviewDuringSuite: "yes" } }));
  assert.throws(() => OsaConfig.parse({ build: { reviewDuringSuite: 1 } }));
});

test("reviewDuringSuite does not disturb the other build settings", () => {
  const config = OsaConfig.parse({ build: { reviewDuringSuite: true } });
  assert.equal(config.build.testScope, "touched");
  assert.deepEqual(config.build.parallel, { enabled: false, maxParts: 2, secondPass: "when-blocked" });
});
