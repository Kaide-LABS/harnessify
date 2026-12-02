import { test } from "node:test";
import assert from "node:assert/strict";
import { summarizePlan } from "./plan-summary.ts";

const KIRO_LINE = "Kiro: kiro-cli is an opt-in provider.";

test("AC16: a plan with kiro-cli lists every seat, the opt-in line and the Kiro block", () => {
  const lines = summarizePlan([
    { seat: "0", provider: "claude-code", model: "opus" },
    { seat: "1", provider: "kiro-cli", model: "auto" },
    { seat: "2", provider: "codex-cli", model: null },
  ]);
  assert.equal(lines[0], "Plan: 3 seats");
  assert.equal(lines[1], "seat 0: provider claude-code, model opus");
  assert.equal(lines[2], "seat 1: provider kiro-cli, model auto");
  assert.equal(lines[3], "seat 2: provider codex-cli, model (none)");
  assert.ok(lines.includes("opt-in provider: kiro-cli"));
  assert.equal(lines.slice(-2)[0], KIRO_LINE);
  assert.match(lines.slice(-1)[0] as string, /^Kiro's pricing page says third-party automation harnesses/);
});

test("AC16: a plan without kiro-cli has no Kiro text", () => {
  const text = summarizePlan([{ seat: "0", provider: "claude-code", model: "opus" }, { seat: "1", provider: "codex-cli", model: "gpt" }]).join("\n");
  assert.doesNotMatch(text, /kiro/i);
  assert.doesNotMatch(text, /opt-in/);
});

test("a non-kiro caveated provider gets its own note line, once", () => {
  const lines = summarizePlan([{ seat: "0", provider: "copilot-cli", model: null }, { seat: "1", provider: "copilot-cli", model: null }]);
  assert.equal(lines.filter((l) => l.startsWith("note: copilot-cli is experimental")).length, 1);
  assert.doesNotMatch(lines.join("\n"), /Kiro/);
});

test("an unknown provider id does not crash and gets no note", () => {
  assert.deepEqual(summarizePlan([{ seat: "0", provider: "toString", model: null }]), ["Plan: 1 seats", "seat 0: provider toString, model (none)"]);
});

test("an empty seat list gives 0 seats", () => {
  assert.deepEqual(summarizePlan([]), ["Plan: 0 seats"]);
});

﻿test("AC16 (F1): a role on kiro-cli gives the role line, the opt-in line and the Kiro block", () => {
  const lines = summarizePlan(
    [{ seat: "0", provider: "claude-code", model: "opus" }, { seat: "1", provider: "codex-cli", model: null }],
    [{ seat: "researcher", provider: "kiro-cli", model: null }],
  );
  assert.equal(lines[0], "Plan: 2 seats");
  assert.equal(lines[3], "role researcher: provider kiro-cli, model (none)");
  assert.ok(lines.includes("opt-in provider: kiro-cli"));
  assert.ok(lines.includes(KIRO_LINE));
});

test("a plan with roles but no kiro-cli has no Kiro text", () => {
  const text = summarizePlan([{ seat: "0", provider: "claude-code", model: null }], [{ seat: "planner", provider: "codex-cli", model: "gpt" }]).join("\n");
  assert.doesNotMatch(text, /kiro/i);
});
