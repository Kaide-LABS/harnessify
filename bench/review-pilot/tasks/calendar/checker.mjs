import assert from "node:assert/strict";
import { repoArg, load, runChecks } from "../_kit.mjs";

const repo = repoArg();
const { isLeapYear, daysInMonth, dayOfYear } = await load(repo, "src/calendar.js");

await runChecks([
  ["AC1 ordinary", () => {
    assert.equal(isLeapYear(2024), true);
    assert.equal(isLeapYear(2023), false);
  }],
  ["AC1 centuries not divisible by 400", () => {
    assert.equal(isLeapYear(1900), false);
    assert.equal(isLeapYear(2100), false);
  }],
  ["AC1 centuries divisible by 400", () => {
    assert.equal(isLeapYear(2000), true);
    assert.equal(isLeapYear(1600), true);
    assert.equal(isLeapYear(2400), true);
  }],
  ["AC2 February 2000 has 29 days", () => assert.equal(daysInMonth(2000, 2), 29)],
  ["AC3 day of year in 2000", () => {
    assert.equal(dayOfYear(2000, 3, 1), 61);
    assert.equal(dayOfYear(2000, 12, 31), 366);
  }],
  ["AC4/AC5 range errors", () => {
    assert.throws(() => isLeapYear(10000), RangeError);
    assert.throws(() => dayOfYear(2000, 2, 30), RangeError);
    assert.throws(() => dayOfYear(1900, 2, 29), RangeError);
  }],
]);
