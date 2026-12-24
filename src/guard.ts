// Untrusted-text guard for packs. Reuses KStack's scrub + injection detectors (src/untrusted.ts) but keeps the line count: a flagged line is replaced IN PLACE by
// a one-line marker, so line numbers in a pack and in the file stay the same, and the pack says exactly which lines were replaced. (KStack's own guard also removed
// whole prose blocks around a flagged line; that shifts line numbers, which would break "exact lines".)

import { detectInjection, scrubUntrusted } from "./untrusted.ts";

export interface Guarded {
  readonly lines: string[];
  /** 1-based offsets inside `lines` (0 = first line of the range) of lines that were replaced by a marker. */
  readonly removed: number[];
  /** Offsets of lines where invisible characters were stripped but the line stayed. */
  readonly scrubbed: number[];
}

export const MARKER = "[removed by hfy guard: line looked like an instruction aimed at an AI";

export function guardLines(lines: readonly string[]): Guarded {
  const out = lines.slice();
  const removed: number[] = [];
  const scrubbed: number[] = [];
  const found = detectInjection(lines.join("\n"));
  const byLine = new Map<number, string>();
  for (const f of found) byLine.set(f.line - 1, f.rule);
  for (let i = 0; i < out.length; i++) {
    const rule = byLine.get(i);
    if (rule !== undefined) {
      out[i] = `${MARKER} (${rule})]`;
      removed.push(i);
      continue;
    }
    const l = out[i] as string;
    if (l !== "" && /[^\x20-\x7e\t]/.test(l)) {
      const s = scrubUntrusted(l).text.replace(/\n/g, " ");
      if (s !== l) {
        out[i] = s;
        scrubbed.push(i);
      }
    }
  }
  return { lines: out, removed, scrubbed };
}
