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

/** Concept groups: a query word in a group also searches the others (at reduced weight). */
const CONCEPTS: readonly (readonly string[])[] = [
  ["auth", "authenticate", "authentication", "login", "signin", "sign", "session", "token", "credential", "password"],
  ["delete", "remove", "destroy", "drop", "unlink", "erase"],
  ["create", "add", "insert", "make", "build", "generate"],
  ["fetch", "get", "request", "download", "retrieve", "load"],
  ["send", "post", "upload", "write", "emit", "publish", "dispatch"],
  ["error", "exception", "fail", "failure", "fault", "throw", "panic", "crash"],
  ["parse", "decode", "deserialize", "tokenize", "lex", "read"],
  ["serialize", "encode", "stringify", "format", "render", "print"],
  ["test", "spec", "assert", "expect", "verify", "check"],
  ["config", "configuration", "setting", "option", "env", "environment", "flag"],
  ["log", "logger", "logging", "trace", "debug", "audit"],
  ["cache", "memo", "memoize", "store"],
  ["count", "total", "sum", "tally", "number"],
  ["file", "path", "directory", "folder", "fs"],
  ["user", "account", "profile", "member"],
  ["db", "database", "sql", "query", "table", "schema", "connection", "pool"],
  ["retry", "backoff", "again", "resilient"],
  ["http", "request", "response", "endpoint", "api", "rest", "url"],
  ["arg", "argument", "args", "cli", "command", "flag", "option"],
  ["hash", "digest", "checksum", "sha"],
  ["word", "token", "term"],
  ["protect", "preserve", "keep", "survive", "retain", "guard", "safe", "never", "immutable"],
  ["trim", "prune", "shorten", "compress", "truncate", "cut"],
];

const CONCEPT_OF = new Map<string, number[]>();
CONCEPTS.forEach((group, gi) => {
  for (const w of new Set(group.map(stem))) CONCEPT_OF.set(w, [...(CONCEPT_OF.get(w) ?? []), gi]);
});

const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;

/** Scripts written without spaces are indexed as overlapping pairs of characters, so a phrase finds the text that contains it. */
function pairs(w: string): string[] {
  const c = [...w];
  return c.length < 3 ? [w] : c.slice(1).map((x, i) => (c[i] as string) + x);
}

export const isAscii = (s: string): boolean => !/[^\x00-\x7f]/.test(s);

/** One spelling for a name however it is written: readCloses, read_closes and READ_CLOSES are the same key. */
export const nameKey = (name: string): string => name.replace(/_/g, "").toLowerCase();

const NAME_ASCII = /([A-Za-z_$][\w$]*)(\s?\()?/g;
const NAME = /([\p{L}_$][\p{L}\p{N}_$]*)(\s?\()?/gu;
const COMPOUND = /[^_$]_+[^_$]|[a-z][A-Z]/;
const NOT_A_REF = new Set("if for while switch catch return function def func fn and or not in is with elif else await typeof assert print super new do async lambda except yield raise throw".split(" "));

/** The names a piece of code calls or mentions: anything followed by "(", and every name of two or more parts. Its own definition does not count. */
export function references(text: string, own: string | null = null): string[] {
  const out: string[] = [];
  let ownLeft = own === null ? 0 : 1;
  for (const [, name, call] of text.matchAll(isAscii(text) ? NAME_ASCII : NAME)) {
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

/** Splits text into lowercase sub-word tokens: camelCase, snake_case, kebab-case, digits; stop words dropped; stemmed. Pure. */
export function tokenize(text: string): string[] {
  const out: string[] = [];
  const words = text.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2").split(isAscii(text) ? /[^A-Za-z0-9]+/ : /[^\p{L}\p{N}\p{M}]+/u);
  for (const raw of words) {
    const w = raw.toLowerCase();
    if (w !== "" && CJK.test(w)) {
      out.push(...pairs(w));
      continue;
    }
    if (w.length < 2 || STOP.has(w)) continue;
    out.push(stem(w));
  }
  return out;
}


/** Related words for query expansion: for each stemmed query token, the stemmed words of its concept groups (excluding the query's own). */
export function expandConcepts(queryTokens: readonly string[]): string[] {
  const seen = new Set(queryTokens);
  const out = new Set<string>();
  for (const t of seen) {
    for (const gi of CONCEPT_OF.get(t) ?? []) {
      for (const related of CONCEPTS[gi] as readonly string[]) {
        const rs = stem(related);
        if (!seen.has(rs)) out.add(rs);
      }
    }
  }
  return [...out];
}
