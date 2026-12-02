import { test } from "node:test";
import assert from "node:assert/strict";
import { VERSION } from "./version.ts";

test("the version is a semver string", () => {
  assert.match(VERSION, /^\d+\.\d+\.\d+$/);
});
