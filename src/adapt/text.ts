// What stands between hostile text and the person's screen (or our record): control characters become visible codes, secrets become a label, length is capped.
// Everything the command prints, stores or writes as JSON goes through `show` (see `showDeep`), so there is one place to check.

/** A small rule set of our own until the filter of Part B exists. It finds shapes, not meaning. */
const VENDOR: readonly { readonly kind: string; readonly re: RegExp }[] = [
  { kind: "private key", re: /-----BEGIN [A-Z ]{0,30}PRIVATE KEY(?: BLOCK)?-----(?:[\s\S]*?-----END [A-Z ]{0,30}PRIVATE KEY(?: BLOCK)?-----|[\s\S]*)/g },
  { kind: "vendor key", re: /(?:(?<![A-Za-z])sk-[A-Za-z0-9_-]{20,}|(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{16,}|gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}|glpat-[A-Za-z0-9_-]{18,}|xox[a-z]-[A-Za-z0-9-]{10,}|(?:AKIA|ASIA)[A-Z0-9]{16}|AIza[A-Za-z0-9_-]{30,}|ya29\.[A-Za-z0-9_-]{20,}|npm_[A-Za-z0-9]{30,}|pypi-[A-Za-z0-9_-]{40,}|hf_[A-Za-z0-9]{30,}|SG\.[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,})/g },
  { kind: "signed token", re: /eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}(?:\.[A-Za-z0-9_-]+)?/g },
  { kind: "webhook address", re: /(?<=hooks\.slack\.com\/services\/|discord(?:app)?\.com\/api\/webhooks\/)[A-Za-z0-9/_-]{20,}/g },
];
const WORDS = "pass(?:word|wd|phrase)|pwd|secret|token|api[_-]?key|access[_-]?key|private[_-]?key|credentials?|auth";
/** Value after a telling word. Group 1 = what stays, group 2 = the value. */
const TELLING: readonly { readonly kind: string; readonly re: RegExp }[] = [
  { kind: "login in an address", re: /(:\/\/[^\s/:@"']{0,100}:)([^\s/@"']{1,300})(?=@)/g },
  { kind: "bearer token", re: /(\b(?:bearer|basic)\s+)([A-Za-z0-9._~+/=-]{12,})/gi },
  { kind: "login option", re: /(\s(?:-u|--user)[= ]+["']?[^\s:"']{1,100}:)([^\s"']{3,})/g },
  { kind: "secret option", re: new RegExp(`(--?[a-z-]{0,20}(?:${WORDS})(?:[= ]|\\s)+["']?)([^\\s"'\`-][^\\s"'\`]{3,})`, "gi") },
  { kind: "secret next to a telling word", re: new RegExp(`((?:${WORDS})[A-Za-z0-9_-]{0,40}\\\\?["']?\\s{0,4}[:=]\\s{0,4}\\\\?["']?)([^\\s"'\`,;&\\\\]{6,})`, "gi") },
];

const REFERENCE = /^(?:\$|%[A-Z_]+%|<|\{\{|\*+$|x+$|\.\.\.|process\.|os\.)/i;
const PLACEHOLDER = /example|your|placeholder|change-?me|dummy|sample|redacted|hidden|xxxx|\.\.\.|\*\*\*|fixme|todo|^(?:my|old|new|the)?[-_]?(?:secret|pass(?:word)?|pwd|token|user)[-_]?\d{0,6}[a-z]?$/i;
const label = (kind: string, value: string): string => `[hidden: ${kind}, ${value.length} characters]`;

function entropy(s: string): number {
  const n = new Map<string, number>();
  for (const c of s) n.set(c, (n.get(c) ?? 0) + 1);
  let h = 0;
  for (const k of n.values()) h -= (k / s.length) * Math.log2(k / s.length);
  return h;
}
const RANDOM = /(?<![A-Za-z0-9_+=-])[A-Za-z0-9_+=-]{24,}(?![A-Za-z0-9_+=-])/g;
const looksRandom = (s: string): boolean => /[a-z]/.test(s) && /[A-Z]/.test(s) && /\d/.test(s) && entropy(s) > 4;

/** Replaces what looks like a secret. Used on everything shown, so it hides too much rather than too little. */
export function maskSecrets(text: string): string {
  let t = text;
  for (const { kind, re } of VENDOR) t = t.replace(re, (m) => label(kind, m));
  for (const { kind, re } of TELLING) t = t.replace(re, (m: string, keep: string, value: string) => (REFERENCE.test(value) || value.startsWith("[hidden:") ? m : keep + label(kind, value)));
  return t.replace(RANDOM, (m) => (looksRandom(m) ? label("random-looking text", m) : m));
}

export interface SecretHit {
  readonly kind: string;
  /** 1-based line. The value itself is never returned. */
  readonly line: number;
}

/** Check 9: secrets written in the piece. Placeholders and references to a variable do not count. */
export function findSecrets(text: string): SecretHit[] {
  const out: SecretHit[] = [];
  const add = (kind: string, at: number): void => {
    let line = 1;
    for (let i = text.indexOf("\n"); i !== -1 && i < at; i = text.indexOf("\n", i + 1)) line++;
    if (!out.some((h) => h.line === line)) out.push({ kind, line });
  };
  for (const { kind, re } of VENDOR) for (const m of text.matchAll(re)) if (out.length < 50 && !PLACEHOLDER.test(m[0])) add(kind, m.index);
  for (const { kind, re } of TELLING)
    for (const m of text.matchAll(re)) {
      const v = m[2] as string;
      if (out.length >= 50) break;
      if (REFERENCE.test(v) || PLACEHOLDER.test(v) || v.startsWith("[")) continue;
      // `token: string`, `password = getPassword()` and the like are code, not secrets
      if (v.length < 8 || !/\d/.test(v) || !/[A-Za-z]/.test(v) || /[(){}<>$]|\w\.\w+\(/.test(v)) continue;
      add(kind, m.index);
    }
  return out;
}

// ---- terminal --------------------------------------------------------------------------------------------------------

/** Control characters, direction switches, invisible characters, tag characters, lone surrogates: all can fake or hide text on a screen. */
const UNPRINTABLE = /[\u0000-\u001F\u007F-\u009F\u00AD\u034F\u061C\u115F\u1160\u17B4\u17B5\u180B-\u180F\u200B-\u200F\u2028-\u202E\u2060-\u206F\u3164\uFE00-\uFE0F\uFEFF\uFFA0\uFFF0-\uFFFB]|[\u{E0000}-\u{E0FFF}]|\p{Surrogate}/gu;

export const visible = (s: string): string =>
  s.replace(UNPRINTABLE, (c) => (c === "\n" ? "\\n" : c === "\t" ? "\\t" : c === "\r" ? "\\r" : `\\u{${(c.codePointAt(0) as number).toString(16).toUpperCase()}}`));

const MASK_LIMIT = 40_000;

/** Secrets first, control characters second, length last. A text too long to be masked whole is cut before the masking, and its last stretch is dropped so that half a secret cannot stand at the cut. */
export function show(s: string, max = 20_000): string {
  const whole = s.length <= MASK_LIMIT;
  const t = visible(maskSecrets(whole ? s : s.slice(0, MASK_LIMIT)));
  const limit = whole ? max : Math.min(max, MASK_LIMIT / 2);
  if (whole && t.length <= limit) return t;
  return `${t.slice(0, limit).replace(/[\uD800-\uDBFF]$/, "")}… (cut: ${s.length} characters in all)`;
}

/** `show` on every string inside a value, keys included. Deeper than 12 levels is cut: our own shapes are flat. */
export function showDeep<T>(v: T, depth = 0): T {
  if (typeof v === "string") return show(v) as T;
  if (v === null || typeof v !== "object") return v;
  if (depth > 12) return "(cut)" as T;
  if (Array.isArray(v)) return v.map((x) => showDeep(x, depth + 1)) as T;
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [show(k, 500), showDeep(x, depth + 1)])) as T;
}
