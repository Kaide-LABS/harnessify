import { test } from "node:test";
import assert from "node:assert/strict";
import { tokenize } from "../src/tokenize.js";
test("tokenize splits and lowercases", () => assert.deepEqual(tokenize("Hello, World! hello"), ["hello", "world", "hello"]));
test("tokenize keeps inner apostrophes", () => assert.deepEqual(tokenize("don't stop"), ["don't", "stop"]));
test("tokenize of nothing is empty", () => assert.deepEqual(tokenize("?!"), []));
