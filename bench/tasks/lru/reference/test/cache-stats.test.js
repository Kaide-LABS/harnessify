import { test } from "node:test";
import assert from "node:assert/strict";
import { CacheStats } from "../src/cache-stats.js";
test("snapshot", () => { const s = new CacheStats(); s.hit(); s.hit(); s.miss(); assert.deepEqual(s.snapshot(), { hits: 2, misses: 1, total: 3, hitRate: 2 / 3 }); });
test("empty hit rate is 0", () => assert.equal(new CacheStats().snapshot().hitRate, 0));
test("reset", () => { const s = new CacheStats(); s.hit(); s.reset(); assert.equal(s.snapshot().total, 0); });
