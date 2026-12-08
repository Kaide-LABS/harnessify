import { test } from "node:test";
import assert from "node:assert/strict";
import { LruCache } from "../src/lru-cache.js";
test("evicts least recently used", () => { const c = new LruCache(2); c.set("a", 1); c.set("b", 2); c.get("a"); c.set("c", 3); assert.deepEqual(c.keys(), ["a", "c"]); });
test("has does not reorder", () => { const c = new LruCache(2); c.set("a", 1); c.set("b", 2); c.has("a"); assert.deepEqual(c.keys(), ["a", "b"]); });
test("bad capacity", () => assert.throws(() => new LruCache(0), RangeError));
