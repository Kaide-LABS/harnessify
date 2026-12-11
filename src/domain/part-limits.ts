// The most parts one phase may be built in, and their letters. One place, so the config limit, the parts index, the declared-files reader and the
// run config's part index cannot drift apart. Why five: see docs/osa/swarm-more-parts.md (the gain of the n-th part falls as 1/(n(n-1)) while
// its fixed cost and its seams with the other parts, n-1 of them, grow).

export const MAX_PARTS = 5;
export const PART_LETTERS = ["A", "B", "C", "D", "E"] as const;
export type PartLetter = (typeof PART_LETTERS)[number];
