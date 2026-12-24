// Reads the header (YAML front matter) of a skill, command or agent file. No YAML package: the project has none, and a full reader would accept things we could
// not explain to a person. This reads the part of YAML that real headers use, and THROWS on everything else (anchors, tags, aliases, merge keys, several documents,
// tabs as indent, double keys). A thrown doubt becomes "incomplete", so a header we do not understand can never pass.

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
}

const MAX_DEPTH = 30;
const MAX_HEADER = 64 * 1024;
const isMap = (v: Yaml): v is { [key: string]: Yaml } => v !== null && typeof v === "object" && !Array.isArray(v);

/** The header's text and the line where it starts, or null when the file has none. A header that is opened and never closed is a doubt. */
export function splitHeader(text: string): { readonly header: string; readonly body: string } | null {
  const t = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  // The host reads a header only when `---` is the very first line. Blank lines before it are accepted here: reading too much is the safer mistake.
  const open = /^\s*---[ \t]*\n/.exec(t);
  if (open === null) return null;
  const rest = t.slice(open[0].length);
  const close = /^---[ \t]*$/m.exec(rest);
  if (close === null) throw new HeaderDoubt("the header is opened and never closed", 1);
  if (close.index > MAX_HEADER) throw new HeaderDoubt("the header is too large", 1);
  return { header: rest.slice(0, close.index), body: rest.slice(close.index + close[0].length) };
}

export function parseHeader(header: string): { [key: string]: Yaml } {
  if (header.length > MAX_HEADER) throw new HeaderDoubt("the header is too large", 1);
  const lines: Line[] = header.split("\n").map((raw, i) => {
    const lead = /^[ \t]*/.exec(raw)?.[0] ?? "";
    return { indent: lead.includes("\t") && raw.trim() !== "" ? -1 : lead.length, text: raw.slice(lead.length).trimEnd(), no: i + 2 };
  });
  const p = new Parser(lines);
  const v = p.block(0, 0);
  p.end();
  if (v === null) return Object.create(null) as { [key: string]: Yaml };
  if (!isMap(v)) throw new HeaderDoubt("the header is not a list of fields", 2);
  return v;
}

class Parser {
  private at = 0;
  private readonly lines: Line[];
  constructor(lines: Line[]) {
    this.lines = lines;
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

  end(): void {
    const l = this.peek();
    if (l !== undefined) throw new HeaderDoubt("the indent does not fit", l.no);
  }

  /** A list or a set of fields whose lines stand at one indent of at least `min`. */
  block(min: number, depth: number): Yaml {
    const first = this.peek();
    if (first === undefined || first.indent < min) return null;
    if (depth > MAX_DEPTH) throw new HeaderDoubt("the header is nested too deeply", first.no);
    return /^-(?:\s|$)/.test(first.text) ? this.list(first.indent, depth) : this.fields(first.indent, depth);
  }

  private list(indent: number, depth: number): Yaml[] {
    const out: Yaml[] = [];
    for (let l = this.peek(); l !== undefined && l.indent === indent && /^-(?:\s|$)/.test(l.text); l = this.peek()) {
      const rest = l.text.slice(1).trimStart();
      if (rest === "" || rest.startsWith("#")) {
        this.at++;
        out.push(this.block(indent + 1, depth + 1));
      } else if (/^-(?:\s|$)/.test(rest) || (keyEnd(rest) !== null && !/^[[{]/.test(rest))) {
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
      if (/^(?:-(?:\s|$)|\?|&|\*|!|%|\.\.\.|---)/.test(l.text)) throw new HeaderDoubt("a rare form of YAML is used", l.no);
      const cut = keyEnd(l.text);
      if (cut === null) throw new HeaderDoubt("a line is not a field", l.no);
      const key = cut.key;
      if (key === "<<" || key in out) throw new HeaderDoubt(key === "<<" ? "a rare form of YAML is used" : "a field is given twice", l.no);
      this.at++;
      const rest = l.text.slice(cut.end).trim();
      if (rest === "" || rest.startsWith("#")) {
        const next = this.peek();
        out[key] = next !== undefined && next.indent === indent && /^-(?:\s|$)/.test(next.text) ? this.list(indent, depth + 1) : this.block(indent + 1, depth + 1);
      } else out[key] = this.value(rest, indent, l.no, depth);
    }
    return out;
  }

  private value(rest: string, indent: number, no: number, depth: number): Yaml {
    if (/^[|>]/.test(rest)) return this.blockText(rest, indent, no);
    if (/^[&*!]/.test(rest)) throw new HeaderDoubt("a rare form of YAML is used", no);
    if (/^["'[{]/.test(rest)) {
      let text = rest;
      for (;;) {
        const f = new Flow(text, no, depth);
        const v = f.tryWhole();
        if (v !== undefined) return v.value;
        const next = this.lines[this.at];
        if (next === undefined || text.length > MAX_HEADER || (next.text !== "" && next.indent <= indent)) throw new HeaderDoubt("a quote or bracket is not closed", no);
        text += next.text === "" ? "\n" : ` ${next.text}`;
        this.at++;
      }
    }
    const parts = [plain(rest)];
    if (!/\s#/.test(rest))
      for (let n = this.lines[this.at]; n !== undefined && (n.text === "" || n.indent > indent || n.indent < 0); n = this.lines[this.at]) {
        this.at++;
        if (n.text === "") continue;
        if (n.text.startsWith("#")) break;
        if (/:(?:\s|$)/.test(n.text)) throw new HeaderDoubt("the indent does not fit", n.no);
        parts.push(plain(n.text));
      }
    return parts.join(" ");
  }

  private blockText(rest: string, indent: number, no: number): string {
    const m = /^([|>])([+-]?)([1-9]?)([+-]?)\s*(?:#.*)?$/.exec(rest);
    if (m === null) throw new HeaderDoubt("a rare form of YAML is used", no);
    let own = m[3] === "" ? -1 : indent + Number(m[3]);
    const out: string[] = [];
    for (let l = this.lines[this.at]; l !== undefined; l = this.lines[this.at]) {
      if (l.text !== "") {
        if (l.indent < 0) throw new HeaderDoubt("a tab is used as indent", l.no);
        if (own < 0) own = l.indent;
        if (l.indent <= indent || l.indent < own) break;
      }
      out.push(l.text === "" ? "" : " ".repeat(l.indent - own) + l.text);
      this.at++;
    }
    while (out.at(-1) === "") out.pop();
    return m[1] === "|" ? out.join("\n") : out.join("\n").replace(/\n+(?=[^\n ])/g, (n) => (n.length === 1 ? " " : n.slice(1)));
  }
}

const plain = (s: string): string => s.replace(/\s#.*$/, "").trim();

/** Where the key of `key: value` ends, or null. The first ": " counts, so a value may itself contain one (strict YAML would refuse it; the host then drops the header, so reading it is the careful side). */
function keyEnd(text: string): { readonly key: string; readonly end: number } | null {
  const q = /^(?:"((?:[^"\\]|\\.)*)"|'((?:[^']|'')*)')\s*:(?=\s|$)/.exec(text);
  if (q !== null) return { key: q[1] !== undefined ? unescape(q[1], 0) : (q[2] as string).replaceAll("''", "'"), end: q[0].length };
  if (/^["']/.test(text)) return null;
  const m = /:(?:\s|$)/.exec(text);
  if (m === null || /\s#/.test(text.slice(0, m.index))) return null;
  return { key: text.slice(0, m.index).trimEnd(), end: m.index + 1 };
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

/** Quoted texts, and lists and fields written in brackets. */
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
    if (!/^\s*(?:\s#.*)?$/.test(this.s.slice(this.i))) throw new HeaderDoubt("text stands after a closed quote or bracket", this.no);
    return { value };
  }

  private skip(): void {
    while (/\s/.test(this.s[this.i] ?? "")) this.i++;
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
        if (typeof k !== "string" || this.s[this.i] !== ":" || k in out) throw new HeaderDoubt("a rare form of YAML is used", this.no);
        this.i++;
        const v = this.item(depth + 1);
        if (v === undefined || !this.comma("}")) return undefined;
        out[k] = v;
      }
    }
    if (/[&*!#|>%@`,\]}]/.test(c)) throw new HeaderDoubt("a rare form of YAML is used", this.no);
    const m = /^(?:[^,[\]{}:#]|:(?!\s|$)|(?<!\s)#)+/.exec(this.s.slice(this.i));
    if (m === null) throw new HeaderDoubt("a rare form of YAML is used", this.no);
    this.i += m[0].length;
    if (this.i >= this.s.length) return undefined;
    return m[0].trim();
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
    const re = q === '"' ? /"((?:[^"\\]|\\[\s\S])*)"/y : /'((?:[^']|'')*)'/y;
    re.lastIndex = this.i;
    const m = re.exec(this.s);
    if (m === null) return undefined;
    // 'a' followed by another quote at the very end could still go on; the next line decides
    this.i = re.lastIndex;
    return q === '"' ? unescape(m[1] as string, this.no) : (m[1] as string).replaceAll("''", "'");
  }
}
