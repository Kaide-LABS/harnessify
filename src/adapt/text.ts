// What stands between hostile text and the person's screen (or our record): control characters become visible codes, secrets become a label, length is capped.
// Everything the command prints, stores or writes as JSON goes through `show` (see `showDeep`), so there is one place to check.

/** A small rule set of our own until the filter of Part B exists. It finds shapes, not meaning.
 * Two rules for every pattern here. (1) No two parts that stand beside each other may match the same sign, or the time doubles with every sign (a name in a project
 * once made the command run for ever). (2) A label may cover a VALUE and never the working part of a command: `|`, `;`, `&`, `$(`, a line end and the like end every value. */
const VENDOR: readonly { readonly kind: string; readonly re: RegExp }[] = [
  { kind: "vendor key", re: /(?:(?<![A-Za-z])sk-[A-Za-z0-9_-]{20,}|(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{16,}|gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}|glpat-[A-Za-z0-9_-]{18,}|xox[a-z]-[A-Za-z0-9-]{10,}|(?:AKIA|ASIA)[A-Z0-9]{16}|AIza[A-Za-z0-9_-]{30,}|ya29\.[A-Za-z0-9_-]{20,}|npm_[A-Za-z0-9]{30,}|pypi-[A-Za-z0-9_-]{40,}|hf_[A-Za-z0-9]{30,}|SG\.[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,})/g },
  { kind: "signed token", re: /eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}(?:\.[A-Za-z0-9_-]+)?/g },
  { kind: "bot token", re: /(?<=\bbot)\d{6,12}:[A-Za-z0-9_-]{20,}/g },
  { kind: "webhook address", re: /(?<=hooks\.slack\.com\/services\/|discord(?:app)?\.com\/api\/webhooks\/)[A-Za-z0-9/_-]{20,}/g },
];
/** Marker of a private key; what follows it is masked piece by piece, see `maskKeyBlocks`. */
const KEY_BLOCK = /-----BEGIN [A-Z ]{0,30}PRIVATE KEY(?: BLOCK)?-----/g;
const WORDS = "pass(?:word|wd|phrase)|pwd|secret|token|api[_-]?key|access[_-]?key|private[_-]?key|credentials?|auth";
/** Signs that end a value: blanks, quotes, and everything a shell acts on. */
const END = "\\s\"'`|;&<>(){}$";
/** Value after a telling word. Group 1 = what stays, group 2 = the value. */
const TELLING: readonly { readonly kind: string; readonly re: RegExp }[] = [
  { kind: "login in an address", re: new RegExp(`(:\\/\\/[^\\s/:@"']{0,100}:)([^/@${END}]{1,300})(?=@)`, "g") },
  { kind: "bearer token", re: /(\b(?:bearer|basic)[ \t]{1,8})([A-Za-z0-9._~+/=-]{12,})/gi },
  { kind: "access header", re: /(\bauthorization["']?[:=][ \t]{0,8}["']?(?:token|key|apikey)[ \t]{1,8})([A-Za-z0-9._~+/=-]{8,})/gi },
  { kind: "login option", re: new RegExp(`(\\s(?:-u|--user)[= ]{1,8}["']?[^:${END}]{1,100}:)([^${END}]{3,})`, "g") },
  { kind: "password option", re: new RegExp(`(\\bsshpass[ \\t]{1,8}-p[ \\t]{0,8}["']?|\\bmysql(?:dump|admin)?\\b[^\\n|;&]{0,80}[ \\t]-p)([^${END}-][^${END}]{3,})`, "g") },
  { kind: "password option", re: new RegExp(`((?:\\bredis-cli\\b[^\\n|;&]{0,80}[ \\t]-a|\\bdocker[ \\t]{1,8}login\\b[^\\n|;&]{0,80}[ \\t]-p)[ \\t]{1,8}["']?)([^${END}-][^${END}]{3,})`, "g") },
  { kind: "password of a sign-in file", re: new RegExp(`(\\blogin[ \\t]{1,8}[^\\s]{1,100}[ \\t]{1,8}password[ \\t]{1,8})([^${END}]{4,})`, "g") },
  { kind: "cookie", re: new RegExp(`((?:\\bcookie:[ \\t]{0,8}|[ \\t](?:-b|--cookie)[= \\t]{1,8}["']?)[A-Za-z0-9_.-]{1,60}=)([^${END}]{6,})`, "gi") },
  { kind: "key in an address", re: new RegExp(`([?&](?:key|sig|signature|code|sas)=)([^&${END}]{8,})`, "gi") },
  { kind: "secret option", re: new RegExp(`(--?[a-z-]{0,20}(?:${WORDS})[= \\t]{1,64}")([^"\n|;&<>()$\`\\\\]{4,200})(?=")`, "gi") },
  { kind: "secret option", re: new RegExp(`(--?[a-z-]{0,20}(?:${WORDS})[= \\t]{1,64}')([^'\n|;&<>()$\`\\\\]{4,200})(?=')`, "gi") },
  { kind: "secret option", re: new RegExp(`(--?[a-z-]{0,20}(?:${WORDS})[= \\t]{1,64}["']?)([^${END}-][^${END}]{3,})`, "gi") },
  // `X_TOKEN= program` is an empty value and then a program, so a blank after `=` is allowed only when one stands before it too, or after a colon
  { kind: "secret next to a telling word", re: new RegExp(`((?:${WORDS})[A-Za-z0-9_-]{0,40}\\\\?["']?(?:[ \\t]{0,4}:[ \\t]{0,4}|[ \\t]{1,4}=[ \\t]{0,4}|=)\\\\?["']?)([^,\\\\${END}]{6,})`, "gi") },
];

const REFERENCE = /^(?:\$|%[A-Z_]+%|<|\{\{|\*+$|x+$|\.\.\.|process\.|os\.)/i;
/** A place on the disk or a program is not a secret, and hiding it would hide what runs. */
const PLACE = /^(?:~|\.{1,2})?[\\/]|^[A-Za-z]:[\\/]|^https?:/;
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

/** The lines of a private key become labels; everything between them that is not a line of a key stays readable, so a marker cannot hide a command. */
function maskKeyBlocks(text: string): string {
  if (!text.includes("PRIVATE KEY")) return text;
  let out = "";
  let from = 0;
  for (const m of text.matchAll(KEY_BLOCK)) {
    if (m.index < from) continue;
    const start = m.index + m[0].length;
    const endAt = text.indexOf("-----END", start);
    const nextAt = text.indexOf("-----BEGIN", start);
    const stop = Math.min(endAt === -1 ? text.length : endAt, nextAt === -1 ? text.length : nextAt);
    out += text.slice(from, start) + text.slice(start, stop).replace(/[A-Za-z0-9+/=]{4,}/g, (t: string, at: number, all: string) => {
      // `\n` written as two signs: the n belongs to the line end
      const lead = t.startsWith("n") && all[at - 1] === "\\" ? "n" : "";
      const key = t.slice(lead.length);
      return /[a-z]/.test(key) && /[A-Z]/.test(key) && /[0-9+/=]/.test(key) && !/^\/|\/\//.test(key) ? lead + label("private key", key) : t;
    });
    from = stop;
  }
  return out + text.slice(from);
}

/** Replaces what looks like a secret. Used on everything shown, so it hides too much rather than too little, but never the working part of a command. */
export function maskSecrets(text: string): string {
  let t = maskKeyBlocks(text);
  for (const { kind, re } of VENDOR) t = t.replace(re, (m) => label(kind, m));
  for (const { kind, re } of TELLING) t = t.replace(re, (m: string, keep: string, value: string) => (REFERENCE.test(value) || PLACE.test(value) || value.startsWith("[hidden:") ? m : keep + label(kind, value)));
  return t.replace(RANDOM, (m) => (looksRandom(m) ? label("random-looking text", m) : m));
}

export interface SecretHit {
  readonly kind: string;
  /** 1-based line. The value itself is never returned. */
  readonly line: number;
  /** It is short or reads like an example in a manual. */
  readonly weak: boolean;
}

/** Check 9: secrets written in the piece. Placeholders and references to a variable do not count. */
export function findSecrets(text: string): SecretHit[] {
  const out: SecretHit[] = [];
  const add = (kind: string, at: number, weak = false): void => {
    let line = 1;
    for (let i = text.indexOf("\n"); i !== -1 && i < at; i = text.indexOf("\n", i + 1)) line++;
    if (!out.some((h) => h.line === line)) out.push({ kind, line, weak });
  };
  for (const m of text.matchAll(KEY_BLOCK)) if (out.length < 50 && /^\s*(?:\\n)?[A-Za-z0-9+/=]{6,}/.test(text.slice(m.index + m[0].length, m.index + m[0].length + 200))) add("private key", m.index);
  for (const { kind, re } of VENDOR) for (const m of text.matchAll(re)) if (out.length < 50 && !PLACEHOLDER.test(m[0])) add(kind, m.index);
  for (const { kind, re } of TELLING)
    for (const m of text.matchAll(re)) {
      const v = m[2] as string;
      if (out.length >= 50) break;
      if (REFERENCE.test(v) || PLACEHOLDER.test(v) || v.startsWith("[")) continue;
      // `token: string`, `password = getPassword()` and the like are code, not secrets
      if (v.length < 8 || !/\d/.test(v) || !/[A-Za-z]/.test(v) || /[(){}<>$]|\w\.\w+\(|\[\w*\]/.test(v) || /[([]/.test(text[m.index + m[0].length] ?? "")) continue;
      add(kind, m.index, v.length < 16 || entropy(v) < 3.3 || /1234|abcd|test|demo|secret|passw|local/i.test(v));
    }
  return out;
}

// ---- terminal --------------------------------------------------------------------------------------------------------

/** Control characters, direction switches, invisible characters, tag characters, lone surrogates: all can fake or hide text on a screen. */
const UNPRINTABLE = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Default_Ignorable_Code_Point}\p{Surrogate}\uFFF0-\uFFFB]/gu;

export const visible = (s: string): string =>
  s.replace(UNPRINTABLE, (c) => (c === "\n" ? "\\n" : c === "\t" ? "\\t" : c === "\r" ? "\\r" : `\\u{${(c.codePointAt(0) as number).toString(16).toUpperCase()}}`));

const MASK_LIMIT = 40_000;
/** A name (of a file, a connector, a field) is masked and shown up to here. */
export const NAME_LIMIT = 500;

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
