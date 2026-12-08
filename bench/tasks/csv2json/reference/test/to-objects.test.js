import { test } from "node:test";
import assert from "node:assert/strict";
import { toObjects } from "../src/to-objects.js";
test("header becomes keys", () => assert.deepEqual(toObjects([["a", "b"], ["1", "2"]]), [{ a: "1", b: "2" }]));
test("short row is padded", () => assert.deepEqual(toObjects([["a", "b"], ["1"]]), [{ a: "1", b: "" }]));
test("no rows", () => assert.deepEqual(toObjects([]), []));
