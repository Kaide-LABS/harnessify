// A bounded parallel map for lists of independent, read-only git calls. Every git call is a process start, which is where a build turn's time goes
// on Windows, and the calls in these lists do not depend on one another, so a few run at once. Results come back in the order of the list, and a
// failure surfaces exactly as it would from the sequential loop this replaces.

/**
 * Calls `fn` for every item with at most `limit` calls in flight and returns the results in the order of `items`. When calls fail, the error of the
 * LOWEST-indexed failure is thrown once every started call has settled (a sequential loop would have thrown that same error and started nothing
 * after it; here later, independent reads may already have run, which is harmless for the read-only calls this is for).
 */
export async function mapOrdered<T, R>(items: readonly T[], limit: number, fn: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const results: PromiseSettledResult<R>[] = new Array<PromiseSettledResult<R>>(items.length);
  let next = 0;
  const worker = async (): Promise<void> => {
    for (let index = next++; index < items.length; index = next++) {
      try {
        results[index] = { status: "fulfilled", value: await fn(items[index] as T, index) };
      } catch (reason) {
        results[index] = { status: "rejected", reason };
      }
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, worker));
  return results.map((r) => {
    if (r.status === "rejected") throw r.reason;
    return r.value;
  });
}
