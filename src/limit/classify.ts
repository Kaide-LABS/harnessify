// What a path is (SPEC.md 5.2) and which lines are comments (5.5). Nothing here trusts what a file says about itself.

import type { Change } from "./tree.ts";

export const CLASSES = ["code", "test", "docs", "config", "data", "generated", "vendored", "lock", "uncounted"] as const;
export type Class = (typeof CLASSES)[number];

const VENDORED = /(^|\/)(node_modules|vendor|third_party|\.?venv|site-packages)\//;
/** The folder of other people's code a path lies in, if any. */
export const vendoredIn = (path: string): string | null => {
  const m = VENDORED.exec(path);
  return m === null ? null : path.slice(0, m.index + m[0].length);
};
/** Folders and names by which test runners find tests, in the languages of 5.5 and a few more. */
const TEST = [
  String.raw`(^|\/)(tests?|__tests__|specs?|e2e|([^\/]+\.)?Tests|src\/[a-z][A-Za-z0-9]*Test)\/`,
  String.raw`(^|[-_.\/])(unit)?tests?\.[A-Za-z0-9]+$`, // test.ts, tests.py, a.test.ts, a_test.go, a-test.js, a_unittest.cc
  String.raw`(^|\/)test[-_][^\/]+\.[A-Za-z0-9]+$|(^|\/)conftest\.py$`,
  String.raw`\.(spec|test-d)\.[A-Za-z0-9]+$|(^|\/)spec\.rb$|[-_]spec\.(rb|lua|cr|sh|[cm]?[jt]sx?)$`,
  String.raw`Test(s|Case)?\.(java|kt|cs|swift|scala|groovy|php|pm|ps1)$|(Spec|Suite)\.(scala|groovy)$|\.(bats|t|cy\.[jt]sx?)$`,
].join("|");
const LOCK = /(^|\/)(package-lock\.json|npm-shrinkwrap\.json|yarn\.lock|pnpm-lock\.yaml|bun\.lockb?|Cargo\.lock|poetry\.lock|uv\.lock|Pipfile\.lock|go\.sum|Gemfile\.lock|composer\.lock|go\.work\.sum)$/;
const GENERATED = /\.min\.(js|css)$|\.map$|\.snap$|\.pb\.go$|_pb2(_grpc)?\.py$|\.generated\.[A-Za-z0-9]+$|(^|\/)(generated|__generated__|__snapshots__)\//;
const BY_NAME: readonly (readonly [Class, RegExp])[] = [
  ["docs", /(?<!(^|\/)CMakeLists(?=\.txt$))\.(md|mdx|rst|txt|adoc)$|(^|\/)(LICENSE|NOTICE|COPYING|CHANGELOG|AUTHORS)[^\/.]*$/i],
  ["test", new RegExp(TEST)],
  ["data", /\.(csv|tsv|jsonl|ndjson|svg|ipynb|xml)$|(^|\/)(fixtures?|testdata)\//],
  ["config", /\.(json|ya?ml|toml|ini|cfg|conf|properties|plist|env)$|(^|\/)(Dockerfile|Makefile|\.[^\/]+rc|\.gitignore|\.gitattributes|\.editorconfig)$|(^|\/)(go\.mod|go\.work|\.gitmodules|Pipfile|requirements[^\/]*\.in)$/],
];

export interface PathFacts {
  /** The path was there before the change. A new file in a generated-looking place is code. */
  readonly existed?: boolean;
  /** The agent wrote this file itself: never vendored, lock or generated. */
  readonly written?: boolean;
  readonly counted?: readonly string[];
  readonly uncounted?: readonly string[];
  readonly generated?: readonly string[];
}

const under = (path: string, entries: readonly string[] = []): boolean => entries.some((e) => path === e || path.startsWith(e.endsWith("/") ? e : `${e}/`));

/** The class of a root-relative path with `/` separators. First match wins. */
export function classOf(path: string, facts: PathFacts = {}): Class {
  if (under(path, facts.counted)) return "code";
  if (under(path, facts.uncounted)) return "uncounted";
  if (facts.written !== true) {
    if (VENDORED.test(path)) return "vendored";
    if (LOCK.test(path)) return "lock";
    if (GENERATED.test(path) && (facts.existed === true || under(path, facts.generated))) return "generated";
  }
  return BY_NAME.find(([, re]) => re.test(path))?.[0] ?? "code";
}

/** Files that hold pictures, fonts, sound or packed archives. Any other binary file of class `code` is worth a note. */
export const MEDIA = /\.(png|jpe?g|gif|webp|avif|bmp|ico|icns|woff2?|ttf|otf|eot|pdf|mp[34]|webm|ogg|wav|zip|t?gz|bz2|xz)$/i;

/** Larger files are binary, whatever they hold. */
export const MAX_TEXT_BYTES = 5_000_000;
export const isBinary = (bytes: Uint8Array): boolean => bytes.length > MAX_TEXT_BYTES || bytes.subarray(0, 8000).includes(0);

/** Bytes text does not hold: control characters other than tab, line ends, form feed and escape, and what is no UTF-8. */
const ODD = /[\x01-\x08\x0e-\x1a\x1c-\x1f\x7f\ufffd]/g;
/** At most one such character in twenty. */
const readsAsText = (s: string): boolean => s.length > 0 && (s.match(ODD)?.length ?? 0) * 20 <= s.length;
/** What a binary file says with its zero bytes left out, if that is text: a source file with a zero byte put in it, or saved as UTF-16. Else null. */
export function textBehindZeros(bytes: Uint8Array): string | null {
  if (bytes.length > MAX_TEXT_BYTES) return null;
  const marked = (bytes[0] === 0xff && bytes[1] === 0xfe) || (bytes[0] === 0xfe && bytes[1] === 0xff); // UTF-16
  const read = (part: Uint8Array): string => Buffer.from(part.filter((b) => b !== 0)).toString("utf8");
  const body = bytes.subarray(marked ? 2 : 0);
  if (!readsAsText(read(body.subarray(0, 8000)))) return null; // most binary files end here, unread
  const text = read(body);
  return readsAsText(text) ? text : null;
}

const C_LIKE = /\.(ts|tsx|js|jsx|mjs|cjs|mts|cts|java|kt|kts|swift|c|h|cc|cpp|hpp|cs|go|rs|scala|php|css|scss|less|dart|zig|proto)$/;
const PYTHON = /\.pyi?$/;
// A string, or the start of a comment. A quote left open takes the rest of the line, so each pattern reads a line once.
const QUOTES = String.raw`"(?:\\.|[^"\\])*"?|'(?:\\.|[^'\\])*'?|\x60(?:\\.|[^\x60\\])*\x60?`;
const scan = (markers: string, quotes = QUOTES): RegExp => new RegExp(`${quotes}|(${markers})`, "g");
const HASH = scan("#");
/** In Rust `'a` is a lifetime, and in a page an apostrophe is a letter: there only a closed pair is a string. */
const RUST = scan(String.raw`\/\/|\/\*`, String.raw`"(?:\\.|[^"\\])*"?|'(?:\\.|[^'\\])'`);
/** For a file of no known family any usual comment sign will do. */
const ANY = scan(String.raw`<!--|\/\/|\/\*|#|--|;`);

interface Family { readonly files: RegExp; readonly line?: string; readonly blocks: readonly (readonly [string, string])[]; readonly token: RegExp }
const FAMILIES: readonly Family[] = [
  { files: C_LIKE, line: "//", blocks: [["/*", "*/"]], token: scan(String.raw`\/\/|\/\*`) },
  { files: PYTHON, line: "#", blocks: [['"""', '"""'], ["'''", "'''"]], token: HASH },
  { files: /\.(rb|sh|bash|zsh|pl|r|ex|exs|ya?ml|toml|tf|ps1)$|(^|\/)(Dockerfile|Makefile|CMakeLists\.txt)$/, line: "#", blocks: [], token: HASH },
  { files: /\.(sql|lua|hs|elm)$/, line: "--", blocks: [], token: scan("--") },
  { files: /\.(html|htm|vue|svelte|xml)$/, blocks: [["<!--", "-->"]], token: scan(String.raw`<!--|\/\/|\/\*`, String.raw`"[^"]*"|'[^']*'`) },
];
const familyOf = (path: string): Family | undefined => FAMILIES.find((f) => f.files.test(path));
export const isCLike = (path: string): boolean => C_LIKE.test(path);
export const isSource = (path: string): boolean => familyOf(path) !== undefined;

/** Python only: the triple quote that a line of code leaves open, if any. Without it, the end of a long string would read as the start of a comment. */
const PY_TOKEN = /"""|'''|"(?:\\.|[^"\\])*"?|'(?:\\.|[^'\\])*'?|#.*/g;
function leftOpen(line: string): string | null {
  let open: string | null = null;
  for (let at = 0; at < line.length; ) {
    if (open !== null) {
      const end = line.indexOf(open, at);
      if (end < 0) return open;
      at = end + 3;
      open = null;
      continue;
    }
    PY_TOKEN.lastIndex = at;
    const t = PY_TOKEN.exec(line)?.[0];
    if (t === undefined) return null;
    at = PY_TOKEN.lastIndex;
    if (t === '"""' || t === "'''") open = t;
  }
  return open;
}

/** Where the strings and the comment of a line of code are. */
export function lineParts(path: string, line: string): { strings: readonly (readonly [number, number])[]; comment: string } {
  const token = path.endsWith(".rs") ? RUST : (familyOf(path)?.token ?? ANY);
  const strings: (readonly [number, number])[] = [];
  token.lastIndex = 0;
  for (let t = token.exec(line); t !== null; t = token.exec(line)) {
    if (t[1] !== undefined) return { strings, comment: line.slice(t.index) };
    strings.push([t.index, token.lastIndex]);
  }
  return { strings, comment: "" };
}

/** For each line of a file: is the whole line comment? Code on the same line, before or after, makes it code. */
export function commentLines(path: string, lines: readonly string[]): boolean[] {
  const family = familyOf(path);
  if (family === undefined) return lines.map(() => false);
  const python = family.files === PYTHON;
  let close: string | null = null;
  let inString = false; // the open block is a string that began after code on its line, so its lines are code
  return lines.map((raw, i) => {
    let rest = raw.trim();
    if (rest === "" && close === null) return false;
    if (i === 0 && rest.startsWith("#!")) return false;
    for (;;) {
      if (close !== null) {
        const end = rest.indexOf(close);
        if (end < 0) return !inString;
        rest = rest.slice(end + close.length).trimStart();
        close = null;
        if (rest === "" && !inString) return true;
      }
      if (!inString) {
        if (family.line !== undefined && rest.startsWith(family.line)) return true;
        const block = family.blocks.find(([open]) => rest.startsWith(open));
        if (block !== undefined) {
          rest = rest.slice(block[0].length);
          close = block[1];
          continue;
        }
      }
      // Code. In Python it may open a string that runs on.
      close = python ? leftOpen(rest) : null;
      inString = close !== null;
      return false;
    }
  });
}

/** One line of a file. `key` is its text without the spaces: what lines are compared by. */
export interface Row { readonly path: string; readonly n: number; readonly text: string; readonly key: string; readonly comment: boolean }
export function rows(f: Change, side: "old" | "now"): Row[] {
  const lines = f[side]?.text?.split("\n") ?? [];
  const comment = commentLines(f.path, lines);
  return lines.map((text, i) => ({ path: f.path, n: i + 1, text, key: text.replace(/\s+/g, ""), comment: comment[i] as boolean }));
}
