import test from "node:test";
import assert from "node:assert/strict";
import { isLeapYear, daysInMonth, dayOfYear } from "../src/calendar.js";

test("ordinary leap years", () => {
  assert.equal(isLeapYear(2024), true);
  assert.equal(isLeapYear(2023), false);
  assert.equal(isLeapYear(2100), false);
  assert.equal(isLeapYear(1900), false);
});

test("century years", () => {
  assert.equal(isLeapYear(2000), true);
  assert.equal(isLeapYear(1600), true);
  assert.equal(isLeapYear(1700), false);
});

test("days in month", () => {
  assert.equal(daysInMonth(2023, 1), 31);
  assert.equal(daysInMonth(2023, 4), 30);
  assert.equal(daysInMonth(2023, 2), 28);
  assert.equal(daysInMonth(2024, 2), 29);
  assert.equal(daysInMonth(2000, 2), 29);
});

test("day of year", () => {
  assert.equal(dayOfYear(2023, 1, 1), 1);
  assert.equal(dayOfYear(2023, 3, 1), 60);
  assert.equal(dayOfYear(2024, 3, 1), 61);
  assert.equal(dayOfYear(2023, 12, 31), 365);
  assert.equal(dayOfYear(2024, 12, 31), 366);
});

test("bad input", () => {
  assert.throws(() => isLeapYear(0), RangeError);
  assert.throws(() => isLeapYear(2024.5), RangeError);
  assert.throws(() => daysInMonth(2024, 13), RangeError);
  assert.throws(() => dayOfYear(2023, 4, 31), RangeError);
  assert.throws(() => dayOfYear(2023, 2, 29), RangeError);
  assert.throws(() => dayOfYear(2024, 2, 30), RangeError);
});
