// `agents.reviewer.style`: "adversarial" by default, "standard" to switch back, and nothing else. Strict like its neighbours under `agents`.

import { test } from "node:test";
import assert from "node:assert/strict";
import { DriveConfig } from "./driver.ts";
import { OsaConfig, defaultOsaConfig } from "./osa-config.ts";
import { DEFAULT_REVIEWER_STYLE, RunConfig } from "./run.ts";

test("the reviewer style defaults to adversarial, with or without an agents section", () => {
  assert.equal(DEFAULT_REVIEWER_STYLE, "adversarial");
  assert.equal(defaultOsaConfig().agents.reviewer.style, "adversarial");
  assert.equal(OsaConfig.parse({}).agents.reviewer.style, "adversarial");
  assert.equal(OsaConfig.parse({ agents: { redTeam: true } }).agents.reviewer.style, "adversarial");
  assert.equal(OsaConfig.parse({ agents: { reviewer: {} } }).agents.reviewer.style, "adversarial");
});

test("the reviewer style accepts adversarial and standard only", () => {
  assert.equal(OsaConfig.parse({ agents: { reviewer: { style: "standard" } } }).agents.reviewer.style, "standard");
  assert.equal(OsaConfig.parse({ agents: { reviewer: { style: "adversarial" } } }).agents.reviewer.style, "adversarial");
  for (const bad of ["paranoid", "Standard", "", true, 1, null]) assert.throws(() => OsaConfig.parse({ agents: { reviewer: { style: bad } } }), String(bad));
});

test("an unknown key under agents.reviewer, and a reviewer that is not an object, are refused (strict, as the keys next to it)", () => {
  assert.throws(() => OsaConfig.parse({ agents: { reviewer: { style: "standard", depth: 3 } } }));
  assert.throws(() => OsaConfig.parse({ agents: { reviewer: "standard" } }));
  assert.throws(() => OsaConfig.parse({ agents: { reviewerStyle: "standard" } }));
});

test("the setting does not disturb the other agents settings", () => {
  const config = OsaConfig.parse({ agents: { reviewer: { style: "standard" } } });
  assert.equal(config.agents.implication, true);
  assert.equal(config.agents.redTeam, false);
  assert.equal(config.agents.application, true);
});

test("the run and drive configs take the style as an optional field and refuse any other value", () => {
  const drive = {
    repo_dir: "/tmp/x",
    baby_prd_path: "baby_prd.md",
    context_path: "context.md",
    target_total_phases: 1,
    driver_run_id: "3fa85f64-5717-4562-b3fc-2c963f66afa6",
    starting_phase: 1,
    starting_spec_path: "PHASE_1_SPEC.md",
    executor_providers: ["claude-code", "codex-cli"],
  };
  assert.equal(DriveConfig.parse(drive).reviewer_style, undefined);
  assert.equal(DriveConfig.parse({ ...drive, reviewer_style: "standard" }).reviewer_style, "standard");
  assert.throws(() => DriveConfig.parse({ ...drive, reviewer_style: "paranoid" }));
  assert.ok(RunConfig.shape.reviewer_style !== undefined);
});
