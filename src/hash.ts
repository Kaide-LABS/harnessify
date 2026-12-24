import { createHash } from "node:crypto";

/** SHA-256 hex of a string or bytes. */
export const sha256 = (data: string | Uint8Array): string => createHash("sha256").update(data).digest("hex");

/** Short hash used for lines and ranges (first 16 hex chars of SHA-256). */
export const short = (s: string): string => sha256(s).slice(0, 16);

/** Cheap 32-bit FNV-1a of a line's trimmed-right text, as 8 hex chars. Used only to RE-LOCATE a moved range, never to prove equality. */
export function lineHash(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}

/** 1-based starts of every place where `needle` occurs in `file` as whole consecutive lines. */
export function occurrences(file: readonly string[], needle: readonly string[]): number[] {
  const out: number[] = [];
  if (needle.length === 0) return out;
  for (let i = 0; i + needle.length <= file.length; i++) {
    let j = 0;
    while (j < needle.length && file[i + j] === needle[j]) j++;
    if (j === needle.length) out.push(i + 1);
  }
  return out;
}

/** Splits file text into lines the way every part of hfy counts them: CRLF and LF both end a line; a trailing newline does not add an empty line. */
export function splitLines(text: string): string[] {
  const lines = text.split(/\r?\n/);
  if (lines.length > 0 && lines[lines.length - 1] === "") lines.pop();
  return lines;
}
