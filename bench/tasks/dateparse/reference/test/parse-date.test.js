import { test } from "node:test";
import assert from "node:assert/strict";
import { parseDate } from "../src/parse-date.js";
test("iso", () => assert.deepEqual(parseDate("2024-03-05"), { year: 2024, month: 3, day: 5 }));
test("long form", () => assert.deepEqual(parseDate("5 mar 2024"), { year: 2024, month: 3, day: 5 }));
test("leap day", () => { assert.notEqual(parseDate("2024-02-29"), null); assert.equal(parseDate("2023-02-29"), null); });
