// The --level and --accept-light-risk flags: a light level with its acknowledgement parses, and an acknowledgement without light is a usage error.

import { test } from "node:test";
import assert from "node:assert/strict";
import { UsageError } from "../domain/errors.ts";
import { parseArgs } from "./main.ts";

test("--level light and --accept-light-risk parse onto the osa command", () => {
  const command = parseArgs(["node", "osa", "make a word counter", "--yes", "--level", "light", "--accept-light-risk"]);
  assert.equal(command.kind, "osa");
  if (command.kind !== "osa") return;
  assert.equal(command.level, "light");
  assert.equal(command.acceptLightRisk, true);
  assert.equal(command.acceptLightRiskBy, "flag");
});

test("--level full parses with no acknowledgement", () => {
  const command = parseArgs(["node", "osa", "make a word counter", "--level", "full"]);
  if (command.kind !== "osa") assert.fail("expected an osa command");
  assert.equal(command.level, "full");
  assert.equal(command.acceptLightRisk, undefined);
});

test("--accept-light-risk without --level light is a usage error", () => {
  assert.throws(() => parseArgs(["node", "osa", "make a word counter", "--accept-light-risk"]), (e: unknown) => e instanceof UsageError && /only valid with --level light/.test(e.message));
  assert.throws(() => parseArgs(["node", "osa", "make a word counter", "--level", "full", "--accept-light-risk"]), UsageError);
});

test("--level takes only light or full", () => {
  assert.throws(() => parseArgs(["node", "osa", "make a word counter", "--level", "medium"]), (e: unknown) => e instanceof UsageError && /light or full/.test(e.message));
  assert.throws(() => parseArgs(["node", "osa", "make a word counter", "--level"]), UsageError);
});
