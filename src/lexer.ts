// Tells code from comments and strings, per language. Two users: the caller lookup (a name in a comment or a string is not a call) and the chunker (a line
// inside a multi-line string says nothing about where a function ends). It is a small scanner, not a parser: it knows how comments and strings start and end,
// and where code is embedded in a string ("${f(x)}"). A quote or comment that is never closed is taken as an ordinary character.
//
// It can be wrong: one quote that it misreads can turn the text after it inside out. So nothing here is the last word: callers.ts lists every "name(" that this
// scanner calls text, and says what it was taken for.
//
// Time: a file can hold anything, so no input may make this slow. Three things keep it in step with the size of the file: an opening that has no end is
// remembered (`find`, `failed`, `neverClosed`), so it is looked for once; nesting stops at MAX_NESTING; and all work is counted against a limit that is a
// multiple of the size of the file. At the limit the file is treated as plain text, and `limited` says so.
//
// That limit does not see the work inside a pattern. So no pattern here may start again inside a run that it has already read: a pattern with "+" or "*" either
// begins only where the run begins (a look at the character before), or takes at most MARKS characters. runs.test.ts tries every run of one and two characters.

export type TextKind = "comment" | "string" | "regex" | "page";
/** From, to (exclusive), and what stands there. */
export type Segment = readonly [number, number, TextKind];

export interface Lexed {
  /** The text with comments and the contents of strings replaced by spaces. Same length, same line breaks. */
  readonly code: string;
  /** The (0-based) lines that begin inside a string or a comment. */
  readonly inside: ReadonlySet<number>;
  /** What was blanked out, in order, not overlapping. */
  readonly segments: readonly Segment[];
  /** The file was too tangled to read within the limit on work, so it is taken as plain text: `code` is the text itself. */
  readonly limited: boolean;
}

/** Code inside a string. */
interface Hole {
  readonly open: string;
  readonly close: "}" | ")";
  /** Where the code starts, counted from the start of `open`. Default: after it. */
  readonly skip?: number;
  /** "{{" is a brace, not a hole. */
  readonly doubled?: boolean;
  /** How many closing brackets end it. Default 1. */
  readonly times?: number;
}
interface Body {
  readonly close: string;
  readonly multiline?: boolean;
  /** Does a backslash escape the next character? Default true. */
  readonly escapes?: boolean;
  /** Is a doubled quote a quote inside the string (C# verbatim)? */
  readonly doubled?: boolean;
  readonly holes?: readonly Hole[];
  /** An opening bracket that must be closed before `close` counts: %w[a [b] c]. */
  readonly nest?: string;
  readonly kind?: TextKind;
  /** `close` counts only where nothing but spaces stands before it on its line: an Elixir heredoc. */
  readonly atLineStart?: boolean;
  /** Letters behind the end belong to the literal: ~w(a b)a. */
  readonly flags?: boolean;
}
interface StringRule {
  /** Sticky pattern for the opening, prefix included. */
  readonly open: RegExp;
  readonly body: (m: RegExpExecArray) => Body;
}
interface Lang {
  /** Where the scanner has to look: the first characters of everything that is not plain code. */
  readonly stops: RegExp;
  readonly line: readonly string[];
  /** A backslash at the end of a line comment carries it on to the next line. */
  readonly continued?: boolean;
  readonly block?: readonly [string, string];
  readonly nested?: boolean;
  readonly strings: readonly StringRule[];
  readonly regex?: boolean;
  /** Groups: 1 how the end may stand, 2 quote, 3 tag. */
  readonly heredoc?: RegExp;
  readonly heredocHoles?: readonly Hole[];
  /** Only the text between <?php and ?> is code. */
  readonly php?: boolean;
  /** =begin ... =end, %w[...], ?', $' and __END__ */
  readonly ruby?: boolean;
  /** ?a is a character. */
  readonly elixir?: boolean;
}

/** Most "#", "$" or quotes that open one raw string. Real code has one to three; a longer run is no opening. */
const MARKS = 64;
const marks = (pattern: string, flags: string): RegExp => new RegExp(pattern.replaceAll("MARKS", String(MARKS)), flags);

const rule = (open: RegExp, body: Body): StringRule => ({ open, body: () => body });
const quote = (q: string, more: Partial<Body> = {}): StringRule => rule(new RegExp(q === "'" ? "'" : `\\u{${q.codePointAt(0)?.toString(16)}}`, "uy"), { close: q, ...more });
const DOLLAR: readonly Hole[] = [{ open: "${", close: "}" }];
const BRACE: readonly Hole[] = [{ open: "{", close: "}", doubled: true }];
const RUBY: readonly Hole[] = [{ open: "#{", close: "}" }];
/** An Elixir string, charlist, heredoc or sigil. `sigil`: its letters; a capital one takes no code. A sigil ends at its first closing sign: brackets do not nest. */
const elixir = (sigil: string, open: string): Body => {
  const long = open.length === 3;
  const holes = sigil === "" || /^[a-z]$/.test(sigil) ? { holes: RUBY } : {};
  return { close: long ? open : (CLOSER[open] ?? open), multiline: true, ...holes, ...(long ? { atLineStart: true } : {}), ...(sigil === "" ? {} : { flags: true }), ...(/^r$/i.test(sigil) ? { kind: "regex" as const } : {}) };
};
const PHP: readonly Hole[] = [{ open: "{$", close: "}", skip: 1 }, { open: "${", close: "}" }];
/** One character, or an escape. */
const CHAR = rule(/'(?=(?:\\[^\n]{1,10}?|[^\\'\n])')/uy, { close: "'" });
const CLOSER: Readonly<Record<string, string>> = { "[": "]", "(": ")", "{": "}", "<": ">" };
const SLASHES = { line: ["//"], block: ["/*", "*/"] } as const;
const swift = (m: RegExpExecArray): Body => ({ close: `${m[2] as string}${m[1] as string}`, multiline: m[2] === '"""', escapes: m[1] === "", holes: [{ open: `\\${m[1] as string}(`, close: ")" }] });

const LANGS: Readonly<Record<string, Lang>> = {
  js: { ...SLASHES, stops: /["'`/{}()]/g, regex: true, strings: [quote('"'), quote("'"), quote("`", { multiline: true, holes: DOLLAR })] },
  py: {
    stops: /["'#{}()]|\b[rRbBuUfFtT]{1,2}(?=["'])/g,
    line: ["#"],
    strings: [
      { open: /([rRbBuUfFtT]{0,2})("""|'''|"|')/y, body: (m) => ({ close: m[2] as string, multiline: (m[2] as string).length === 3, ...(/[ft]/i.test(m[1] as string) ? { holes: BRACE } : {}) }) },
    ],
  },
  go: { ...SLASHES, stops: /["'`/{}()]/g, strings: [quote('"'), quote("`", { multiline: true, escapes: false }), CHAR] },
  rust: {
    ...SLASHES, nested: true, stops: /["'/{}()]|\b(?:[bc]?r(?=["#])|b(?='))/g,
    strings: [{ open: marks('[bc]?r(#{0,MARKS})"', "y"), body: (m) => ({ close: `"${m[1] as string}`, multiline: true, escapes: false }) }, quote('"', { multiline: true }), rule(/b?'(?=(?:\\[^\n]{1,10}?|[^\\'\n])')/uy, { close: "'" })],
  },
  java: { ...SLASHES, stops: /["'/{}()]/g, strings: [rule(/"""/y, { close: '"""', multiline: true }), quote('"'), CHAR] },
  kotlin: { ...SLASHES, nested: true, stops: /["'/{}()]/g, strings: [rule(/"""/y, { close: '"""', multiline: true, escapes: false, holes: DOLLAR }), quote('"', { holes: DOLLAR }), CHAR] },
  swift: { ...SLASHES, nested: true, stops: marks('["/{}()]|(?<!#)#{1,MARKS}(?=")', "g"), strings: [{ open: marks('(#{0,MARKS})("""|")', "y"), body: swift }] },
  cs: {
    ...SLASHES, stops: marks('["\'/{}()]|(?<![$@])[$@]{1,MARKS}(?=")', "g"),
    strings: [
      { open: marks('(\\${0,MARKS})(?<!")("{3,MARKS})(?!")', "y"), body: (m) => ({ close: m[2] as string, multiline: true, escapes: false, ...(m[1] === "" ? {} : { holes: [{ open: "{".repeat((m[1] as string).length), close: "}", times: (m[1] as string).length }] }) }) },
      { open: /(?:\$@|@\$?)"/y, body: (m) => ({ close: '"', multiline: true, escapes: false, doubled: true, ...(m[0].includes("$") ? { holes: BRACE } : {}) }) },
      { open: /\$?"/y, body: (m) => ({ close: '"', ...(m[0].startsWith("$") ? { holes: BRACE } : {}) }) },
      CHAR,
    ],
  },
  c: {
    ...SLASHES, continued: true, stops: /["'/{}()]|\b(?:(?:u8|[LuU])?R(?=")|(?:u8|[LuU])(?='))/g,
    strings: [{ open: /(?:u8|[LuU])?R"([^()\\\s]{0,16})\(/y, body: (m) => ({ close: `)${m[1] as string}"`, multiline: true, escapes: false }) }, quote('"'), rule(/(?:u8|[LuU])?'(?=(?:\\[^\n]|[^\\'\n]){1,12}')/y, { close: "'" })],
  },
  php: {
    line: ["//", "#"], block: ["/*", "*/"], php: true, stops: /["'`/#{}()?]|<<</g, heredoc: /<<<()[ \t]*(["']?)([A-Za-z_]\w*)\2/y, heredocHoles: PHP,
    strings: [quote("'", { multiline: true }), quote('"', { multiline: true, holes: PHP }), quote("`", { multiline: true, holes: PHP })],
  },
  ruby: {
    line: ["#"], ruby: true, regex: true, stops: /["'`/#{}()%?$]|<<|^=begin\b/gm, heredoc: /<<([~-]?)(["'`]?)([A-Za-z_]\w*)\2/y, heredocHoles: RUBY,
    strings: [quote("'", { multiline: true }), quote('"', { multiline: true, holes: RUBY }), quote("`", { multiline: true, holes: RUBY })],
  },
  elixir: {
    line: ["#"], elixir: true, stops: /["'#{}()~?]/g,
    strings: [
      { open: /~([a-z]|[A-Z][A-Z0-9]{0,15})("""|'''|["'([{<|/])/y, body: (m) => elixir(m[1] as string, m[2] as string) },
      { open: /("""|'''|"|')/y, body: (m) => elixir("", m[1] as string) },
    ],
  },
};
const EXT: Readonly<Record<string, string>> = {
  ts: "js", tsx: "js", js: "js", jsx: "js", mjs: "js", cjs: "js", mts: "js", cts: "js",
  py: "py", go: "go", rs: "rust", java: "java", scala: "kotlin", kt: "kotlin", kts: "kotlin", swift: "swift", cs: "cs", php: "php", rb: "ruby",
  c: "c", h: "c", cpp: "c", hpp: "c", cc: "c",
  ex: "elixir", exs: "elixir",
};
export const languageOf = (path: string): string | null => EXT[path.slice(path.lastIndexOf(".") + 1).toLowerCase()] ?? null;

/** Words after which "/" starts a regular expression and a quote starts a string. */
const BEFORE_VALUE = new Set("return typeof case in of delete void throw new else do await yield and or not if unless when while from import default print puts echo instanceof then elsif until".split(" "));
const MAX_NESTING = 40;
/** The limit on work: so many steps for each character, and enough for a short file. Real code takes 1 to 3 steps for each character. */
const STEPS_PER_CHAR = 16;
const STEPS_FREE = 50_000;
const PHP_OPEN = /<\?(?:php(?![\w])|=|(?!php|xml))/gi;

class TooMuchWork extends Error {}

class Scanner {
  readonly segments: Segment[] = [];
  private readonly t: string;
  private readonly lang: Lang;
  private work = 0;
  private readonly limit: number;
  /** For each text looked for: from where, and where it was. Without an end (-1) it is not looked for again. */
  private readonly found = new Map<string, readonly [number, number]>();
  /** Where a string seemed to start that has no end. */
  private readonly failed = new Set<number>();
  /** Opening brackets of embedded code, and of nested comments, that have no end. */
  private readonly neverClosed = new Set<number>();
  private readonly commentEnds = new Map<number, number>();
  /** Counts how often MAX_NESTING got in the way: such a result holds only for that depth and is not remembered. */
  private tooDeep = 0;
  /** The end of the last "if (...)", "while (...)" or "for (...)": a "/" after it starts a regular expression. */
  private condition = -1;
  /** Here-documents whose text starts on the next line. */
  private readonly pending: { tag: string; exact: boolean; holes: readonly Hole[]; line: number }[] = [];
  private tags: Map<string, number[]> | null = null;

  constructor(text: string, lang: Lang) {
    this.t = text;
    this.lang = lang;
    this.limit = STEPS_FREE + STEPS_PER_CHAR * text.length;
  }

  private spend(steps: number): void {
    this.work += steps;
    if (this.work > this.limit) throw new TooMuchWork();
  }

  /** indexOf that remembers its last answer for each text, so that a text which does not occur again is looked for once. */
  private find(what: string, from: number): number {
    const had = this.found.get(what);
    if (had !== undefined && had[0] <= from && (had[1] < 0 || from <= had[1])) return had[1];
    const at = this.t.indexOf(what, from);
    this.spend((at < 0 ? this.t.length : at) - from + 1);
    if (this.found.size > 1000) this.found.clear();
    this.found.set(what, [from, at]);
    return at;
  }

  private add(from: number, to: number, kind: TextKind): void {
    if (to > from) this.segments.push([from, to, kind]);
  }

  run(): void {
    const { t, lang } = this;
    let from = 0;
    if (t.startsWith("#!") && t[2] !== "[") { // not "#![...]" in Rust
      from = this.lineEnd(0);
      this.add(0, from, "comment");
    }
    if (lang.php === true && t.includes("<?")) from = this.page(from); // text outside <?php ... ?> is a page, not code
    this.code(from, null, 0);
  }

  private lineEnd(at: number): number {
    const e = this.find("\n", at);
    return e < 0 ? this.t.length : e;
  }

  /** The text of a page from `at` up to the next opening tag, which is where code starts. */
  private page(at: number): number {
    PHP_OPEN.lastIndex = at;
    const m = PHP_OPEN.exec(this.t);
    const start = m === null ? this.t.length : m.index + m[0].length;
    this.spend(start - at);
    this.add(at, start, "page");
    return start;
  }

  private wordBefore(at: number): string {
    return (/[\w$]+$/.exec(this.t.slice(Math.max(0, at - 12), at)) ?? [""])[0];
  }

  /** Can a value start at `at`? Judged by what stands before it, comments skipped. If so, "/" starts a regular expression and does not divide. */
  private valueAllowed(at: number): boolean {
    const { t } = this;
    let i = at - 1;
    let s = this.segments.length - 1;
    for (;;) {
      while (i >= 0 && /\s/.test(t[i] as string)) i--;
      const seg = this.segments[s];
      if (seg !== undefined && seg[1] === i + 1 && seg[2] === "comment") {
        i = seg[0] - 1;
        s--;
      } else break;
    }
    this.spend(at - i);
    if (i < 0) return true;
    const c = t[i] as string;
    if (/[\w$]/.test(c)) return BEFORE_VALUE.has(this.wordBefore(i + 1));
    if (c === ")") return i + 1 === this.condition;
    if ((c === "+" || c === "-") && t[i - 1] === c) return false; // x++ / 2
    if (c === ":" && this.lang.ruby === true && i === at - 1) return false; // the symbol :/
    if (c === "<") return this.lang.ruby === true; // in JavaScript "</" closes an element
    return "(,=:[!&|?{;~^+-*%>".includes(c);
  }

  /** Scans code from `from`. With `close` it stops at the matching closing bracket and returns its position; -1 if there is none. */
  private code(from: number, close: string | null, depth: number): number {
    const { t, lang } = this;
    const open = close === ")" ? "(" : "{";
    const next = new RegExp(lang.stops);
    const opened: number[] = [];
    const conditions: boolean[] = [];
    let i = from;
    for (;;) {
      next.lastIndex = i;
      const m = next.exec(t);
      const at = m === null ? t.length : m.index;
      const doc = this.pending[0];
      if (doc !== undefined && at >= doc.line) {
        this.spend(Math.max(0, doc.line - i) + 1);
        i = this.heredocBodies(Math.max(i, doc.line + 1), depth);
        continue;
      }
      this.spend(at - i + 1);
      if (m === null) {
        for (const o of opened) this.neverClosed.add(o);
        return close === null ? t.length : -1;
      }
      const c = t[at] as string;
      if (close !== null) {
        if (c === open) opened.push(at);
        else if (c === close && opened.pop() === undefined) return at;
      }
      if (c === "(" || c === ")") {
        if (lang.regex === true && lang.ruby !== true) {
          if (c === "(") conditions.push(/(?:^|[^.\w$])(?:if|while|for|with)\s?$/.test(t.slice(Math.max(0, at - 8), at)));
          else if (conditions.pop() === true) this.condition = at + 1;
        }
        i = at + 1;
      } else if (c === "{" || c === "}") i = at + 1;
      else if (c === "?" && lang.php === true) {
        i = close === null && t[at + 1] === ">" ? this.page(at) : at + 1;
      } else {
        const end = this.token(at, c, close !== null, depth);
        i = end > at ? end : at + 1;
      }
    }
  }

  /** The end of the comment, string or regular expression that starts at `at`, or -1. Adds what is not code to `segments`. */
  private token(at: number, c: string, embedded: boolean, depth: number): number {
    const { t, lang } = this;
    for (const l of lang.line) {
      if (!t.startsWith(l, at) || (l === "#" && (embedded || (lang.php === true && t[at + 1] === "[")))) continue;
      if (l === "//" && t[at - 1] === ":" && lang.regex === true) continue; // "https://..." in the text of a JSX element
      let end = this.lineEnd(at);
      while (lang.continued === true && end < t.length && t[t[end - 1] === "\r" ? end - 2 : end - 1] === "\\") end = this.lineEnd(end + 1);
      if (lang.php === true) {
        const tag = this.find("?>", at); // ends the comment and the code
        if (tag >= 0 && tag < end) end = tag;
      }
      this.add(at, end, "comment");
      return end;
    }
    if (lang.block !== undefined && c === "/" && t.startsWith(lang.block[0], at)) return this.blockComment(at, lang.block);
    if (c === "<") return this.heredoc(at);
    if (lang.ruby === true) {
      const end = this.ruby(at, c, depth);
      if (end !== null) return end;
    }
    if (c === "?" && lang.elixir === true) {
      // ?" ?# ?{ ?\n are characters; "valid?(" is a name, and ":?" an atom
      const m = /^\?(?:\\[^\r\n]|[^\s\\])/u.exec(t.slice(at, at + 4));
      if (m === null || /[\p{L}\p{N}_:]/u.test(t[at - 1] ?? "")) return -1;
      this.add(at, at + m[0].length, "string");
      return at + m[0].length;
    }
    if (c === "/") return lang.regex === true && this.valueAllowed(at) ? this.regex(at) : -1;
    // "don't" in running text is an apostrophe, not the start of a string
    if (c === "'" && /[\p{L}\p{N}_]/u.test(t[at - 1] ?? "") && !BEFORE_VALUE.has(this.wordBefore(at))) return -1;
    if (this.failed.has(at)) return -1;
    if (depth > MAX_NESTING) {
      this.tooDeep++;
      return -1;
    }
    const deep = this.tooDeep;
    this.spend(8); // trying a string costs more than passing a character
    for (const s of lang.strings) {
      s.open.lastIndex = at;
      const m = s.open.exec(t);
      if (m === null) continue;
      const end = this.string(at, at + m[0].length, s.body(m), depth);
      if (end > 0) return end;
    }
    if (this.tooDeep === deep) this.failed.add(at);
    return -1;
  }

  /** What only Ruby has. Null if there is nothing of it at `at`. */
  private ruby(at: number, c: string, depth: number): number | null {
    const { t } = this;
    const before = t[at - 1] ?? "\n";
    if (c === "=") {
      const e = this.find("\n=end", at);
      if (e < 0) return -1;
      const end = this.lineEnd(e + 1);
      this.add(at, end, "comment");
      return end;
    }
    if (c === "$") return /["'`/]/.test(t[at + 1] ?? "") ? at + 2 : -1; // the variables $' $" $` $/
    if (c === "?") {
      if (/[\w)\]}]/.test(before) || !/^\?["'`#/%](?!["'`\w])/.test(t.slice(at, at + 3))) return -1; // the character ?'
      this.add(at, at + 2, "string");
      return at + 2;
    }
    if (c === "%") {
      const m = /^%([wWiIqQrxs]?)([[({<|!/^~'"])/.exec(t.slice(at, at + 3));
      if (m === null || /[\w)\]}]/.test(before) || depth > MAX_NESTING) return -1;
      if (m[1] === "" && !/\s/.test(before) && !this.valueAllowed(at)) return -1;
      const open = m[2] as string;
      const close = CLOSER[open];
      return this.string(at, at + m[0].length, { close: close ?? open, multiline: true, kind: m[1] === "r" ? "regex" : "string", ...(close === undefined ? {} : { nest: open }), ...(/[wiqs]/.test(m[1] as string) ? {} : { holes: RUBY }) }, depth);
    }
    if (c === "/") {
      const sure = this.valueAllowed(at) || /(?:^|\n)[ \t]*$/.test(t.slice(Math.max(0, at - 80), at)); // no line begins with a division
      if (!sure && !(/\s/.test(before) && /[^\s=]/.test(t[at + 1] ?? " ") && /[\w?!]\s$/.test(t.slice(Math.max(0, at - 2), at)))) return -1; // "gsub /x/, y" takes a value, "a / b" divides
      if (depth > MAX_NESTING) return -1;
      return this.string(at, at + 1, { close: "/", multiline: sure, holes: RUBY, kind: "regex" }, depth);
    }
    return null;
  }

  /** A regular expression in JavaScript: ends on its line, and "/" does not end it inside [...]. */
  private regex(at: number): number {
    const { t } = this;
    let set = false;
    let i = at + 1;
    for (; i < t.length; i++) {
      const c = t[i];
      if (c === "\n") break;
      if (c === "\\") i++;
      else if (c === "[") set = true;
      else if (c === "]") set = false;
      else if (c === "/" && !set) {
        i++;
        while (/[a-z]/.test(t[i] ?? "")) i++;
        this.spend(i - at);
        this.add(at, i, "regex");
        return i;
      }
    }
    this.spend(i - at);
    return -1;
  }

  private blockComment(at: number, [open, close]: readonly [string, string]): number {
    let end = -1;
    if (this.lang.nested !== true) {
      const e = this.find(close, at + open.length);
      if (e >= 0) end = e + close.length;
    } else {
      if (this.neverClosed.has(at)) return -1;
      // one pass finds the end of this comment and of all comments inside it, and which of them have none
      const opened = [at];
      let i = at + open.length;
      end = this.commentEnds.get(at) ?? -1;
      while (end < 0) {
        const e = this.find(close, i);
        if (e < 0) {
          for (const o of opened) this.neverClosed.add(o);
          // everything that opens after this has no end either
          for (let o = this.t.indexOf(open, i); o >= 0; o = this.t.indexOf(open, o + open.length)) this.neverClosed.add(o);
          this.spend(this.t.length - i);
          return -1;
        }
        const o = this.find(open, i);
        if (o >= 0 && o < e) {
          opened.push(o);
          i = o + open.length;
        } else {
          i = e + close.length;
          this.commentEnds.set(opened.pop() as number, i);
          if (opened.length === 0) end = i;
        }
      }
    }
    if (end > 0) this.add(at, end, "comment");
    return end;
  }

  /** The start of the first line after `from` that ends a here-document, or -1. All lines are sorted by their first word once. */
  private tagLine(tag: string, exact: boolean, from: number): number {
    const { t } = this;
    if (this.tags === null) {
      this.tags = new Map();
      this.spend(t.length);
      for (const m of t.matchAll(/^[ \t]*([A-Za-z_]\w*)/gm)) {
        const had = this.tags.get(m[1] as string);
        if (had === undefined) this.tags.set(m[1] as string, [m.index]);
        else had.push(m.index);
      }
    }
    const lines = this.tags.get(tag) ?? [];
    let lo = 0;
    let hi = lines.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if ((lines[mid] as number) < from) lo = mid + 1;
      else hi = mid;
    }
    for (; lo < lines.length; lo++) {
      const l = lines[lo] as number;
      if (this.lang.ruby !== true) return l;
      const end = Math.min(this.lineEnd(l), l + 200); // this counts the line as work
      const line = t.slice(l, end).trimEnd();
      if ((exact ? line : line.trimStart()) === tag) return l;
    }
    return -1;
  }

  /** <<TAG: the text starts on the next line, so the rest of this line is still code. */
  private heredoc(at: number): number {
    const h = this.lang.heredoc;
    if (h === undefined) return -1;
    h.lastIndex = at;
    const m = h.exec(this.t);
    if (m === null) return -1;
    const [all, how, q, tag] = m as unknown as [string, string, string, string];
    const bare = this.lang.ruby === true && how === "";
    if (bare && q === "" && !/^[A-Z]/.test(tag)) return -1; // "list <<item" appends
    const line = this.lineEnd(at);
    if (this.tagLine(tag, bare, line + 1) < 0) return -1;
    this.pending.push({ tag, exact: bare, holes: q === "'" ? [] : (this.lang.heredocHoles ?? []), line });
    this.add(at, at + all.length, "string");
    return at + all.length;
  }

  /** The text of the here-documents that were announced, one after the other. Returns where code goes on. */
  private heredocBodies(from: number, depth: number): number {
    let i = from - 1; // the line break before the text goes with it: the first line, too, begins inside
    for (const d of this.pending.splice(0)) {
      const l = this.tagLine(d.tag, d.exact, i);
      if (l < 0) continue;
      const end = this.t.indexOf(d.tag, l) + d.tag.length;
      this.spend(1);
      if (l > i && d.holes.length > 0) this.holes(i, l, d.holes, depth);
      else this.add(i, l, "string");
      this.add(l, end, "string");
      i = end;
    }
    return i;
  }

  /** Text from `at` to `end` (known), with code in its holes. */
  private holes(at: number, end: number, holes: readonly Hole[], depth: number): void {
    let from = at;
    let i = at;
    while (i < end) {
      if (this.t[i] === "\\") {
        i += 2;
        continue;
      }
      const h = depth <= MAX_NESTING ? holes.find((x) => this.t.startsWith(x.open, i)) : undefined;
      const e = h === undefined ? -1 : this.hole(from, i, h, depth, "string", end);
      if (e >= 0) from = i = e;
      else i++;
    }
    this.spend(end - at);
    this.add(from, end, "string");
  }

  /** Scans the code in the hole that opens at `i`. Returns the position of its closing bracket, or -1 if this is no hole; then nothing is added. */
  private hole(from: number, i: number, h: Hole, depth: number, kind: TextKind, before: number): number {
    const start = i + (h.skip ?? h.open.length);
    const bracket = i + h.open.lastIndexOf(h.close === ")" ? "(" : "{");
    if (this.neverClosed.has(bracket)) return -1;
    const mark = this.segments.length;
    const waiting = this.pending.length;
    this.add(from, start, kind);
    const deep = this.tooDeep;
    const end = this.code(start, h.close, depth + 1);
    if (end >= 0 && end < before) return end;
    if (end < 0 && this.tooDeep === deep) this.neverClosed.add(bracket);
    this.segments.length = mark;
    this.pending.length = Math.min(waiting, this.pending.length);
    return -1;
  }

  private startsLine(at: number): boolean {
    let i = at - 1;
    while (i >= 0 && (this.t[i] === " " || this.t[i] === "\t")) i--;
    this.spend(at - i);
    return i < 0 || this.t[i] === "\n";
  }

  /** The end of a string that opens at `at` and whose text starts at `start`, or -1 if it is never closed. */
  private string(at: number, start: number, b: Body, depth: number): number {
    const { t } = this;
    const { close, holes, nest } = b;
    const kind = b.kind ?? "string";
    if (this.find(close, start) < 0) return -1;
    if (holes === undefined && b.escapes === false && b.doubled !== true && nest === undefined && b.atLineStart !== true) {
      const e = this.find(close, start);
      this.add(at, e + close.length, kind);
      return e + close.length;
    }
    const saved = this.segments.length;
    const quoteChar = close.charCodeAt(0);
    const first = holes?.map((h) => h.open.charCodeAt(0)) ?? [];
    const escapes = b.escapes !== false;
    let level = 0;
    let from = at;
    let i = start;
    let paid = start;
    while (i < t.length) {
      const c = t.charCodeAt(i);
      if (holes !== undefined && first.includes(c)) {
        const h = holes.find((x) => t.startsWith(x.open, i));
        if (h !== undefined) {
          if (h.doubled === true && t[i + 1] === t[i]) {
            i += 2;
            continue;
          }
          this.spend(i - paid);
          paid = i;
          const line = b.multiline === true ? Infinity : this.lineEnd(i);
          const end = this.hole(from, i, h, depth, kind, line);
          if (end >= 0) {
            from = end;
            i = end + (h.times ?? 1);
          } else i += h.open.length;
          paid = i;
          continue;
        }
      }
      if (escapes && c === 92) {
        i += t[i + 1] === "\r" ? 3 : 2;
        continue;
      }
      if (b.doubled === true && c === quoteChar && t.charCodeAt(i + 1) === c) {
        i += 2;
        continue;
      }
      if (c === quoteChar && t.startsWith(close, i) && (b.atLineStart !== true || this.startsLine(i)) && level-- === 0) {
        this.spend(i - paid);
        let end = i + close.length;
        if (kind === "regex" || b.flags === true) while (/[a-z]/.test(t[end] ?? "")) end++;
        this.add(from, end, kind);
        return end;
      }
      if (nest !== undefined && t[i] === nest) level++;
      if (c === 10 && b.multiline !== true) break;
      i++;
    }
    this.spend(Math.max(0, i - paid));
    this.segments.length = saved;
    return -1;
  }
}

const blank = (s: string): string => (/[\r\n]/.test(s) ? s.replace(/[^\r\n]+/g, (line) => " ".repeat(line.length)) : " ".repeat(s.length));

/** Comments and strings blanked out, by the rules of the file's language. Text in a language that is not known is returned as it is. */
export function lex(path: string, text: string): Lexed {
  const name = languageOf(path);
  const inside = new Set<number>();
  if (name === null) return { code: text, inside, segments: [], limited: false };
  const lang = LANGS[name] as Lang;
  const end = lang.ruby === true ? (/^__END__\r?$/m.exec(text)?.index ?? text.length) : text.length; // what follows is data
  const s = new Scanner(end === text.length ? text : text.slice(0, end), lang);
  try {
    s.run();
  } catch (e) {
    if (!(e instanceof TooMuchWork)) throw e;
    return { code: text, inside, segments: [], limited: true };
  }
  const segments = s.segments;
  if (end < text.length) segments.push([end, text.length, "string"]);
  if (segments.length === 0) return { code: text, inside, segments, limited: false };
  const out: string[] = [];
  let at = 0;
  let line = 0;
  let newline = text.indexOf("\n");
  for (const [a, b] of segments) {
    out.push(text.slice(at, a), blank(text.slice(a, b)));
    at = b;
    for (; newline >= 0 && newline < b; newline = text.indexOf("\n", newline + 1)) {
      line++;
      if (newline >= a) inside.add(line);
    }
  }
  out.push(text.slice(at));
  return { code: out.join(""), inside, segments, limited: false };
}
