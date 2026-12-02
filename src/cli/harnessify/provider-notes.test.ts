import { test } from "node:test";
import assert from "node:assert/strict";
import { ADAPTER_REGISTRY } from "../../adapters/registry.ts";
import { PROVIDER_NOTES } from "./provider-notes.ts";

test("PROVIDER_NOTES has exactly one row per registry provider", () => {
  assert.deepEqual(Object.keys(PROVIDER_NOTES).sort(), Object.keys(ADAPTER_REGISTRY).sort());
});

test("kiro-cli is opt-in with the terms caveat", () => {
  const note = PROVIDER_NOTES["kiro-cli"];
  assert.equal(note.optIn, true);
  assert.match(note.caveat ?? "", /third-party automation harnesses/);
  assert.match(note.caveat ?? "", /Confirm Kiro's terms/);
});
