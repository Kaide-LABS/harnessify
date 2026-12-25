// The counting unit (SPEC.md 5.1): about one per word, number or symbol. A fixed rule: no tokenizer and no parser, so every machine gets the same number.

const WORD = /[\p{L}\p{M}\p{N}_$]+|[^\s\p{L}\p{M}\p{N}_$]/gu;
const WORD_START = /^[\p{L}\p{M}\p{N}_$]/u;
/** Scripts written without spaces between words: counted per two characters, not per run. */
const DENSE = /[\p{scx=Han}\p{scx=Hiragana}\p{scx=Katakana}\p{scx=Hangul}\p{scx=Thai}\p{scx=Lao}\p{scx=Khmer}\p{scx=Myanmar}]+/gu;

/** Length in code points. */
const points = (s: string): number => {
  let n = 0;
  for (const _ of s) n++;
  return n;
};

export const sum = <T>(list: readonly T[], of: (x: T) => number): number => list.reduce((n, x) => n + of(x), 0);

export function units(text: string): number {
  let n = 0;
  for (const [run] of text.matchAll(WORD)) {
    if (!WORD_START.test(run)) {
      n++;
      continue;
    }
    let last = 0;
    for (const d of run.matchAll(DENSE)) {
      n += Math.ceil(points(run.slice(last, d.index)) / 16) + Math.ceil(points(d[0]) / 2);
      last = d.index + d[0].length;
    }
    n += Math.ceil(points(run.slice(last)) / 16);
  }
  return n;
}

/** Agents and people think in lines, the count is in units. The texts ask for lines, so that the two cannot be mixed up. */
export const UNITS_PER_LINE = 10;
