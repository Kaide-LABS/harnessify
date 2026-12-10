export function createLoader(load) {
  if (typeof load !== "function") {
    throw new TypeError("load must be a function");
  }
  const cache = new Map();

  return {
    async get(key) {
      if (cache.has(key)) {
        return cache.get(key);
      }
      const value = await load(key);
      cache.set(key, value);
      return value;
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
