// Reads the header (YAML front matter) of a skill, command or agent file. No YAML package: the project has none, and a full reader would accept things we could
// not explain to a person. This reads the part of YAML that real headers use, and THROWS on everything else (anchors, tags, aliases, merge keys, several documents,
// tabs as indent, double keys). A thrown doubt becomes "incomplete", so a header we do not understand can never pass.
// In YAML only the space and the tab are blanks. JavaScript's `\s` and `trim()` also take the no-break space and a dozen others, so neither is used here on YAML text.

export type Yaml = string | null | Yaml[] | { [key: string]: Yaml };

export class HeaderDoubt extends Error {
  readonly line: number;
  constructor(reason: string, line: number) {
    super(reason);
    this.line = line;
  }
}

interface Line {
  indent: number;
  text: string;
  readonly no: number;
  /** The line as it stands: a block text keeps its blanks. */
  readonly raw: string;
}

const MAX_DEPTH = 30;
const MAX_HEADER = 64 * 1024;
const isMap = (v: Yaml): v is { [key: string]: Yaml } => v !== null && typeof v === "object" && !Array.isArray(v);
const trimLeft = (s: string): string => s.replace(/^[ \t]+/, "");
/** A loop and not a pattern: `[ \t]+$` takes quadratic time on a long run of blanks. */
const trimRight = (s: string): string => {
  let n = s.length;
  while (n > 0 && (s[n - 1] === " " || s[n - 1] === "\t")) n--;
  return s.slice(0, n);
};
const blanks = (s: string): string => trimLeft(trimRight(s));

export interface Parts {
  readonly header: string;
  readonly body: string;
  /** Set when the host may see another header than a person does: then more than one reading is examined, and the piece cannot pass. */
  readonly doubt?: string;
  /** The longer reading, up to the first line that is only `---`. */
  readonly longer?: string;
  /** Its lines end in the Windows way. */
  readonly windows: boolean;
}

/** What a reading that did not fail still leaves open. */
export interface Remarks {
  readonly doubts: Set<string>;
  /** A quoted text runs over several lines: in a file with Windows line ends, the host's reader puts line ends where YAML has spaces. */
  folded: boolean;
}

/** The header's text, or null when the file has none. A header that is opened and never closed is a doubt.
 * The host (2.1.358, asked with its own offline check) takes every kind of white space after the opening `---`, and ends the header at the FIRST `---`, also in the middle of a line. */
export function splitHeader(text: string): Parts | null {
  const t = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const windows = text.includes("\r\n");
  // The host reads a header only when `---` is the very first line. Blank lines before it are accepted here: reading too much is the safer mistake.
  const open = /^\s*---[^\S\n]*\n/.exec(t);
  if (open === null) {
    // `--- # x`, `---yaml`, `--- {a: b}`, `----`, or `---` behind an invisible sign: no header to the host today, one to other readers
    if (/^[\s\p{Cf}\p{Cc}]*(?:-{2,}|[\u2012-\u2015])/u.test(t.slice(0, 2000))) throw new HeaderDoubt("its first line looks like the start of a header, but is not written like one", 1);
    return null;
  }
  const rest = t.slice(open[0].length);
  const close = /^---[^\S\n]*$/m.exec(rest);
  const first = rest.indexOf("---");
  if (first === -1) throw new HeaderDoubt("the header is opened and never closed", 1);
  if (first > MAX_HEADER) throw new HeaderDoubt("the header is too large", 1);
  // a lone CR ends a line for some readers and not for others
  const lone = /\r(?!\n)/.test(text.slice(0, open[0].length + first + 200)) ? { doubt: "it holds a rare kind of line end" } : {};
  if (close !== null && close.index === first) return { header: rest.slice(0, first), body: rest.slice(first + close[0].length), windows, ...lone };
  const longer = close === null || close.index > MAX_HEADER ? {} : { longer: rest.slice(0, close.index) };
  return { header: rest.slice(0, first), body: rest.slice(first + 3), doubt: "it holds `---` in the middle of a line, where the AI tool ends the header", windows, ...longer };
}

export function parseHeader(header: string, remarks: Remarks = { doubts: new Set(), folded: false }): { [key: string]: Yaml } {
  if (header.length > MAX_HEADER) throw new HeaderDoubt("the header is too large", 1);
  const lines: Line[] = header.split("\n").map((raw, i) => {
    const lead = /^[ \t]*/.exec(raw)?.[0] ?? "";
    const text = trimRight(raw.slice(lead.length));
    // line ends of another kind: two readers of YAML do not agree on them. Control characters: YAML forbids them, not every reader does.
    if (/[\u0000-\u0008\u000B-\u001F\u007F\u0085\u2028\u2029]/.test(raw)) throw new HeaderDoubt("it holds a control character or a rare kind of line end", i + 2);
    return { indent: lead.includes("\t") && text !== "" ? -1 : lead.length, text, no: i + 2, raw };
  });
  const p = new Parser(lines, remarks);
  const v = p.whole();
  if (v === null) return Object.create(null) as { [key: string]: Yaml };
  if (!isMap(v)) throw new HeaderDoubt("the header is not a list of fields", 2);
  return v;
}

const DASH = /^-(?:[ \t]|$)/;

class Parser {
  private at = 0;
  private readonly lines: Line[];
  private readonly remarks: Remarks;
  constructor(lines: Line[], remarks: Remarks) {
    this.lines = lines;
    this.remarks = remarks;
  }

  private peek(): Line | undefined {
    while (this.at < this.lines.length) {
      const l = this.lines[this.at] as Line;
      if (l.text !== "" && !l.text.startsWith("#")) {
        if (l.indent < 0) throw new HeaderDoubt("a tab is used as indent", l.no);
        return l;
      }
      this.at++;
    }
    return undefined;
  }

  /** The whole header: fields one below the other, or all of them in one pair of braces. */
  whole(): Yaml {
    const first = this.peek();
    let v: Yaml;
    if (first !== undefined && first.text.startsWith("{")) {
      this.at++;
      v = this.value(first.text, -1, first.no, 0);
    } else v = this.block(0, 0);
    const left = this.peek();
    if (left !== undefined) throw new HeaderDoubt("the indent does not fit", left.no);
    return v;
  }

  /** A list or a set of fields whose lines stand at one indent of at least `min`. */
  block(min: number, depth: number): Yaml {
    const first = this.peek();
    if (first === undefined || first.indent < min) return null;
    if (depth > MAX_DEPTH) throw new HeaderDoubt("the header is nested too deeply", first.no);
    if (DASH.test(first.text)) return this.list(first.indent, depth);
    // a value that starts on the line after its key
    if (min > 0 && keyEnd(first.text) === null && /^["'[{|>]/.test(first.text)) {
      this.at++;
      return this.value(first.text, min - 1, first.no, depth);
    }
    return this.fields(first.indent, depth);
  }

  private list(indent: number, depth: number): Yaml[] {
    const out: Yaml[] = [];
    for (let l = this.peek(); l !== undefined && l.indent === indent && DASH.test(l.text); l = this.peek()) {
      const rest = trimLeft(l.text.slice(1));
      // `-<tab>- x` and `-<tab>a: b`: readers do not agree on how far a tab indents
      if (/^-[ ]*\t/.test(l.text)) throw new HeaderDoubt("a tab is used as indent", l.no);
      if (rest === "" || rest.startsWith("#")) {
        this.at++;
        out.push(this.block(indent + 1, depth + 1));
      } else if (DASH.test(rest) || (keyEnd(rest) !== null && !/^[[{]/.test(rest))) {
        // the item is itself a list or a set of fields that starts on this line
        l.indent = indent + (l.text.length - rest.length);
        l.text = rest;
        out.push(this.block(l.indent, depth + 1));
      } else {
        this.at++;
        out.push(this.value(rest, indent, l.no, depth));
      }
    }
    return out;
  }

  private fields(indent: number, depth: number): { [key: string]: Yaml } {
    const out = Object.create(null) as { [key: string]: Yaml };
    for (let l = this.peek(); l !== undefined && l.indent >= indent; l = this.peek()) {
      if (l.indent > indent) throw new HeaderDoubt("the indent does not fit", l.no);
      if (/^(?:-(?:[ \t]|$)|\?|&|\*|!|%|\.\.\.|---)/.test(l.text)) throw new HeaderDoubt("a rare form of YAML is used", l.no);
      const cut = keyEnd(l.text);
      if (cut === null) throw new HeaderDoubt("a line is not a field", l.no);
      const key = goodKey(cut.key, l.no);
      if (key === "<<" || key in out) throw new HeaderDoubt(key === "<<" ? "a rare form of YAML is used" : "a field is given twice", l.no);
      this.at++;
      const rest = blanks(l.text.slice(cut.end));
      if (rest === "" || rest.startsWith("#")) {
        const next = this.peek();
        out[key] = next !== undefined && next.indent === indent && DASH.test(next.text) ? this.list(indent, depth + 1) : this.block(indent + 1, depth + 1);
      } else out[key] = this.value(rest, indent, l.no, depth);
    }
    return out;
  }

  private value(rest: string, indent: number, no: number, depth: number): Yaml {
    if (/^[|>]/.test(rest)) return this.blockText(rest, indent, no);
    if (/^(?:[&*!%@`,\]}]|[-?:](?:[ \t]|$))/.test(rest)) throw new HeaderDoubt("a rare form of YAML is used", no);
    if (/^["'[{]/.test(rest)) {
      const own = this.lines[this.at - 1]?.raw ?? "";
      if (trimRight(own) !== own && trimRight(own).endsWith("\\")) throw new HeaderDoubt("a rare form of line end is used in a quoted text", no);
      // grown line by line; each try starts anew, so the number of tries is held down
      const parts = [rest];
      let length = rest.length;
      let tries = 0;
      for (;;) {
        const text = parts.join("\n");
        const v = new Flow(text, no, depth).tryWhole();
        if (v !== undefined) {
          if (parts.length > 1) this.remarks.folded = true;
          return v.value;
        }
        const next = this.lines[this.at];
        if (next === undefined || length > MAX_HEADER || ++tries > 400 || (next.text !== "" && next.indent <= indent)) throw new HeaderDoubt("a quote or bracket is not closed", no);
        parts.push(next.raw);
        length += next.raw.length;
        this.at++;
      }
    }
    let out = plain(rest);
    let empty = 0;
    // `type: command: x` further in: most readers refuse it, some make a field of it. In a description at the top it is common, and the host then takes it as text.
    if (depth > 0 && /:(?:[ \t]|$)/.test(out)) this.remarks.doubts.add("a value holds a colon in a place where readers disagree");
    if (!COMMENT.test(rest))
      for (let n = this.lines[this.at]; n !== undefined && (n.text === "" || n.indent > indent || n.indent < 0); n = this.lines[this.at]) {
        this.at++;
        if (n.text === "") {
          empty++;
          continue;
        }
        if (n.text.startsWith("#")) break;
        if (/:(?:[ \t]|$)/.test(n.text)) throw new HeaderDoubt("the indent does not fit", n.no);
        out += (empty === 0 ? " " : "\n".repeat(empty)) + plain(n.text);
        empty = 0;
        if (COMMENT.test(n.text)) break;
      }
    return out;
  }

  private blockText(rest: string, indent: number, no: number): string {
    const m = /^([|>])([+-]?)([1-9]?)([+-]?)(?:[ \t]+#.*)?$/.exec(rest);
    if (m === null || (m[2] !== "" && m[4] !== "")) throw new HeaderDoubt("a rare form of YAML is used", no);
    let own = m[3] === "" ? -1 : Math.max(indent, 0) + Number(m[3]);
    const out: string[] = [];
    for (let l = this.lines[this.at]; l !== undefined; l = this.lines[this.at]) {
      const spaces = /^ */.exec(l.raw)?.[0].length ?? 0;
      if (l.text !== "") {
        if (own < 0) {
          if (spaces <= indent) {
            if (l.indent < 0) throw new HeaderDoubt("a tab is used as indent", l.no);
            break;
          }
          own = spaces;
        }
        if (spaces < own) {
          if (l.indent < 0 || spaces > indent) throw new HeaderDoubt("the indent does not fit", l.no);
          break;
        }
      }
      out.push(own < 0 ? "" : l.raw.slice(own));
      this.at++;
    }
    while (out.length > 0 && blanks(out.at(-1) as string) === "") out.pop();
    return m[1] === "|" ? out.join("\n") : folded(out);
  }
}

/** `>`: a line end between two ordinary lines becomes a space; beside a line that is indented further it stays a line end. */
function folded(lines: readonly string[]): string {
  let text = "";
  let before = ""; // the last line that was not empty
  let empty = 0;
  for (const line of lines) {
    if (line === "") {
      empty++;
      continue;
    }
    const kept = /^[ \t]/.test(line) || /^[ \t]/.test(before);
    if (before === "") text += "\n".repeat(empty) + line;
    else text += (kept ? "\n".repeat(empty + 1) : empty === 0 ? " " : "\n".repeat(empty)) + line;
    before = line;
    empty = 0;
  }
  return text;
}

const COMMENT = /[ \t]#/;
/** Only a space or a tab before `#` starts a comment. With any other sign before it, the rest belongs to the text and is shown. */
function plain(s: string): string {
  const at = COMMENT.exec(s);
  return blanks(at === null ? s : s.slice(0, at.index));
}

/** A name with a blank of another kind or an invisible sign in it looks like a name that means something, or hides one. */
function goodKey(key: string, no: number): string {
  if (/[\p{Cf}\p{Cc}\p{Zl}\p{Zp}\p{Default_Ignorable_Code_Point}]|(?! )\p{Zs}/u.test(key)) throw new HeaderDoubt("the name of a field holds an invisible sign", no);
  return key;
}

/** Where the key of `key: value` ends, or null. The first ": " counts, so a value may itself contain one (strict YAML would refuse it; the host then drops the header, so reading it is the careful side). */
function keyEnd(text: string): { readonly key: string; readonly end: number } | null {
  const q = /^(?:"((?:[^"\\]|\\.)*)"|'((?:[^']|'')*)')[ \t]*:(?=[ \t]|$)/.exec(text);
  if (q !== null) return { key: q[1] !== undefined ? unescape(q[1], 0) : (q[2] as string).replaceAll("''", "'"), end: q[0].length };
  // no plain name starts with one of these: `{name: a}` is not a field called `{name`
  if (/^["'{}[\],#&*!|>%@`]/.test(text)) return null;
  const m = /:(?:[ \t]|$)/.exec(text);
  if (m === null || COMMENT.test(text.slice(0, m.index))) return null;
  return { key: trimRight(text.slice(0, m.index)), end: m.index + 1 };
}

const ESCAPES: Record<string, string> = { n: "\n", t: "\t", r: "\r", "0": "\0", a: "\x07", b: "\b", e: "\x1b", f: "\f", v: "\v", " ": " ", '"': '"', "/": "/", "\\": "\\", N: "\x85", _: "\xa0", L: "\u2028", P: "\u2029" };
function unescape(s: string, no: number): string {
  return s.replace(/\\(?:x([0-9a-fA-F]{2})|u([0-9a-fA-F]{4})|U([0-9a-fA-F]{8})|([\s\S]))/g, (_m, x?: string, u?: string, U?: string, c?: string) => {
    const hex = x ?? u ?? U;
    const cp = hex === undefined ? 0 : parseInt(hex, 16);
    if (hex !== undefined && cp <= 0x10ffff) return String.fromCodePoint(cp);
    const e = c === undefined || hex !== undefined ? undefined : ESCAPES[c];
    if (e === undefined) throw new HeaderDoubt("an unknown escape is used in a quoted text", no);
    return e;
  });
}

/** Quoted texts, and lists and fields written in brackets. The text holds its real line ends. */
class Flow {
  private i = 0;
  private readonly s: string;
  private readonly no: number;
  private readonly depth: number;
  constructor(s: string, no: number, depth: number) {
    this.s = s;
    this.no = no;
    this.depth = depth;
  }

  /** The value, or undefined when the text ends before the value does. */
  tryWhole(): { readonly value: Yaml } | undefined {
    const value = this.item(this.depth);
    if (value === undefined) return undefined;
    if (!/^[ \t]*(?:[ \t]#[^\n]*)?$/.test(this.s.slice(this.i))) throw new HeaderDoubt("text stands after a closed quote or bracket", this.no);
    return { value };
  }

  private skip(): void {
    while (/[ \t\n]/.test(this.s[this.i] ?? "")) this.i++;
  }

  private item(depth: number): Yaml | undefined {
    if (depth > MAX_DEPTH) throw new HeaderDoubt("the header is nested too deeply", this.no);
    this.skip();
    const c = this.s[this.i];
    if (c === undefined) return undefined;
    if (c === '"' || c === "'") return this.quoted(c);
    if (c === "[") {
      this.i++;
      const out: Yaml[] = [];
      for (;;) {
        this.skip();
        if (this.s[this.i] === "]") return this.i++, out;
        const v = this.item(depth + 1);
        if (v === undefined || !this.comma("]")) return undefined;
        out.push(v);
      }
    }
    if (c === "{") {
      this.i++;
      const out = Object.create(null) as { [key: string]: Yaml };
      for (;;) {
        this.skip();
        if (this.s[this.i] === "}") return this.i++, out;
        const k = this.item(depth + 1);
        this.skip();
        if (k === undefined || this.i >= this.s.length) return undefined;
        if (typeof k !== "string" || this.s[this.i] !== ":" || k in out || k === "<<") throw new HeaderDoubt("a rare form of YAML is used", this.no);
        goodKey(k, this.no);
        this.i++;
        const v = this.item(depth + 1);
        if (v === undefined || !this.comma("}")) return undefined;
        out[k] = v;
      }
    }
    if (/[&*!#|>%@`,\]}]/.test(c) || /^[-?:](?:[ \t\n,[\]{}]|$)/.test(this.s.slice(this.i, this.i + 2))) throw new HeaderDoubt("a rare form of YAML is used", this.no);
    const re = /(?:[^,[\]{}:#]|:(?![ \t\n,[\]{}]|$)|(?<![ \t\n])#)+/y;
    re.lastIndex = this.i;
    const m = re.exec(this.s);
    if (m === null) throw new HeaderDoubt("a rare form of YAML is used", this.no);
    this.i = re.lastIndex;
    if (this.i >= this.s.length) return undefined;
    return fold(m[0]).replace(/^ +| +$/g, "");
  }

  /** Steps over a comma, or stops before the closing sign. False = the text ended. */
  private comma(close: string): boolean {
    this.skip();
    const c = this.s[this.i];
    if (c === undefined) return false;
    if (c === ",") this.i++;
    else if (c !== close) throw new HeaderDoubt("a rare form of YAML is used", this.no);
    return true;
  }

  private quoted(q: string): string | undefined {
    const from = this.i + 1;
    let n = from;
    for (; ; n++) {
      const c = this.s[n];
      if (c === undefined) return undefined;
      if (q === '"' && c === "\\") n++;
      else if (c === q) {
        if (q === "'" && this.s[n + 1] === "'") n++;
        else break;
      }
    }
    this.i = n + 1;
    const text = this.s.slice(from, n);
    if (q === "'") return fold(text).replaceAll("''", "'");
    if (/\\[ \t]*\n[ \t]*\n|\\[ \t]+\n/.test(text)) throw new HeaderDoubt("a rare form of line end is used in a quoted text", this.no);
    // a backslash at the end of a line joins it with the next one, without a space; other line ends are folded
    return unescape(fold(text.replace(/(\\\\)|\\\n[ \t]*/g, (_m, two?: string) => two ?? "")), this.no);
  }
}

/** Line ends inside a quoted or bracketed text: one becomes a space, each further one stays. Blanks around them go. */
function fold(s: string): string {
  if (!s.includes("\n")) return s;
  const lines = s.split("\n").map((l, i, all) => (i === 0 ? trimRight(l) : i === all.length - 1 ? trimLeft(l) : blanks(l)));
  let out = lines[0] as string;
  let empty = 0;
  for (const [i, l] of lines.entries()) {
    if (i === 0) continue;
    if (l === "" && i < lines.length - 1) empty++;
    else {
      out += (empty === 0 ? " " : "\n".repeat(empty)) + l;
      empty = 0;
    }
  }
  return out;
}
