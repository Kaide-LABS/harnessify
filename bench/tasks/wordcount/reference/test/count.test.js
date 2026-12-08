import { test } from "node:test";
import assert from "node:assert/strict";
import { countWords } from "../src/count.js";
test("countWords sorts by count", () => assert.deepEqual(countWords(["b", "a", "b"]), [["b", 2], ["a", 1]]));
test("countWords breaks ties alphabetically", () => assert.deepEqual(countWords(["z", "a"]), [["a", 1], ["z", 1]]));
test("countWords of nothing is empty", () => assert.deepEqual(countWords([]), []));
