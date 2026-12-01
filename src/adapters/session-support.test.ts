import { test } from "node:test";
import assert from "node:assert/strict";
import { PROVIDER_IDS } from "../domain/run.ts";
import { SESSION_SUPPORT, sessionSupportFor } from "./session-support.ts";

test("every provider has a session-support entry with evidence", () => {
  assert.deepEqual(Object.keys(SESSION_SUPPORT).sort(), [...PROVIDER_IDS].sort());
  for (const provider of PROVIDER_IDS) {
    const s = sessionSupportFor(provider);
    assert.equal(s, SESSION_SUPPORT[provider]);
    assert.ok(s.evidence.trim().length > 0, provider);
  }
});

test("kind is none exactly when both flags and the id format are null", () => {
  for (const provider of PROVIDER_IDS) {
    const s = SESSION_SUPPORT[provider];
    const allNull = s.createFlag === null && s.reopenFlag === null && s.idFormat === null;
    const noneNull = s.createFlag !== null && s.reopenFlag !== null && s.idFormat !== null;
    assert.equal(s.kind === "none", allNull, provider);
    assert.equal(s.kind === "caller-chosen", noneNull, provider);
  }
});

test("claude-code and opencode-cli use their verified flags; the others take the fallback", () => {
  assert.deepEqual(
    { ...SESSION_SUPPORT["claude-code"], evidence: "" },
    { kind: "caller-chosen", createFlag: "--session-id", reopenFlag: "--resume", idFormat: "uuid", evidence: "" },
  );
  assert.deepEqual(
    { ...SESSION_SUPPORT["opencode-cli"], evidence: "" },
    { kind: "caller-chosen", createFlag: "--session", reopenFlag: "--session", idFormat: "opencode", evidence: "" },
  );
  for (const provider of ["codex-cli", "copilot-cli", "antigravity-cli"] as const) {
    assert.equal(SESSION_SUPPORT[provider].kind, "none", provider);
  }
});

test("kiro-cli takes no caller-chosen id: its build turns use the fallback (Kiro generates the session id itself)", () => {
  assert.equal(SESSION_SUPPORT["kiro-cli"].kind, "none");
  assert.ok(SESSION_SUPPORT["kiro-cli"].evidence.includes("--resume-id"));
});
