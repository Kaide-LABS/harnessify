// Reused from KStack src/code-index/chunker.ts (regex symbol chunker).
// Chunking: split a source file into retrievable pieces, by SYMBOL (function / class / method / type / heading)
// where the language is recognised, else into overlapping line windows. Heuristic, regex-based and dependency-free
// by design (no tree-sitter): it errs on the side of a few more, smaller chunks rather than missing a boundary.

import { languageOf, lex } from "./lexer.ts";
import { nameKey } from "./tokenize.ts";

/** One retrievable piece of a file. Line numbers are 1-based and inclusive. */
export interface Chunk {
  readonly path: string;
  readonly startLine: number;
  readonly endLine: number;
  /** The symbol (function/class/heading) this chunk starts at, or `null` for preamble / plain windows. */
  readonly symbol: string | null;
  readonly kind: "symbol" | "preamble" | "window" | "imports" | "block";
  /** The symbol this one is nested in (the class of a method), found by indentation, or absent. */
  readonly parent?: string | undefined;
  /** Last line of the whole symbol. Beyond `endLine` when this chunk is only its first piece: a long function, or a class, whose methods are chunks of their own. */
  readonly symbolEnd?: number;
  /** Set if `symbolEnd` is a guess: the definition may go on after it. */
  readonly unsure?: boolean;
  /** Functions defined inside this one (1-based lines). */
  readonly inner?: readonly { readonly symbol: string; readonly line: number; readonly end: number; readonly unsure?: boolean }[];
  /** The definitions that this piece lies in, the outermost first, at most `MOST_AROUND` of them; for a method of Go also its receiver. */
  readonly around?: readonly string[];
  readonly text: string;
}

/** Longest chunk, in lines, before it is split into windows. */
export const MAX_CHUNK_LINES = 80;
const PIECE_MIN = 15;
const PIECE_MAX = 45;
const WINDOW_LINES = 60;
const WINDOW_OVERLAP = 10;

/** Words that can stand before "(...) {" without being a method name. */
const NOT_A_METHOD = new Set(["if", "for", "while", "switch", "catch", "with", "do", "else", "try", "finally", "return", "function", "await", "new", "super", "typeof", "void", "yield", "throw", "case", "in", "of"]);
const method = (name: string | null): string | null => (name !== null && NOT_A_METHOD.has(name) ? null : name);

type SymbolFinder = (line: string) => string | null;

const first = (m: RegExpMatchArray | null, ...groups: number[]): string | null => {
  if (m === null) return null;
  for (const g of groups) if (m[g] !== undefined && m[g] !== "") return m[g];
  return null;
};

/** In Kotlin, Swift, Scala, PHP and Ruby a word says what is defined. Without one, "private val x by name(1)" defines x, and calls name. */
const KEYWORD = /\b(?:def|fun|func|function|init|subscript|constructor|class|interface|object|trait|struct|enum|actor)\b/;
const generic = (l: string): string | null =>
  first(l.match(/^\s*(?:(?:public|private|protected|internal|static|final|abstract|override|virtual|async|suspend)\s+)*(?:class|interface|struct|enum|object|trait)\s+(\w+)/), 1) ??
  first(l.match(/^\s*(?:(?:public|private|protected|internal|static|final|abstract|override|virtual|async)\s+)+[\w<>\[\],.?\s]+?\s+(\w+)\s*\([^)]*\)\s*(?:throws\s+[\w., ]+)?\s*\{?\s*$/), 1) ??
  first(l.match(/^\s*(?:def|fun|func|function|sub)\s+(\w+)/), 1);

const FINDERS: Readonly<Record<string, SymbolFinder>> = {
  js: (l) =>
    first(l.match(/^\s*(?:export\s+)?(?:default\s+)?(?:async\s+)?function\*?\s+(\w+)/), 1) ??
    first(l.match(/^\s*(?:export\s+)?(?:default\s+)?(?:abstract\s+)?class\s+(\w+)/), 1) ??
    first(l.match(/^\s*(?:export\s+)?(?:declare\s+)?(?:interface|type|enum|namespace)\s+(\w+)/), 1) ??
    first(l.match(/^\s*(?:export\s+)?(?:const|let|var)\s+(\w+)\s*(?::[^=]+)?=\s*(?:async\s*)?(?:\([^)]*\)|\w+)\s*(?::[^=]+)?=>/), 1) ??
    first(l.match(/^\s*(?:export\s+)?(?:const|let|var)\s+(\w+)\s*=\s*(?:async\s+)?function/), 1) ??
    first(l.match(/^\s*(?:[\w$]+\.)+([\w$]+)\s*=\s*(?:async\s+)?(?:function\b|\([^)]*\)\s*=>|\w+\s*=>)/), 1) ??
    first(l.match(/^\s*[\w$.]+\(.*[,(]\s*(?:async\s+)?function\*?\s+(\w+)\s*\([^)]*\)\s*\{\s*$/), 1) ??
    first(l.match(/^\s{2,}(?:(?:public|private|protected|static|async|override|readonly)\s+)+(\w+)\s*(?:<[^>]*>)?\(\s*$/), 1) ??
    method(first(l.match(/^\s{2,}(?:(?:public|private|protected|static|async|override|readonly|get|set)\s+)*(\w+)\s*\((?![^)]*\bfunction\b)[^)]*\)\s*(?::\s*[^{;]+)?\{\s*$/), 1)), // not "load(x, function (err) {", which is a call
  py: (l) => first(l.match(/^\s*(?:async\s+)?def\s+(\w+)/), 1) ?? first(l.match(/^\s*class\s+(\w+)/), 1),
  go: (l) => first(l.match(/^func\s+(?:\([^)]*\)\s*)?(\w+)/), 1) ?? first(l.match(/^type\s+(\w+)\s+(?:struct|interface)/), 1),
  rust: (l) => first(l.match(/^\s*(?:pub(?:\([^)]*\))?\s+)?(?:async\s+)?(?:unsafe\s+)?fn\s+(\w+)/), 1) ?? first(l.match(/^\s*(?:pub\s+)?(?:struct|enum|trait|impl)\s+(\w+)/), 1),
  elixir: (l) => {
    const name =
      first(l.match(/^\s*def(?:module|protocol|impl)\s+([A-Z_][\w.]*)/), 1) ??
      // not "def left <> right", which defines an operator
      first(l.match(/^\s*def(?:p|macro|macrop|guard|guardp|delegate)?\s+([a-z_]\w*[?!]?)(?=\(|\s*$|\s*,|\s+(?:do|when)\b)/), 1) ??
      first(l.match(/^\s*@(?:callback|macrocallback|type|typep|opaque)\s+([a-z_]\w*[?!]?)/), 1) ??
      first(l.match(/^\s*(defstruct|defexception)\b(?!\s*[:=])/), 1);
    return name === "unquote" ? null : name; // a name that is made at run time
  },
  generic,
  keyword: (l) => (KEYWORD.test(l) ? generic(l) : null),
  md: (l) => first(l.match(/^#{1,3}\s+(.+?)\s*#*\s*$/), 1),
};

const EXT_TO_FINDER: Readonly<Record<string, string>> = {
  ts: "js", tsx: "js", js: "js", jsx: "js", mjs: "js", cjs: "js", mts: "js", cts: "js",
  py: "py", go: "go", rs: "rust",
  java: "generic", cs: "generic", kt: "keyword", kts: "keyword", swift: "keyword", php: "keyword", rb: "keyword", scala: "keyword", c: "generic", h: "generic", cpp: "generic", hpp: "generic", cc: "generic",
  md: "md", markdown: "md", mdx: "md",
  ex: "elixir", exs: "elixir",
};

/** File extensions worth indexing. */
export const INDEXED_EXTENSIONS: ReadonlySet<string> = new Set([...Object.keys(EXT_TO_FINDER), "json", "yaml", "yml", "toml", "sql", "sh", "css", "scss", "html", "txt", "xml"]);

/** The extension of `path`, lowercase, without the dot ("" if none). */
export function extensionOf(path: string): string {
  const base = path.slice(path.lastIndexOf("/") + 1);
  const dot = base.lastIndexOf(".");
  return dot <= 0 ? "" : base.slice(dot + 1).toLowerCase();
}

function windows(path: string, lines: readonly string[], startLine: number, symbol: string | null, kind: Chunk["kind"]): Chunk[] {
  const out: Chunk[] = [];
  for (let i = 0; i < lines.length; i += WINDOW_LINES - WINDOW_OVERLAP) {
    const slice = lines.slice(i, i + WINDOW_LINES);
    if (slice.join("").trim() === "") continue;
    out.push({ path, startLine: startLine + i, endLine: startLine + i + slice.length - 1, symbol, kind: kind === "symbol" && i > 0 ? "window" : kind, text: slice.join("\n") });
    if (i + WINDOW_LINES >= lines.length) break;
  }
  return out;
}

/** A definition is recognised by the start of its line. The patterns can take time that grows faster than the line, most of all on spaces, so no more than this is read. */
const MAX_LINE = 500;
function head(line: string): string {
  const l = line.length > MAX_LINE ? line.slice(0, MAX_LINE) : line;
  return /\S\s{9}/.test(l) ? l.replace(/(\S)\s{2,}/g, "$1 ") : l;
}

/** The name that this line defines, if it does, by the rules of the file's language. */
export const definedOn = (path: string, line: string): string | null => {
  const f = EXT_TO_FINDER[extensionOf(path)];
  return f === undefined || f === "md" ? null : (FINDERS[f] as SymbolFinder)(head(line));
};

/**
 * The key under which a definition is found. An Elixir name is found by its last part and without "?" or "!", as a question writes it: "Shop.Cart" by "cart",
 * "%Shop.Cart{}" by "cart", "valid?" by "valid". The name itself is kept as it is written. `bare`: that part, not folded.
 */
export const bare = (path: string, name: string): string =>
  languageOf(path) === "elixir" ? name.replace(/^%|\{\}$/g, "").slice(name.replace(/^%|\{\}$/g, "").lastIndexOf(".") + 1).replace(/[?!]$/, "") : name;
export const keyOf = (path: string, name: string): string => nameKey(bare(path, name));

/** Is this a language whose functions and classes are recognised (so: code, not prose or data)? */
export const isCodeFile = (path: string): boolean => (EXT_TO_FINDER[extensionOf(path)] ?? "md") !== "md";

/**
 * Cuts a long symbol into consecutive pieces that do not overlap, each at the most natural place within reach: the line with the least indentation, after a
 * blank line if there is one, and as far on as possible.
 */
function pieces(path: string, lines: readonly string[], startLine: number, symbol: string | null, parent: string | undefined, symbolEnd: number, unsure: boolean): Chunk[] {
  const out: Chunk[] = [];
  let from = 0;
  while (from < lines.length) {
    let to = lines.length;
    if (lines.length - from > PIECE_MAX) {
      let best = Infinity;
      for (let i = from + PIECE_MIN; i <= from + PIECE_MAX && i < lines.length; i++) {
        const l = lines[i] as string;
        if (l.trim() === "" || /^\s*[)\]}]/.test(l)) continue;
        const cost = (/^\s*/.exec(l.replace(/\t/g, "    ")) as RegExpExecArray)[0].length - ((lines[i - 1] as string).trim() === "" ? 2 : 0);
        if (cost <= best) (best = cost), (to = i);
      }
      if (to === lines.length) to = from + PIECE_MAX;
    }
    let end = to;
    while (end > from + 1 && (lines[end - 1] as string).trim() === "") end--;
    out.push({ path, startLine: startLine + from, endLine: startLine + end - 1, symbol, kind: from === 0 ? "symbol" : "window", text: lines.slice(from, end).join("\n"), parent, ...(from === 0 ? { symbolEnd, ...(unsure ? { unsure } : {}) } : {}) });
    from = to;
  }
  return out;
}

/** `end`: the last line (0-based) of the whole definition. */
interface Start { line: number; def: number; end: number; unsure: boolean; symbol: string; parent?: string; inner?: { symbol: string; line: number; end: number; unsure: boolean }[] }
/** Definitions that hold other definitions. Their members are chunks of their own. */
const CONTAINER = /\b(?:class|interface|struct|enum|trait|impl|namespace|object|module)\b/;

const LEADING = /^\s*(?:\/\/|\/\*|\*|#(?!#{0,3}\s)|@\w|"""|\/\/\/|--)/;

/** HFY change: doc comments and decorators directly above a symbol belong to that symbol, so a chunk starts at them, not at the definition line (the labelled ranges include them). */
function attachLeadingComments(lines: readonly string[], starts: Start[], finderName: string, inside: ReadonlySet<number>): void {
  if (finderName === "md") return;
  for (let i = 0; i < starts.length; i++) {
    const s = starts[i] as Start;
    // In Elixir a definition can itself begin with "@": what stands above goes no further up than the end of the definition before
    const last = starts[i - 1];
    const floor = last === undefined ? 0 : finderName === "elixir" ? (last.end < s.def ? last.end : last.def) + 1 : last.line + 1;
    let l = s.line;
    if (l - 1 > floor && (lines[l - 1] as string).trim() === "" && /\*\/\s*$/.test(lines[l - 2] as string)) l -= 1; // "*/", one blank line, definition
    // Elixir writes the text of "@doc" above the function: its lines go with it, as far as the definition before does not hold them
    const text = (n: number): boolean => finderName === "elixir" && inside.has(n) && n > (starts[i - 1]?.def ?? -1);
    while (l > floor && s.line - l < MAX_CHUNK_LINES && (LEADING.test(lines[l - 1] as string) || text(l - 1))) l -= 1;
    // "@moduledoc" says what the module is, not what the function below it does
    for (let m = s.line - 1; finderName === "elixir" && m >= l; m--) {
      if (!/^\s*@moduledoc\b/.test(lines[m] as string)) continue;
      l = m + 1;
      while (l < s.line && inside.has(l)) l++;
      break;
    }
    while (finderName === "elixir" && l < s.line && inside.has(l)) l += 1; // the cap stopped in the middle of a text: a chunk does not start there
    s.line = l;
  }
}

const width = (l: string): number => (/^\s*/.exec(l) as RegExpExecArray)[0].length;

/**
 * Finds where the definition on a line ends. Comments and strings do not count, and nothing that stands inside an open bracket ends a definition, so text, comments
 * or labels at the left margin do not cut a function short. The end is the closing brace, or the last line before code that is not indented deeper.
 * `sure` is false where the end is a guess: the brackets do not match, or the last line cannot be the end of a definition ("class A extends B<", with no body).
 */
function endFinder(path: string, lines: readonly string[], code: readonly string[], inside: ReadonlySet<number>, limited: boolean): (def: number) => { end: number; sure: boolean } {
  // how many brackets are open at the start of each line; not used if the file as a whole does not balance (it is broken, or full of #if)
  const open: number[] = [0];
  let least = 0;
  for (const l of code) {
    let n = open[open.length - 1] as number;
    for (let i = 0; i < l.length; i++) {
      const c = l.charCodeAt(i);
      if (c === 40 || c === 91 || c === 123) n++;
      else if (c === 41 || c === 93 || c === 125) least = Math.min(least, --n);
    }
    open.push(n);
  }
  const balanced = least === 0 && open[open.length - 1] === 0;
  const lang = languageOf(path);
  const byIndent = lang === "py";
  const directives = lang === "c" || lang === "cs";
  const indents = lines.map(width);
  let steps = 10_000 + 200 * lines.length; // definitions inside definitions are read once for each level: no real file comes near this
  return (def) => {
    const own = indents[def] as number;
    const base = open[def] as number;
    let last = def;
    let lastCode = def;
    /** Ends at line `end` without a closing brace or "end" of its own. */
    const stop = (end: number): { end: number; sure: boolean } => {
      const l = (code[lastCode] as string).trimEnd();
      const first = code[def] as string;
      if (lang === "c" && lastCode === def && TYPE_IN_USE.test(first)) return { end, sure: !limited };
      let sure = !limited && open[lastCode + 1] === base;
      if (lang === "ruby") sure = false; // only its "end" ends it; "def x; end" on one line is seen to below
      else if (!byIndent) {
        if (/(?:[,([{<+*/|&?:.]|[^>]=|=>)$/.test(l)) sure = false;
        else if (lang !== "kotlin" && NEEDS_BODY.test(first) && !/[;}]$/.test(l)) sure = false;
      }
      return { end, sure };
    };
    if (lang === "ruby" && (open[def + 1] as number) === base && ONE_LINE.test(code[def] as string)) return { end: def, sure: !limited };
    const closed = (end: number): { end: number; sure: boolean } => ({ end, sure: !limited && open[end + 1] === base });
    for (let i = def + 1; i < lines.length; i++) {
      if (--steps < 0) return { end: last, sure: false };
      const c = code[i] as string;
      const line = lines[i] as string;
      const indent = indents[i] as number;
      if (balanced && (open[i] as number) < base) return stop(last);
      if (c.trim() === "") {
        // blank, a comment or text: part of the definition if it is indented like it, or if code of the definition follows
        if (inside.has(i) || (indent > own && line.trim() !== "")) last = i;
        continue;
      }
      const nested = inside.has(i) || (balanced && (open[i] as number) > base);
      if (!byIndent && lang !== "ruby" && balanced && nested && (open[i + 1] as number) === base && /^\s*\}/.test(c) && !(indent > own && GOES_ON.test(code[i + 1] ?? ""))) return closed(i);
      if (!nested && indent <= own) {
        if (/^\s*[)\]]/.test(c) || (!byIndent && /^\s*>/.test(c))) { // the end of a list of parameters or type parameters
          if (/^\s*>/.test(c)) last = i; // also "type A = B<", "  C", ">;", which ends here
          lastCode = i;
          continue;
        }
        if (directives && /^\s*#/.test(c)) continue; // "#pragma" and "#if" stand at the left margin wherever they are
        if (lang === "ruby" && indent === own && /^\s*(?:(?:rescue|ensure|else|elsif|when|in|then)\b|(?:private|protected|public)\s*$)/.test(c)) {
          last = lastCode = i;
          continue;
        }
        if (lang === "ruby" && /^\s*\}/.test(c)) { // closes a block or a hash, never a method
          last = lastCode = i;
          continue;
        }
        if (/^\s*(?:\}|end\b)/.test(c)) {
          if (/[({\[]\s*$/.test(c)) continue; // "} else {", "}): T {"
          return closed(i);
        }
        if (byIndent || !/^\s*(?:\{|(?:where|throws)\b)/.test(c)) return stop(last);
      }
      last = lastCode = i;
    }
    return stop(last);
  };
}

/** "do", "fn" and "end" as words of their own: not "do:", ":end", "x.end" or "end?". */
const ELIXIR_NESTS = /[([{]|[)\]}]|(?<![\p{L}\p{N}_.:@?&])(?:do|fn|end)(?![\p{L}\p{N}_?!]|:(?!:))/gu;
/** The line ends in the middle of an expression. */
const ELIXIR_OPEN = /(?:,|=|\||&&|\+\+|<>|::|->|<-|[+*\/]|\s-|\s[<>]=?|(?<![\w.])do:|(?<![\w.:])(?:and|or|not|in|when))$/;
/** The line goes on with the expression of the lines before. */
const ELIXIR_GOES_ON = /^\s*(?:(?:do|when|and|or)\b|\|>|\||::|&&|<>|\+\+|->)/;

/**
 * Where the Elixir definition on a line ends: at the "end" of its "do", or, for one with ", do:" or without a body ("@type", "defstruct", "defdelegate"), where its
 * expression ends. Brackets, "do", "fn" and "end" are counted in code only, so that none of them counts in a string, a sigil or a comment.
 */
function elixirEnds(lines: readonly string[], code: readonly string[], inside: ReadonlySet<number>, limited: boolean): (def: number) => { end: number; sure: boolean } {
  const n = lines.length;
  const before: number[] = [];
  const after: number[] = [];
  let depth = 0;
  for (let i = 0; i < n; i++) {
    before.push(depth);
    for (const [t] of (code[i] ?? "").matchAll(ELIXIR_NESTS)) depth += t === "(" || t === "[" || t === "{" || t === "do" || t === "fn" ? 1 : -1;
    after.push(depth);
  }
  // for each line the first line from it on after which no more is open than before it, or -1. From the end, with the lines that can still be the answer
  const closes: number[] = new Array<number>(n).fill(-1);
  const stack: number[] = [];
  for (let i = n - 1; i >= 0; i--) {
    while (stack.length > 0 && (after[stack[stack.length - 1] as number] as number) >= (after[i] as number)) stack.pop();
    stack.push(i);
    let lo = 0;
    let hi = stack.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if ((after[stack[mid] as number] as number) <= (before[i] as number)) lo = mid + 1;
      else hi = mid;
    }
    closes[i] = lo === 0 ? -1 : (stack[lo - 1] as number);
  }
  const indents = lines.map(width);
  const nextCode: number[] = new Array<number>(n + 1).fill(n);
  for (let i = n - 1; i >= 0; i--) nextCode[i] = (code[i] ?? "").trim() === "" && (inside.has(i) || /^\s*(?:#|$)/.test(lines[i] as string)) ? (nextCode[i + 1] as number) : i; // a line with nothing but a string is a value
  let steps = 10_000 + 20 * n;
  return (def) => {
    const own = indents[def] as number;
    let from = def;
    for (;;) {
      let end = closes[from] as number;
      if (end < 0) {
        // never closed: what is indented deeper
        let last = def;
        for (let i = def + 1; i < n && --steps >= 0; i++) {
          if ((lines[i] as string).trim() === "") continue;
          if ((indents[i] as number) <= own && !/^\s*end\b/.test(code[i] as string)) break;
          last = i;
        }
        return { end: last, sure: false };
      }
      while (end + 1 < n && inside.has(end + 1) && --steps >= 0) end++;
      const tail = (code[end] ?? "").trimEnd();
      const rest = (lines[end] as string).slice(tail.length).trim(); // a string or a sigil at the end of the line is a value
      const open = (rest === "" || rest.startsWith("#")) && !inside.has(end) && ELIXIR_OPEN.test(tail);
      const next = nextCode[end + 1] as number;
      if (next >= n || !(open || (indents[next] as number) > own || ELIXIR_GOES_ON.test(code[next] as string))) return { end, sure: !limited };
      if (--steps < 0) return { end, sure: false };
      from = next;
    }
  };
}

/** How many parameters the function that is defined on this line takes. */
function elixirArity(lines: readonly string[], code: readonly string[], def: number, name: string): number {
  const text = code.slice(def, def + 20).join("\n").slice(0, 2000);
  const raw = lines.slice(def, def + 20).join("\n").slice(0, 2000);
  const at = text.indexOf(name, /^\s*\S+\s*/.exec(text)?.[0].length ?? 0) + name.length; // behind "def": a function may be called "f"
  if (text[at] !== "(") return 0;
  let depth = 0;
  let commas = 0;
  for (let i = at; i < text.length; i++) {
    const c = text[i] as string;
    if ("([{".includes(c) || text.startsWith("<<", i)) depth++;
    else if (")]}".includes(c) || (text.startsWith(">>", i) && depth > 1)) {
      if (--depth === 0) return raw.slice(at + 1, i).trim() === "" ? 0 : commas + 1;
    } else if (c === "," && depth === 1) commas++;
    if (text.startsWith("<<", i) || text.startsWith(">>", i)) i++;
  }
  return commas + 1;
}

/**
 * Clauses of one function, the same name and number of parameters in the same module, are one definition if nothing but blank lines, comments and attributes
 * ("@doc", "@impl") stands between them.
 */
function joinClauses(lines: readonly string[], code: readonly string[], inside: ReadonlySet<number>, starts: readonly Start[]): Start[] {
  const out: Start[] = [];
  const last = new Map<string, Start>();
  for (const s of starts) {
    if (!/^\s*def(?:p|macro|macrop|guard|guardp)?\s/.test(lines[s.line] as string)) {
      out.push(s);
      continue;
    }
    const key = `${s.parent ?? ""} ${s.symbol}/${elixirArity(lines, code, s.line, s.symbol)}`;
    const had = last.get(key);
    let joins = had !== undefined && s.line > had.end;
    let attribute = false;
    for (let i = (had?.end ?? 0) + 1; joins && i < s.line; i++) {
      if ((code[i] as string).trim() === "" || inside.has(i)) continue;
      if (/^\s*@/.test(code[i] as string)) attribute = true;
      else joins = attribute && width(lines[i] as string) > width(lines[s.line] as string);
    }
    if (joins && had !== undefined) {
      had.end = s.end;
      had.unsure ||= s.unsure;
    } else {
      out.push(s);
      last.set(key, s);
    }
  }
  return out;
}

/** A line that goes on with the expression of the line before: ".join()", "? a", "&& b". */
const GOES_ON = /^\s*(?:\.[\w?]|\?\.|[?:]\s|&&|\|\||[+*]\s)/;
/** Ruby: "def x; 1; end" and "def x(a) = 1", but not "def x(a = 1)". */
const ONE_LINE = /[;)\s]end\s*$|^\s*def\s+[\w.]+[?!]?(?:\([^()]*(?:\([^()]*\)[^()]*)*\))?\s+=\s/;
/** C: "struct item *x," on a line of its own is one parameter, and does not go on. "struct item {" and "struct item" do. */
const TYPE_IN_USE = /^\s*(?:struct|enum|class)\s+\w+(?:\s*[*&]|\s+(?!final\b)\w)[^{]*$/;
/** Definitions that have a body, or end in ";". */
const NEEDS_BODY = /\b(?:class|interface|enum|trait|impl|namespace|function|fn|struct)\b/;

const BLOCK_LINES = 14;
const BLOCK_LEAST = 6;
/** A function longer than this is not taken for one: its pieces are cut like the head of a file. */
const LONG_FUNCTION = 400;
const MOST_AROUND = 8;
/** Lines that only bring in other code, and licence texts: they hold many words and answer nothing. */
const IMPORT = /^\s*(?:import\b|from\s+\S+\s+import|use\s|using\s|require\b|package\b|#include|alias\s|extern crate|mod \w+;|namespace\b|export \* from|\}\s*from\s|"[\w./-]+"$)|^\s*(?:\/\/|\*|\/\*|#(?!\[)).{0,120}(?:copyright|licen[sc]e|warranties)/i;

/**
 * What stands outside functions (heads of files, constants, settings) in blocks of at most 14 lines, cut at a blank line from the sixth line on, with imports and
 * licences apart: a setting is found by the few lines around it and not lost in a long head. Every piece gets the names of the definitions it lies in.
 */
function finer(path: string, lines: readonly string[], chunks: readonly Chunk[]): Chunk[] {
  type Span = { name: string; start: number; end: number };
  const spans: Span[] = chunks.flatMap((c) => [...(c.symbol !== null && c.kind === "symbol" ? [{ name: c.symbol, start: c.startLine, end: c.symbolEnd ?? c.endLine }] : []), ...(c.inner ?? []).map((n) => ({ name: n.symbol, start: n.line, end: n.end }))]);
  spans.sort((a, b) => a.start - b.start || b.end - a.end);
  const code = isCodeFile(path);
  const open: Span[] = [];
  let next = 0;
  const holding = (from: number, to: number): Span[] => {
    while (next < spans.length && (spans[next] as Span).start < from) open.push(spans[next++] as Span);
    while (open.length > 0 && (open[open.length - 1] as Span).end < from) open.pop();
    const out: Span[] = [];
    for (let i = open.length - 1; i >= 0 && i > open.length - 65 && out.length < MOST_AROUND; i--) if ((open[i] as Span).start < from && (open[i] as Span).end >= to) out.unshift(open[i] as Span);
    return out;
  };
  const out: Chunk[] = [];
  const put = (c: Chunk, held: readonly Span[]): void => {
    const names = [...new Set([...(c.parent === undefined ? [] : [c.parent]), ...held.map((h) => h.name)])].filter((n) => n !== c.symbol);
    out.push(names.length === 0 ? c : { ...c, around: names });
  };
  for (const c of [...chunks].sort((a, b) => a.startLine - b.startLine)) {
    const held = holding(c.startLine, c.endLine);
    const inFunction = held.some((h) => h.end - h.start < LONG_FUNCTION && !/^[A-Z]/.test(h.name));
    if (!code || c.symbol !== null || (inFunction && c.kind !== "preamble")) {
      put(c, held);
      continue;
    }
    let from = c.startLine;
    let imports: boolean | null = null;
    const flush = (to: number): void => {
      let [a, b] = [from, to];
      from = to + 1;
      while (a <= b && (lines[a - 1] as string).trim() === "") a++;
      while (b >= a && (lines[b - 1] as string).trim() === "") b--;
      if (a <= b) put({ path, startLine: a, endLine: b, symbol: null, kind: imports === true ? "imports" : "block", ...(c.parent === undefined ? {} : { parent: c.parent }), text: lines.slice(a - 1, b).join("\n") }, holding(a, b));
    };
    for (let n = from; n <= c.endLine; n++) {
      const l = lines[n - 1] as string;
      const blank = l.trim() === "";
      const is: boolean | null = blank ? imports : IMPORT.test(head(l));
      if (imports !== null && is !== imports && n > from) flush(n - 1);
      imports = is;
      if (n - from + 1 >= BLOCK_LINES || (blank && n - from + 1 >= BLOCK_LEAST)) {
        flush(n);
        imports = null;
      }
    }
    flush(c.endLine);
  }
  return out;
}

/** Chunks `content` (the file at repo-relative `path`). Pure. */
export function chunkFile(path: string, content: string): Chunk[] {
  const lines = content.split(/\r?\n/);
  return finer(path, lines, bySymbol(path, lines));
}

function bySymbol(path: string, given: readonly string[]): Chunk[] {
  const lines = [...given];
  while (lines.length > 0 && (lines[lines.length - 1] as string).trim() === "") lines.pop();
  if (lines.length === 0) return [];
  const finderName = EXT_TO_FINDER[extensionOf(path)];
  if (finderName === undefined) return windows(path, lines, 1, null, "window");
  const find = FINDERS[finderName] as SymbolFinder;
  const { code, inside, limited } = lex(path, lines.join("\n"));
  const codeLines = code.split("\n");
  const elixir = finderName === "elixir";
  const endOf = elixir ? elixirEnds(lines, codeLines, inside, limited) : endFinder(path, lines, codeLines, inside, limited);

  // Boundaries: every line where a symbol starts. Markdown headings and code symbols alike.
  let starts: Start[] = [];
  const open: { indent: number; symbol: string }[] = [];
  let inFence = false;
  lines.forEach((l, idx) => {
    if (finderName === "md" && /^\s*(```|~~~)/.test(l)) inFence = !inFence;
    if (inFence || inside.has(idx)) return; // text in a string or comment defines nothing
    let s = find(head(l));
    if (s === null) return;
    const indent = finderName === "md" ? (/^#+/.exec(l)?.[0].length ?? 0) : (/^\s*/.exec(l) as RegExpExecArray)[0].length;
    while (open.length > 0 && (open[open.length - 1] as { indent: number }).indent >= indent) open.pop();
    const parent = finderName === "go" ? /^func\s+\([^)]*?(\w+)(?:\[[^\]]*\])?\)/.exec(l)?.[1] : open[open.length - 1]?.symbol;
    if (elixir && (s === "defstruct" || s === "defexception") && parent !== undefined) s = `%${parent}{}`;
    const { end, sure } = finderName === "md" ? { end: idx, sure: true } : endOf(idx);
    starts.push({ line: idx, def: idx, end, unsure: !sure, symbol: s, ...(parent !== undefined ? { parent } : {}) });
    open.push({ indent, symbol: s });
  });
  if (starts.length === 0) return windows(path, lines, 1, null, "window");

  if (elixir) starts = joinClauses(lines, codeLines, inside, starts);

  // A function that fits in one chunk stays whole: functions defined inside it are listed as its inner symbols, not cut out of it.
  const all = starts;
  const starts2: Start[] = [];
  let whole = -1;
  for (const s of all) {
    const own = starts2[starts2.length - 1];
    if (s.line <= whole && own !== undefined) {
      (own.inner ??= []).push({ symbol: s.symbol, line: s.line, end: s.end, unsure: s.unsure });
      continue;
    }
    starts2.push(s);
    if (finderName === "md" || (elixir ? /^\s*def(?:module|protocol|impl)\b/ : CONTAINER).test(lines[s.line] as string)) continue;
    if (s.end - s.line < MAX_CHUNK_LINES) whole = s.end;
  }
  starts = starts2;
  attachLeadingComments(lines, starts, finderName, inside);
  const chunks: Chunk[] = [];
  const preamble = lines.slice(0, starts[0]?.line ?? 0);
  if (preamble.join("").trim() !== "") {
    if (preamble.length <= MAX_CHUNK_LINES) chunks.push({ path, startLine: 1, endLine: preamble.length, symbol: null, kind: "preamble", text: preamble.join("\n") });
    else chunks.push(...windows(path, preamble, 1, null, "preamble"));
  }
  starts.forEach((s, i) => {
    const limit = (starts[i + 1]?.line ?? lines.length) - 1;
    // Constants and statements after the end of a symbol become a chunk of their own. Definitions inside a longer one are chunks too, so its first piece stops there.
    const end = finderName === "md" ? limit : Math.min(s.end, limit);
    const rest = lines.slice(end + 1, limit + 1);
    const body = lines.slice(s.line, end + 1);
    while (body.length > 1 && (body[body.length - 1] as string).trim() === "") body.pop();
    const symbolEnd = Math.max(s.line + body.length, finderName === "md" ? 0 : s.end + 1);
    if (body.length <= MAX_CHUNK_LINES) {
      chunks.push({ path, startLine: s.line + 1, endLine: s.line + body.length, symbolEnd, symbol: s.symbol, kind: "symbol", text: body.join("\n"), parent: s.parent, ...(s.unsure ? { unsure: true } : {}), inner: (s.inner ?? []).map((x) => ({ symbol: x.symbol, line: x.line + 1, end: x.end + 1, ...(x.unsure ? { unsure: true } : {}) })) });
    } else {
      chunks.push(...pieces(path, body, s.line + 1, s.symbol, s.parent, symbolEnd, s.unsure));
    }
    if (rest.some((l) => /[\p{L}\p{N}]/u.test(l))) {
      const skip = rest.findIndex((l) => l.trim() !== "");
      while ((rest[rest.length - 1] as string).trim() === "") rest.pop();
      chunks.push(...windows(path, rest.slice(skip), end + 2 + skip, null, "window").map((c) => ({ ...c, parent: /^\s/.test(lines[s.def] as string) ? s.parent : undefined })));
    }
  });
  return chunks;
}
