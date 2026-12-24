// Tells code from comments and strings, per language. Two users: the caller lookup (a name in a comment or a string is not a call) and the chunker (a line
// inside a multi-line string says nothing about where a function ends). It is a small scanner, not a parser: it knows how comments and strings start and end,
// and where code is embedded in a string ("${f(x)}"). A quote or comment that is never closed is taken as an ordinary character, so one odd character can
// not hide the rest of a file.

export interface Lexed {
  /** The text with comments and the contents of strings replaced by spaces. Same length, same line breaks. */
  readonly code: string;
  /** The (0-based) lines that begin inside a string or a comment. */
  readonly inside: ReadonlySet<number>;
}

interface Interp { readonly open: string; readonly close: "}" | ")" }
interface StringRule {
  /** Sticky pattern for the opening, prefix included. */
  readonly open: RegExp;
  /** The closing text, given the match of `open`. */
  readonly close: (m: RegExpExecArray) => string;
  readonly multiline?: boolean;
  /** Does a backslash escape the next character? Default true. */
  readonly escapes?: boolean;
  /** Is a doubled quote a quote inside the string (C# verbatim)? */
  readonly doubled?: boolean;
  readonly interp?: (m: RegExpExecArray) => Interp | null;
}
interface Lang {
  readonly line: readonly string[];
  readonly block?: readonly [string, string];
  readonly nested?: boolean;
  readonly strings: readonly StringRule[];
  readonly regex?: boolean;
  readonly heredoc?: RegExp;
  /** Only the text between <?php and ?> is code. */
  readonly php?: boolean;
  /** =begin ... =end */
  readonly ruby?: boolean;
}

const quote = (q: string, more: Partial<StringRule> = {}): StringRule => ({ open: new RegExp(q === "'" ? "'" : `\\u{${q.codePointAt(0)?.toString(16)}}`, "uy"), close: () => q, ...more });
const dollar = (): Interp => ({ open: "${", close: "}" });
const TRIPLE: StringRule = { open: /"""/y, close: () => '"""', multiline: true };
const CHAR: StringRule = { open: /'(?=(?:\\[^\n]{1,10}?|[^\\'\n]{1,2})')/y, close: () => "'" };
const SLASHES = { line: ["//"], block: ["/*", "*/"] } as const;

const LANGS: Readonly<Record<string, Lang>> = {
  js: { ...SLASHES, regex: true, strings: [quote('"'), quote("'"), quote("`", { multiline: true, interp: dollar })] },
  py: {
    line: ["#"],
    strings: [
      { open: /([rRbBuUfFtT]{0,2})("""|''')/y, close: (m) => m[2] as string, multiline: true, interp: (m) => (/[ft]/i.test(m[1] as string) ? { open: "{", close: "}" } : null) },
      { open: /([rRbBuUfFtT]{0,2})(["'])/y, close: (m) => m[2] as string, interp: (m) => (/[ft]/i.test(m[1] as string) ? { open: "{", close: "}" } : null) },
    ],
  },
  go: { ...SLASHES, strings: [quote('"'), quote("`", { multiline: true, escapes: false }), CHAR] },
  rust: { ...SLASHES, nested: true, strings: [{ open: /b?r(#*)"/y, close: (m) => `"${m[1] as string}`, multiline: true, escapes: false }, quote('"', { multiline: true }), CHAR] },
  java: { ...SLASHES, strings: [TRIPLE, quote('"'), CHAR] },
  kotlin: { ...SLASHES, nested: true, strings: [{ ...TRIPLE, escapes: false, interp: dollar }, quote('"', { interp: dollar }), CHAR] },
  swift: { ...SLASHES, nested: true, strings: [{ ...TRIPLE, interp: () => ({ open: "\\(", close: ")" }) }, quote('"', { interp: () => ({ open: "\\(", close: ")" }) })] },
  cs: {
    ...SLASHES,
    strings: [
      { open: /\$*"""/y, close: () => '"""', multiline: true, escapes: false, interp: (m) => (m[0].startsWith("$") ? { open: "{", close: "}" } : null) },
      { open: /(?:\$@|@\$?)"/y, close: () => '"', multiline: true, escapes: false, doubled: true, interp: (m) => (m[0].includes("$") ? { open: "{", close: "}" } : null) },
      { open: /\$?"/y, close: () => '"', interp: (m) => (m[0].startsWith("$") ? { open: "{", close: "}" } : null) },
      CHAR,
    ],
  },
  c: { ...SLASHES, strings: [{ open: /R"([^()\\\s]{0,16})\(/y, close: (m) => `)${m[1] as string}"`, multiline: true, escapes: false }, quote('"'), CHAR] },
  php: { line: ["//", "#"], block: ["/*", "*/"], php: true, heredoc: /<<<[ \t]*(["']?)(\w+)\1/y, strings: [quote("'", { multiline: true }), quote('"', { multiline: true, interp: () => ({ open: "{$", close: "}" }) })] },
  ruby: { line: ["#"], ruby: true, regex: true, heredoc: /<<[~-](["'`]?)([A-Za-z_]\w*)\1/y, strings: [quote("'", { multiline: true }), quote('"', { multiline: true, interp: () => ({ open: "#{", close: "}" }) }), quote("`", { multiline: true })] },
};
const EXT: Readonly<Record<string, string>> = {
  ts: "js", tsx: "js", js: "js", jsx: "js", mjs: "js", cjs: "js", mts: "js", cts: "js",
  py: "py", go: "go", rs: "rust", java: "java", scala: "kotlin", kt: "kotlin", kts: "kotlin", swift: "swift", cs: "cs", php: "php", rb: "ruby",
  c: "c", h: "c", cpp: "c", hpp: "c", cc: "c",
};
export const languageOf = (path: string): string | null => EXT[path.slice(path.lastIndexOf(".") + 1).toLowerCase()] ?? null;

const REGEX = /\/(?![*/])(?:[^\\/[\n]|\\.|\[(?:[^\]\\\n]|\\.)*\])+\/[a-z]*/y;
/** Words after which "/" starts a regular expression and a quote starts a string. */
const BEFORE_VALUE = new Set("return typeof case in of delete void throw new else do await yield and or not if unless when while from import default print puts echo instanceof".split(" "));
const MAX_NESTING = 40;

class Scanner {
  readonly segments: [number, number][] = [];
  private readonly t: string;
  private readonly lang: Lang;
  constructor(text: string, lang: Lang) {
    this.t = text;
    this.lang = lang;
  }

  /** Does the "/" at `at` start a regular expression rather than divide? Judged by what stands before it, comments skipped. */
  private regexAllowed(at: number): boolean {
    let i = at - 1;
    let s = this.segments.length - 1;
    for (;;) {
      while (i >= 0 && /\s/.test(this.t[i] as string)) i--;
      const seg = this.segments[s];
      if (seg !== undefined && seg[1] === i + 1 && /^(?:\/[/*]|#)/.test(this.t.slice(seg[0], seg[0] + 2))) {
        i = seg[0] - 1;
        s--;
      } else break;
    }
    if (i < 0) return true;
    const c = this.t[i] as string;
    if (/[\w$]/.test(c)) return BEFORE_VALUE.has((/[\w$]+$/.exec(this.t.slice(Math.max(0, i - 12), i + 1)) as RegExpExecArray)[0]);
    return "(,=:[!&|?{;~^+-*%>".includes(c);
  }

  /** Scans code from `from`. With `close` it stops at the matching closing bracket and returns its position; -1 if there is none. */
  code(from: number, close: string | null, depth: number): number {
    const { t, lang } = this;
    const open = close === ")" ? "(" : "{";
    const next = /["'`/#{}()<R$@=]|\b[bruftBRUFT]{1,2}(?=["'#])/g;
    let level = 0;
    let i = from;
    for (;;) {
      next.lastIndex = i;
      const m = next.exec(t);
      if (m === null) return close === null ? t.length : -1;
      const at = m.index;
      const c = t[at] as string;
      if (close !== null && c === open) level++;
      else if (close !== null && c === close && level-- === 0) return at;
      const end = this.token(at, c, close !== null, depth);
      i = end > at ? end : at + 1;
    }
  }

  /** The end of the comment, string or regular expression that starts at `at`, or -1. Adds what is not code to `segments`. */
  private token(at: number, c: string, embedded: boolean, depth: number): number {
    const { t, lang } = this;
    if (c === "{" || c === "}" || c === "(" || c === ")") return -1;
    for (const l of lang.line) {
      if (!t.startsWith(l, at) || (l === "#" && (embedded || (lang.php === true && t[at + 1] === "[")))) continue;
      if (l === "//" && t[at - 1] === ":" && lang.regex === true) continue; // "https://..." in the text of a JSX element
      let end = t.indexOf("\n", at);
      if (end < 0) end = t.length;
      this.segments.push([at, end]);
      return end;
    }
    if (lang.block !== undefined && t.startsWith(lang.block[0], at)) return this.blockComment(at, lang.block);
    if (lang.ruby === true && c === "=" && (at === 0 || t[at - 1] === "\n") && t.startsWith("=begin", at)) {
      const m = /^=end\b.*$/m.exec(t.slice(at));
      if (m === null) return -1;
      this.segments.push([at, at + m.index + m[0].length]);
      return at + m.index + m[0].length;
    }
    if (c === "<") return this.heredoc(at);
    if (c === "/") {
      REGEX.lastIndex = at;
      const m = lang.regex === true && this.regexAllowed(at) ? REGEX.exec(t) : null;
      if (m === null) return -1;
      this.segments.push([at, at + m[0].length]);
      return at + m[0].length;
    }
    // "don't" in running text is an apostrophe, not the start of a string
    if (c === "'" && /[\p{L}\p{N}_]/u.test(t[at - 1] ?? "") && !BEFORE_VALUE.has((/[\w$]+$/.exec(t.slice(Math.max(0, at - 12), at)) ?? [""])[0])) return -1;
    if (depth > MAX_NESTING) return -1;
    for (const s of lang.strings) {
      s.open.lastIndex = at;
      const m = s.open.exec(t);
      if (m === null) continue;
      const end = this.string(at, m, s, depth);
      if (end > 0) return end;
    }
    return -1;
  }

  private blockComment(at: number, [open, close]: readonly [string, string]): number {
    let level = 1;
    let i = at + open.length;
    while (level > 0) {
      const e = this.t.indexOf(close, i);
      if (e < 0) return -1;
      const o = this.lang.nested === true ? this.t.indexOf(open, i) : -1;
      if (o >= 0 && o < e) (level++, (i = o + open.length));
      else (level--, (i = e + close.length));
    }
    this.segments.push([at, i]);
    return i;
  }

  private heredoc(at: number): number {
    const h = this.lang.heredoc;
    if (h === undefined) return -1;
    h.lastIndex = at;
    const m = h.exec(this.t);
    const line = this.t.indexOf("\n", at);
    if (m === null || line < 0) return -1;
    const end = new RegExp(`^[ \\t]*${m[2] as string}\\b`, "m").exec(this.t.slice(line + 1));
    if (end === null) return -1;
    this.segments.push([at, line + 1 + end.index + end[0].length]); // the rest of the opening line goes with it: "foo(<<~SQL, x)" is rare enough
    return line + 1 + end.index + end[0].length;
  }

  private string(at: number, m: RegExpExecArray, rule: StringRule, depth: number): number {
    const { t } = this;
    const saved = this.segments.length;
    const close = rule.close(m);
    const interp = rule.interp?.(m) ?? null;
    let from = at;
    let i = at + m[0].length;
    while (i < t.length) {
      if (interp !== null && t.startsWith(interp.open, i)) {
        if (interp.open === "{" && t[i + 1] === "{") {
          i += 2;
          continue;
        }
        const start = i + interp.open.length - (interp.open === "{$" ? 1 : 0);
        const mark = this.segments.length;
        this.segments.push([from, start]);
        const end = this.code(start, interp.close, depth + 1);
        if (end >= 0 && (rule.multiline === true || !t.slice(start, end).includes("\n"))) {
          from = end;
          i = end + 1;
          continue;
        }
        this.segments.length = mark; // not embedded code after all
        i = start;
        continue;
      }
      if (rule.escapes !== false && t[i] === "\\") {
        i += t[i + 1] === "\r" ? 3 : 2;
        continue;
      }
      if (rule.doubled === true && t.startsWith('""', i)) {
        i += 2;
        continue;
      }
      if (t.startsWith(close, i)) {
        this.segments.push([from, i + close.length]);
        return i + close.length;
      }
      if (t[i] === "\n" && rule.multiline !== true) break;
      i++;
    }
    this.segments.length = saved;
    return -1;
  }
}

const blank = (s: string): string => s.replace(/[^\r\n]/g, " ");

/** Comments and strings blanked out, by the rules of the file's language. Text in a language that is not known is returned as it is. */
export function lex(path: string, text: string): Lexed {
  const name = languageOf(path);
  const inside = new Set<number>();
  if (name === null) return { code: text, inside };
  const lang = LANGS[name] as Lang;
  let segments: [number, number][] = [];
  if (lang.php === true && text.includes("<?")) {
    // text outside <?php ... ?> is a page, not code
    let i = 0;
    while (i < text.length) {
      const open = /<\?(?:php\b|=)?/g;
      open.lastIndex = i;
      const m = open.exec(text);
      const start = m === null ? text.length : m.index + m[0].length;
      segments.push([i, start]);
      if (m === null) break;
      const close = text.indexOf("?>", start);
      const end = close < 0 ? text.length : close;
      const s = new Scanner(text.slice(start, end), lang);
      s.code(0, null, 0);
      segments.push(...s.segments.map(([a, b]): [number, number] => [a + start, b + start]));
      i = end;
    }
  } else {
    const s = new Scanner(text, lang);
    s.code(0, null, 0);
    segments = s.segments;
  }
  if (segments.length === 0) return { code: text, inside };
  const out: string[] = [];
  let at = 0;
  let line = 0;
  let counted = 0;
  for (const [a, b] of segments) {
    out.push(text.slice(at, a));
    const piece = text.slice(a, b);
    out.push(blank(piece));
    at = b;
    for (let n = text.indexOf("\n", counted); n >= 0 && n < b; n = text.indexOf("\n", n + 1)) {
      line++;
      if (n >= a) inside.add(line);
      counted = n + 1;
    }
  }
  out.push(text.slice(at));
  return { code: out.join(""), inside };
}
