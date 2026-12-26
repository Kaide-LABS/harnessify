// The record of the last look on Windows, where another process can hold the file for a moment.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { put, refused, tmp } from "../limit/testkit.ts";
import { EMPTY, writeRecord } from "./record.ts";

test("a rename that Windows refuses for a moment is tried again; one that is refused for good is told and leaves the old record", () => {
  const dir = tmp();
  const file = join(dir, "check-skills.json");
  put(dir, { "check-skills.json": "old" });
  let written = true;
  refused(Infinity, file, () => void (written = writeRecord(file, EMPTY, false)));
  assert.deepEqual([written, readFileSync(file, "utf8"), readdirSync(dir)], [false, "old", ["check-skills.json"]]);
  assert.equal(refused(3, file, () => void (written = writeRecord(file, EMPTY, false))), 4);
  assert.deepEqual([written, JSON.parse(readFileSync(file, "utf8")), readdirSync(dir)], [true, EMPTY, ["check-skills.json"]]);
});
