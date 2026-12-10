export function createLoader(load) {
  if (typeof load !== "function") {
    throw new TypeError("load must be a function");
  }
  // Maps a key to the promise of its value, so callers that arrive while a load is running share it.
  const cache = new Map();

  return {
    get(key) {
      if (cache.has(key)) {
        return cache.get(key);
      }
      const pending = (async () => load(key))();
      cache.set(key, pending);
      pending.catch(() => {
        if (cache.get(key) === pending) cache.delete(key);
      });
      return pending;
    },
    invalidate(key) {
      cache.delete(key);
    },
    clear() {
      cache.clear();
    },
    get size() {
      return cache.size;
    },
  };
}
