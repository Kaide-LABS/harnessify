// Reused from KStack src/code-index/chunker.ts (regex symbol chunker).
// Chunking: split a source file into retrievable pieces, by SYMBOL (function / class / method / type / heading)
// where the language is recognised, else into overlapping line windows. Heuristic, regex-based and dependency-free
// by design (no tree-sitter): it errs on the side of a few more, smaller chunks rather than missing a boundary.

import { languageOf, lex } from "./lexer.ts";

/** One retrievable piece of a file. Line numbers are 1-based and inclusive. */
export interface Chunk {
  readonly path: string;
  readonly startLine: number;
  readonly endLine: number;
  /** The symbol (function/class/heading) this chunk starts at, or `null` for preamble / plain windows. */
  readonly symbol: string | null;
  readonly kind: "symbol" | "preamble" | "window";
  /** The symbol this one is nested in (the class of a method), found by indentation, or absent. */
  readonly parent?: string | undefined;
  /** Last line of the whole symbol. Beyond `endLine` when this chunk is only its first piece: a long function, or a class, whose methods are chunks of their own. */
  readonly symbolEnd?: number;
  /** Set if `symbolEnd` is a guess: the definition may go on after it. */
  readonly unsure?: boolean;
  /** Functions defined inside this one (1-based lines). */
  readonly inner?: readonly { readonly symbol: string; readonly line: number; readonly end: number; readonly unsure?: boolean }[];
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
  generic,
  keyword: (l) => (KEYWORD.test(l) ? generic(l) : null),
  md: (l) => first(l.match(/^#{1,3}\s+(.+?)\s*#*\s*$/), 1),
};

const EXT_TO_FINDER: Readonly<Record<string, string>> = {
  ts: "js", tsx: "js", js: "js", jsx: "js", mjs: "js", cjs: "js", mts: "js", cts: "js",
  py: "py", go: "go", rs: "rust",
  java: "generic", cs: "generic", kt: "keyword", kts: "keyword", swift: "keyword", php: "keyword", rb: "keyword", scala: "keyword", c: "generic", h: "generic", cpp: "generic", hpp: "generic", cc: "generic",
  md: "md", markdown: "md", mdx: "md",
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
function attachLeadingComments(lines: readonly string[], starts: { line: number; symbol: string }[], finderName: string): void {
  if (finderName === "md") return;
  for (let i = 0; i < starts.length; i++) {
    const s = starts[i] as { line: number; symbol: string };
    const floor = i === 0 ? 0 : (starts[i - 1] as { line: number }).line + 1;
    let l = s.line;
    if (l - 1 > floor && (lines[l - 1] as string).trim() === "" && /\*\/\s*$/.test(lines[l - 2] as string)) l -= 1; // "*/", one blank line, definition
    while (l > floor && s.line - l < MAX_CHUNK_LINES && LEADING.test(lines[l - 1] as string)) l -= 1;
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

/** A line that goes on with the expression of the line before: ".join()", "? a", "&& b". */
const GOES_ON = /^\s*(?:\.[\w?]|\?\.|[?:]\s|&&|\|\||[+*]\s)/;
/** Ruby: "def x; 1; end" and "def x(a) = 1", but not "def x(a = 1)". */
const ONE_LINE = /[;)\s]end\s*$|^\s*def\s+[\w.]+[?!]?(?:\([^()]*(?:\([^()]*\)[^()]*)*\))?\s+=\s/;
/** C: "struct item *x," on a line of its own is one parameter, and does not go on. "struct item {" and "struct item" do. */
const TYPE_IN_USE = /^\s*(?:struct|enum|class)\s+\w+(?:\s*[*&]|\s+(?!final\b)\w)[^{]*$/;
/** Definitions that have a body, or end in ";". */
const NEEDS_BODY = /\b(?:class|interface|enum|trait|impl|namespace|function|fn|struct)\b/;

/** Chunks `content` (the file at repo-relative `path`). Pure. */
export function chunkFile(path: string, content: string): Chunk[] {
  const lines = content.split(/\r?\n/);
  while (lines.length > 0 && (lines[lines.length - 1] as string).trim() === "") lines.pop();
  if (lines.length === 0) return [];
  const finderName = EXT_TO_FINDER[extensionOf(path)];
  if (finderName === undefined) return windows(path, lines, 1, null, "window");
  const find = FINDERS[finderName] as SymbolFinder;
  const { code, inside, limited } = lex(path, lines.join("\n"));
  const endOf = endFinder(path, lines, code.split("\n"), inside, limited);

  // Boundaries: every line where a symbol starts. Markdown headings and code symbols alike.
  let starts: Start[] = [];
  const open: { indent: number; symbol: string }[] = [];
  let inFence = false;
  lines.forEach((l, idx) => {
    if (finderName === "md" && /^\s*(```|~~~)/.test(l)) inFence = !inFence;
    if (inFence || inside.has(idx)) return; // text in a string or comment defines nothing
    const s = find(head(l));
    if (s === null) return;
    const indent = finderName === "md" ? (/^#+/.exec(l)?.[0].length ?? 0) : (/^\s*/.exec(l) as RegExpExecArray)[0].length;
    while (open.length > 0 && (open[open.length - 1] as { indent: number }).indent >= indent) open.pop();
    const parent = finderName === "go" ? /^func\s+\([^)]*?(\w+)(?:\[[^\]]*\])?\)/.exec(l)?.[1] : open[open.length - 1]?.symbol;
    const { end, sure } = finderName === "md" ? { end: idx, sure: true } : endOf(idx);
    starts.push({ line: idx, def: idx, end, unsure: !sure, symbol: s, ...(parent !== undefined ? { parent } : {}) });
    open.push({ indent, symbol: s });
  });
  if (starts.length === 0) return windows(path, lines, 1, null, "window");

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
    if (finderName === "md" || CONTAINER.test(lines[s.line] as string)) continue;
    if (s.end - s.line < MAX_CHUNK_LINES) whole = s.end;
  }
  starts = starts2;
  attachLeadingComments(lines, starts, finderName);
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
