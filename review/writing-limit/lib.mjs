// Shared helpers for the analysis scripts of docs/WRITING_LIMIT_SPEC.md. Analysis only, not product code. No model is called.
// `units` is the counting rule proposed in the spec (section 4.2), written out here so the numbers in the spec can be reproduced.

/** Units of a text: one per run of ASCII word characters (plus one for every further 16 characters), one per other non-space character. */
export function units(text) {
  let n = 0;
  for (const m of text.matchAll(/[A-Za-z0-9_$]+|[^\sA-Za-z0-9_$]/gu)) n += /^[A-Za-z0-9_$]/.test(m[0]) ? Math.ceil(m[0].length / 16) : 1;
  return n;
}
export const nws = (text) => text.replace(/\s+/g, "").length;
export const lines = (text) => text.split("\n").filter((l) => l.trim() !== "").length;

const TEST = /(^|\/)(tests?|__tests__|spec|e2e|evals?)\/|\.(test|spec)\.[a-z]+$|(^|\/)test_[^/]+\.py$|_test\.(py|go)$|(^|\/)checks\.(py|mjs)$/;
const DOCS = /\.(md|mdx|rst|txt|adoc)$|(^|\/)(docs?|LICENSE|NOTICE)(\/|$)/i;
const LOCK = /(^|\/)(package-lock\.json|yarn\.lock|pnpm-lock\.yaml|Cargo\.lock|poetry\.lock|uv\.lock|go\.sum|Gemfile\.lock|composer\.lock)$/;
const VENDOR = /(^|\/)(node_modules|vendor|third_party|dist|build|out|target|\.venv|venv|__pycache__)\//;
const GENERATED = /\.min\.(js|css)$|\.map$|\.snap$|\.pb\.go$|_pb2\.py$|\.generated\.|(^|\/)generated\//;
const CONFIG = /\.(json|ya?ml|toml|ini|cfg|conf|env|lock|xml|plist|properties)$|(^|\/)(Dockerfile|Makefile|\.[^/]+rc)$|\.config\.[a-z]+$/;
const DATA = /\.(csv|tsv|jsonl|ndjson|sql|svg|enc|patch|diff)$|(^|\/)(fixtures?|testdata|data)\//;
const CODE = /\.(ts|tsx|js|jsx|mjs|cjs|py|go|rs|java|kt|swift|c|h|cc|cpp|hpp|cs|rb|php|sh|bash|ps1|lua|scala|sql|html|css|scss|vue|svelte)$/;

/** The class of a path. First match wins, in the order of the spec. */
export function classOf(path) {
  if (VENDOR.test(path)) return "vendored";
  if (LOCK.test(path)) return "lock";
  if (GENERATED.test(path)) return "generated";
  if (DOCS.test(path)) return "docs";
  if (TEST.test(path)) return "test";
  if (DATA.test(path)) return "data";
  if (CONFIG.test(path)) return "config";
  if (CODE.test(path)) return "code";
  return "other";
}

/** Lines of `added` that are not matched by a line of `removed` with the same text once all whitespace is taken out (a multiset difference). */
export function netAdded(added, removed) {
  const key = (l) => l.replace(/\s+/g, "");
  const have = new Map();
  for (const l of removed) {
    const k = key(l);
    if (k !== "") have.set(k, (have.get(k) ?? 0) + 1);
  }
  const out = [];
  for (const l of added) {
    const k = key(l);
    if (k === "") continue;
    const n = have.get(k) ?? 0;
    if (n > 0) have.set(k, n - 1);
    else out.push(l);
  }
  return out;
}

export const quantile = (sorted, q) => (sorted.length === 0 ? NaN : sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))]);
export const median = (xs) => quantile([...xs].sort((a, b) => a - b), 0.5);

/** A small repeatable random source (mulberry32). */
export function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}
