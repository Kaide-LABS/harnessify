// Tokenisation for the index. Reused from KStack's src/code-index/tokenize.ts (sub-word splitting, light stemming, stop list, concept groups);
// the hashed 65,536-bucket vectors are NOT reused: terms here are real strings in an inverted index, so two terms never share a bucket.

import { stem } from "./stem.ts";

/** Tokens that carry no meaning in code. */
const STOP = new Set([
  "the", "and", "for", "are", "but", "not", "you", "all", "any", "can", "had", "her", "was", "one", "our", "out", "has", "have", "this", "that", "with", "from", "into",
  "const", "let", "var", "function", "return", "if", "else", "elif", "for", "while", "do", "switch", "case", "break", "continue", "import", "export", "default", "from", "as",
  "class", "new", "this", "self", "true", "false", "null", "none", "undefined", "async", "await", "def", "fn", "func", "public", "private", "protected", "static", "void",
  "int", "string", "number", "boolean", "bool", "type", "interface", "extends", "implements", "readonly", "try", "catch", "finally", "throw", "of", "in", "is", "or", "to", "an", "be",
]);

const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;

/** Scripts written without spaces are indexed as overlapping pairs of characters, so a phrase finds the text that contains it. */
function pairs(w: string): string[] {
  const c = [...w];
  return c.length < 3 ? [w] : c.slice(1).map((x, i) => (c[i] as string) + x);
}

/** Has the text no letters outside a-z? Dashes, quotes, arrows and emoji do not count, so most prose takes the fast ASCII path below. */
const isPlain = (s: string): boolean => !/[^\x00-\xbf\u2000-\u2bff\u3000-\u303f\ufe0f\ufeff\ud83c-\ud83e\udc00-\udfff]/.test(s);

/** One spelling for a name however it is written: readCloses, read_closes and READ_CLOSES are the same key. */
export const nameKey = (name: string): string => name.replace(/_/g, "").toLowerCase();

const NAME_ASCII = /([A-Za-z_$][\w$]*)(\s?\()?/g;
const NAME = /([\p{L}_$][\p{L}\p{N}_$]*)(\s?\()?/gu;
const COMPOUND = /[^_$]_+[^_$]|[a-z][A-Z]/;
const NOT_A_REF = new Set("if for while switch catch return function def func fn and or not in is with elif else await typeof assert print super new do async lambda except yield raise throw".split(" "));

/** Words that the index does not look up as names, even before "(". */
export const isKeyword = (name: string): boolean => NOT_A_REF.has(name.toLowerCase());

/** The names a piece of code calls or mentions: anything followed by "(", and every name of two or more parts. Its own definition does not count. */
export function references(text: string, own: string | null = null): string[] {
  const out: string[] = [];
  let ownLeft = own === null ? 0 : 1;
  for (const [, name, call] of text.matchAll(isPlain(text) ? NAME_ASCII : NAME)) {
    const m = name as string;
    if ((call === undefined && !COMPOUND.test(m)) || NOT_A_REF.has(m)) continue;
    if (ownLeft > 0 && m === own) {
      ownLeft--;
      continue;
    }
    const k = nameKey(m).replaceAll("$", "");
    if (k.length >= 2) out.push(k);
  }
  return out;
}

const PLAIN_WORD = /[A-Za-z0-9]+/g;
const ANY_WORD = /[\p{L}\p{N}\p{M}]+/gu;
/** Raw word (as split at case changes) to its term, or "" if it is dropped. Code repeats its words, so this saves most of the work. */
const terms = new Map<string, string>();

function termOf(raw: string): string {
  let t = terms.get(raw);
  if (t === undefined) {
    const w = raw.toLowerCase();
    t = w.length < 2 || STOP.has(w) ? "" : stem(w);
    if (terms.size > 200_000) terms.clear();
    terms.set(raw, t);
  }
  return t;
}

/** Splits text into lowercase sub-word tokens: camelCase, snake_case, kebab-case, digits; stop words dropped; stemmed. Pure. */
export function tokenize(text: string): string[] {
  const out: string[] = [];
  const plain = isPlain(text);
  for (const raw of text.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2").match(plain ? PLAIN_WORD : ANY_WORD) ?? []) {
    if (!plain && CJK.test(raw)) {
      for (const p of pairs(raw.toLowerCase())) out.push(p); // not push(...): a long run has more pairs than a call takes arguments
      continue;
    }
    const t = termOf(raw);
    if (t !== "") out.push(t);
  }
  return out;
}
