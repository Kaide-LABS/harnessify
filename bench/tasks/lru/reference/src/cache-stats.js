export class CacheStats {
  #hits = 0;
  #misses = 0;
  hit() { this.#hits += 1; }
  miss() { this.#misses += 1; }
  reset() { this.#hits = 0; this.#misses = 0; }
  snapshot() {
    const total = this.#hits + this.#misses;
    return { hits: this.#hits, misses: this.#misses, total, hitRate: total === 0 ? 0 : this.#hits / total };
  }
}
