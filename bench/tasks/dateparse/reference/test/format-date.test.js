import { test } from "node:test";
import assert from "node:assert/strict";
import { formatDate } from "../src/format-date.js";
test("iso", () => assert.equal(formatDate({ year: 2024, month: 3, day: 5 }, "iso"), "2024-03-05"));
test("long", () => assert.equal(formatDate({ year: 2024, month: 3, day: 5 }, "long"), "5 March 2024"));
test("unknown style", () => assert.throws(() => formatDate({ year: 2024, month: 3, day: 5 }, "x"), TypeError));
