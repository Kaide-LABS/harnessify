import { assert, runChecks } from "../../lib/accept-kit.mjs";
const cache = async (l, n) => new ((await l("src/lru-cache.js")).LruCache)(n);
await runChecks([
  ["LruCache stores and reads", async (l) => { const c = await cache(l, 2); c.set("a", 1); assert.equal(c.get("a"), 1); assert.equal(c.get("zz"), undefined); assert.equal(c.size, 1); }],
  ["LruCache evicts the least recently used", async (l) => { const c = await cache(l, 2); c.set("a", 1); c.set("b", 2); c.set("c", 3); assert.deepEqual(c.keys(), ["b", "c"]); assert.equal(c.has("a"), false); }],
  ["LruCache get refreshes recency", async (l) => { const c = await cache(l, 2); c.set("a", 1); c.set("b", 2); c.get("a"); c.set("c", 3); assert.deepEqual(c.keys(), ["a", "c"]); }],
  ["LruCache has does not refresh recency", async (l) => { const c = await cache(l, 2); c.set("a", 1); c.set("b", 2); c.has("a"); c.set("c", 3); assert.deepEqual(c.keys(), ["b", "c"]); }],
  ["LruCache set on an existing key refreshes it", async (l) => { const c = await cache(l, 2); c.set("a", 1); c.set("b", 2); c.set("a", 9); assert.deepEqual(c.keys(), ["b", "a"]); assert.equal(c.get("a"), 9); }],
  ["LruCache rejects a bad capacity", async (l) => { const { LruCache } = await l("src/lru-cache.js"); for (const n of [0, -1, 1.5]) assert.throws(() => new LruCache(n), RangeError); }],
  ["CacheStats counts hits and misses", async (l) => { const s = new ((await l("src/cache-stats.js")).CacheStats)(); s.hit(); s.hit(); s.miss(); assert.deepEqual(s.snapshot(), { hits: 2, misses: 1, total: 3, hitRate: 2 / 3 }); }],
  ["CacheStats hitRate is 0 when empty", async (l) => assert.equal(new ((await l("src/cache-stats.js")).CacheStats)().snapshot().hitRate, 0)],
  ["CacheStats reset clears counts", async (l) => { const s = new ((await l("src/cache-stats.js")).CacheStats)(); s.hit(); s.reset(); assert.deepEqual(s.snapshot(), { hits: 0, misses: 0, total: 0, hitRate: 0 }); }],
]);
