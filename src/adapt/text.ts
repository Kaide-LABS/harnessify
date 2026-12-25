// What stands between hostile text and the person's screen (or our record): control characters become visible codes, secrets become a label, length is capped.
// Everything the command prints, stores or writes as JSON goes through `show` (see `showDeep`), so there is one place to check.

import { mustShow, words, type Range, type Word } from "./shell.ts";

/** A small rule set of our own until the filter of Part B exists. It finds shapes, not meaning.
 * Two rules for every pattern here. (1) No two parts that stand beside each other may match the same sign, or the time doubles with every sign (a name in a project
 * once made the command run for ever). (2) A label may cover a VALUE and never the working part of a command: `|`, `;`, `&`, `$(`, a line end and the like end every value. */
const VENDOR: readonly { readonly kind: string; readonly re: RegExp }[] = [
  { kind: "vendor key", re: /(?:(?<![A-Za-z])sk-[A-Za-z0-9_-]{20,}|(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{16,}|gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}|glpat-[A-Za-z0-9_-]{18,}|xox[a-z]-[A-Za-z0-9-]{10,}|(?:AKIA|ASIA)[A-Z0-9]{16}|AIza[A-Za-z0-9_-]{30,}|ya29\.[A-Za-z0-9_-]{20,}|npm_[A-Za-z0-9]{30,}|pypi-[A-Za-z0-9_-]{40,}|hf_[A-Za-z0-9]{30,}|SG\.[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,})/g },
  // the first part has an end, or each of many `eyJ` in a row would be read to the end of the text
  { kind: "signed token", re: /eyJ[A-Za-z0-9_-]{10,2000}\.[A-Za-z0-9_-]{10,}(?:\.[A-Za-z0-9_-]+)?/g },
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

/** An address without `https://`, as a program such as curl takes it: behind an option without a value it would look like a secret (`curl --anyauth host.example/x`). */
const HOST = /^(?:(?:[\w-]+\.)+[a-z]{2,24}|(?:\d{1,3}\.){3}\d{1,3}|localhost|[\w.-]+(?=:\d{2,5}(?:\/|$)))(?:[:/?].*)?$/i;
/** `--no-auth`, `curl --anyauth`: what comes next is not its value. */
const NO_OPTION = /(?:^|[\s"'`(])--?(?:no-[\w-]*|(?:proxy-)?anyauth)["']?[=\s]*["']?$/i;
/** Less sure, so only hidden and no finding: `--key x`, `--pat x`, `X-Key: x`, a key alone before the computer, and what follows `Bearer` in the value of a variable or a header. */
const MASK_ONLY: typeof TELLING = [
  // PowerShell, `$env:X_TOKEN='...'`, and cmd, `set "X_TOKEN=..."`: with a brace, short values, and values of several words
  ...["'", '"'].map((q) => ({ kind: "value of a variable", re: new RegExp(`(\\$\\{?(?:\\w{1,20}:)?\\w{0,40}(?:${WORDS})\\w{0,40}\\}?[ \\t]{0,4}\\+?=[ \\t]{0,4}\\\\{0,7}${q})([^${q}\n|;&<>()$\`\\\\]{4,200})(?=\\\\{0,7}${q})`, "gi") })),
  { kind: "value of a variable", re: new RegExp(`(\\$\\{?(?:\\w{1,20}:)?\\w{0,40}(?:${WORDS})\\w{0,40}\\}?[ \\t]{0,4}\\+?=[ \\t]{0,4}(?:\\\\{2,7}(?=["'])|\\\\?)["']?)([^,\\\\${END}]{4,})`, "gi") },
  // whatever the name is, when letters and digits change places as in a key
  { kind: "value of a variable", re: new RegExp(`(\\$\\{?env:\\w{1,60}\\}?[ \\t]{0,4}=[ \\t]{0,4}(?:\\\\{2,7}(?=["'])|\\\\?)["']?)(?=[\\w.-]{0,30}[a-z]\\d{1,20}[a-z]{1,20}\\d)([^,\\\\${END}]{12,})`, "gi") },
  { kind: "value of a variable", re: new RegExp(`(\\bset[ \\t]{1,4}(?:\\\\{2,7}(?=")|\\\\?)"?\\w{0,40}(?:${WORDS})\\w{0,40}=)([^"'\n|;&<>()$\`\\\\]{4,200})(?=\\\\{0,7}"|[|&\n]|$)`, "gi") },
  { kind: "secret option", re: new RegExp(`((?<![\\w-])--?(?:[a-z0-9]{1,20}-){0,4}(?:key|pat|\\w{0,20}bearer)[= \\t]{1,8}["']?)([^${END}-][^${END}]{5,})`, "gi") },
  { kind: "access header", re: new RegExp(`(\\bx-[\\w-]{0,40}(?:key|token|auth)["']?:[ \\t]{0,4}["']?)([^${END}]{6,})`, "gi") },
  { kind: "key in an address", re: /(:\/\/)([\w.~%+-]{16,})(?=@)/g },
  { kind: "bearer token", re: new RegExp(`([:=][ \\t]{0,4}["']?(?:bearer|basic|token)[ \\t]{1,8})([^${END}]{4,})`, "gi") },
  // the line of a settings file that a finding quotes: a quote within a quote stands there as `\\\"`
  { kind: "value of a variable", re: new RegExp(`((?:${WORDS})\\w{0,40}=\\\\{2,7}")([^"\n|;&<>()$\`\\\\]{4,200})`, "gi") },
];
/** `make auth:build`, `uvicorn auth:app`: a task or a part of a program, and no value. */
const TASK = /^[a-z_][a-z_:./-]*$/;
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
/** `Ab3...z1.js` is the name of a script. */
const SCRIPT_END = /^\.(?:[cm]?[jt]s|sh|py|ps1|rb|pl|exe|bat|cmd|jar)\b/i;
const looksRandom = (s: string): boolean => /[a-z]/.test(s) && /[A-Z]/.test(s) && /\d/.test(s) && entropy(s) > 4;

/** Ranges in order, and those that touch made one: a text of many places is then asked by halving, and not from one end to the other for each find. */
function inOrder(all: readonly Range[]): readonly Range[] {
  const out: [number, number][] = [];
  for (const [a, b] of [...all].sort((x, y) => x[0] - y[0])) {
    const last = out.at(-1);
    if (last !== undefined && a <= last[1]) last[1] = Math.max(last[1], b);
    else if (a < b) out.push([a, b]);
  }
  return out;
}
/** Does one of the ranges (in order, see `inOrder`) hold a sign between the two places? */
function meets(all: readonly Range[], from: number, to: number): boolean {
  let [low, high] = [0, all.length];
  while (low < high) {
    const middle = (low + high) >> 1;
    if ((all[middle] as Range)[1] <= from) low = middle + 1;
    else high = middle;
  }
  return low < all.length && (all[low] as Range)[0] < to;
}

interface Hidden {
  from: number;
  to: number;
  readonly kind: string;
}

/** The lines of a private key; everything between them that is not a line of a key stays readable, so a marker cannot hide a command. */
function keyLines(text: string): Hidden[] {
  if (!text.includes("PRIVATE KEY")) return [];
  const out: Hidden[] = [];
  let from = 0;
  let endAt = 0; // looked for again only when it is passed, or many markers would each read the text to its end
  for (const m of text.matchAll(KEY_BLOCK)) {
    if (m.index < from) continue;
    const start = m.index + m[0].length;
    if (endAt !== -1 && endAt < start) endAt = text.indexOf("-----END", start);
    const nextAt = text.indexOf("-----BEGIN", start);
    from = Math.min(endAt === -1 ? text.length : endAt, nextAt === -1 ? text.length : nextAt);
    for (const k of text.slice(start, from).matchAll(/[A-Za-z0-9+/=]{4,}/g)) {
      const at = start + k.index;
      // `\n` written as two signs: the n belongs to the line end
      const lead = k[0].startsWith("n") && text[at - 1] === "\\" ? 1 : 0;
      const key = k[0].slice(lead);
      if (/[a-z]/.test(key) && /[A-Z]/.test(key) && /[0-9+/=]/.test(key) && !/^\/|\/\//.test(key)) out.push({ from: at + lead, to: at + k[0].length, kind: "private key" });
    }
  }
  return out;
}

/** The computer in an address: hiding it would hide where something goes. */
const COMPUTER = /(?:\b(?:https?|wss?|ftp):[\\/]*|:\/\/)(?:[^\s/\\?#"']*@)?([^\s/\\?#"'`|;&<>(){}@]+)/gi;
/** `text`: any text; it may hold a command. `command`: a text that is started; its programs, packages, images and scripts stay readable, but for the well-known forms of keys. `again`: it went through here as a
 * command already, and only those forms are looked for. */
export type Reading = "text" | "command" | "again";

/** Which parts of a text look like a secret. Everything is found in the text as it is written, and only then replaced: a label can neither make nor hide another find. */
function hiddenParts(text: string, reading: Reading): Hidden[] {
  const computers = inOrder([...text.matchAll(COMPUTER)].map((m) => [m.index + m[0].length - (m[1] as string).length, m.index + m[0].length] as const));
  const open: readonly Range[] = reading === "again" ? computers : inOrder([...computers, ...mustShow(text, reading === "command")]);
  let all: readonly Word[] | undefined;
  const found: Hidden[] = [];
  const add = (from: number, to: number, kind: string, not = open): void => void (meets(not, from, to) ? 0 : found.push({ from, to, kind }));
  // a package has a name in small letters, a key has not: `npx sk-learn-tools` is one, and stays readable
  for (const { kind, re } of VENDOR) for (const m of text.matchAll(re)) add(m.index, m.index + m[0].length, kind, /^[a-z][a-z-]*$/.test(m[0]) ? open : computers);
  if (reading !== "again") {
    for (const k of keyLines(text)) add(k.from, k.to, k.kind);
    for (const { kind, re } of [...TELLING, ...MASK_ONLY])
      for (const m of text.matchAll(re)) {
        const [, keep, value] = m as unknown as [string, string, string];
        const from = m.index + keep.length;
        if (REFERENCE.test(value) || PLACE.test(value) || value.startsWith("[hidden:") || NO_OPTION.test(text.slice(Math.max(0, m.index - 40), from))) continue;
        if (/[ \t]["']?$/.test(keep) && HOST.test(value)) continue;
        if (reading === "command" && keep.endsWith(":") && !/["' ]/.test(keep) && /[\s/]$/.test(text.slice(0, m.index)) && (TASK.test(value) || /^auth:$/i.test(keep))) continue;
        // `Bearer x` is one word of a command, in quotes. `-p basic x` are two: the value of an option, and a name
        if (reading === "command" && kind === "bearer token" && !/^[:=]/.test(keep) && !/authorization["']?[:=][ \t]*$/i.test(text.slice(Math.max(0, m.index - 60), m.index)) && !(all ??= words(text)).some((w) => w.from <= m.index && from < w.to)) continue;
        add(from, from + value.length, kind);
      }
  }
  const whole: Hidden[] = [];
  for (const h of found.sort((a, b) => a.from - b.from || b.to - a.to)) {
    const last = whole.at(-1);
    if (last !== undefined && h.from < last.to) last.to = Math.max(last.to, h.to);
    else whole.push(h);
  }
  if (reading === "again") return whole;
  // last, in what is left between them
  const random: Hidden[] = [];
  for (const [i, from] of [0, ...whole.map((h) => h.to)].entries())
    for (const m of text.slice(from, whole[i]?.from).matchAll(RANDOM)) if (looksRandom(m[0]) && !SCRIPT_END.test(text.slice(from + m.index + m[0].length, from + m.index + m[0].length + 6)) && !meets(open, from + m.index, from + m.index + m[0].length)) random.push({ from: from + m.index, to: from + m.index + m[0].length, kind: "random-looking text" });
  return [...whole, ...random].sort((a, b) => a.from - b.from);
}

/** Replaces what looks like a secret. Used on everything shown, so it hides too much rather than too little, but never the working part of a command. */
export function maskSecrets(text: string, reading: Reading = "text"): string {
  let out = "";
  let at = 0;
  for (const h of hiddenParts(text, reading)) {
    out += text.slice(at, h.from) + label(h.kind, text.slice(h.from, h.to));
    at = h.to;
  }
  return out + text.slice(at);
}

/** For a line that repeats words of a command without what stood around them: what is hidden in the command is hidden there too. */
export function hideAsIn(command: string): (line: string) => string {
  const values = new Map(hiddenParts(command, "command").map((h) => [command.slice(h.from, h.to), h.kind] as const).filter(([v]) => v.length >= 4));
  const longest = [...values].sort((a, b) => b[0].length - a[0].length);
  return (line) => {
    for (const [v, kind] of longest) if (line.includes(v)) line = line.replace(new RegExp(`(?<![\\w-])${v.replace(/[\\^$.*+?()[\]{}|/-]/g, "\\$&")}(?![\\w-])`, "g"), () => label(kind, v));
    return line;
  };
}

/** Some services put the key into the path of their address (`https://hooks.example/services/<key>`). For the value of a variable: the computer stays, and a part of the path that is no word goes. */
export const hideKeyInPath = (text: string): string =>
  text.replace(/(\b(?:https?|wss?):\/\/[^\s/?#"'`]+)(\/[^\s?#"'`|;&<>(){}$]+)/gi, (_, computer: string, path: string) =>
    computer + path.split("/").map((part) => (keyLike(part) ? label("key in an address", part) : part)).join("/"));
/** Letters and digits that change places often, or a number of the form of a UUID. `v2`, `server-2024` and `linux-x64` are words. */
const keyLike = (part: string): boolean => /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(part) || (part.length <= 500 && part.split(/[-_.~%]/).some((x) => x.length >= 10 && (x.match(/[a-z](?=\d)|\d(?=[a-z])/gi) ?? []).length >= 3)) || looksRandom(part);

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
/** The time for a command grows only with its length, see `mustShow`. */
const COMMAND_LIMIT = 400_000;
/** A name (of a file, a connector, a field) is masked and shown up to here. */
export const NAME_LIMIT = 500;

/** Secrets first, control characters second, length last. A text too long to be masked whole is cut before the masking, and its last stretch is dropped so that half a secret cannot stand at the cut. */
export function show(s: string, max = 20_000, reading: Reading = "text"): string {
  const most = reading === "command" ? COMMAND_LIMIT : MASK_LIMIT;
  const whole = s.length <= most;
  const t = visible(maskSecrets(whole ? s : s.slice(0, most), reading));
  const limit = whole ? max : Math.min(max, most / 2);
  if (whole && t.length <= limit) return t;
  const note = `… (cut: ${s.length} characters in all)`;
  const half = (x: string): string => x.replace(/^[\uDC00-\uDFFF]|[\uD800-\uDBFF]$/g, "");
  // of a command the end is shown too: what runs could stand behind a long harmless beginning
  return whole && reading === "command" ? `${half(t.slice(0, limit * 0.75))}${note} …${half(t.slice(-limit / 4))}` : half(t.slice(0, limit)) + note;
}

/** Fields that check.ts has passed through `show` as a command or as the place of a script. A second look as an ordinary text would hide in them what the first one left readable.
 * And places on this computer: two projects behind one label would count as one. */
const DONE: ReadonlySet<string> = new Set(["command", "also", "quote", "starts", "unchecked", "path", "root", "project", "program"]);

/** `show` on every string inside a value, keys included. Deeper than 12 levels is cut: our own shapes are flat. */
export function showDeep<T>(v: T, depth = 0, reading: Reading = "text"): T {
  if (typeof v === "string") return show(v, undefined, reading) as T;
  if (v === null || typeof v !== "object") return v;
  if (depth > 12) return "(cut)" as T;
  if (Array.isArray(v)) return v.map((x) => showDeep(x, depth + 1, reading)) as T;
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [show(k, 500), showDeep(x, depth + 1, DONE.has(k) ? "again" : "text")])) as T;
}
