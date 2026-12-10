# Phase 1: caching loader

Module `src/loader.js` exports `createLoader(load)`. `load(key)` is an async function supplied by the caller.
`createLoader` returns `{ get(key), invalidate(key), clear(), size }`.

## Acceptance criteria

1. `get(key)` resolves to what `load(key)` resolves to.
2. After a key has loaded, later `get` calls for it return the cached value without calling `load` again.
3. When several `get` calls for the same key are made while the first load is still running, `load` is called once for that key and every caller receives the same value.
4. Keys are independent: loading one key never waits for, or reuses, another key.
5. When `load` rejects, every caller waiting on that load receives the rejection, nothing is cached, and the next `get` for the key calls `load` again.
6. `invalidate(key)` forgets one key; `clear()` forgets all keys. The next `get` calls `load` again.
7. `size` is the number of keys that are cached or loading.
