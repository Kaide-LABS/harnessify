// "What calls X?": reads every indexed code file that holds the name and sorts the places where it occurs.
//   call     X(...), X<T>(...), X?.(...), X!(...), @X, <X ...> in JSX
//   value    X handed over without being called: map(X), { onSave: X }, return X; for compound names any other mention (a type, a re-export)
//   import   import, require, use
// Strings, comments and the definitions of X do not count. Calls inside X itself and in tests are counted, not listed. What was not read is reported.
//
// Telling code from text is done by a scanner that can be wrong, and in many languages a call needs no brackets. So that no language and no form has to be known,
// "none found" does not rest on any of this: it is said only if the name, as a word in the plain text (words.ts), stands in one place, and if every file of the project was
// looked at. It says that nothing was found outside that place, and shows its line, so it is true whatever the line is. What git ignores, packed files and names that look like
// secrets are not looked at, and the same sentence says so. In every other case the answer is "no certain call", with the places where the name stands, the likeliest first.

import { definedOn, isCodeFile, keyOf } from "./chunker.ts";
import { guardLines } from "./guard.ts";
import type { HfyIndex } from "./index.ts";
import { languageOf } from "./lexer.ts";
import type { TextKind } from "./lexer.ts";
import { isKeyword, tokenize } from "./tokenize.ts";
import { UNCLEAR, asWritten, columnOf, elsewhere, filesWith, inAnotherWay, linesWith, otherSpellings, spelling } from "./words.ts";
import type { Scope, Spelling } from "./words.ts";

export interface Place { readonly path: string; readonly line: number }

/** What a place that is not counted as a call was taken for. */
export type Taken = "inserted" | "declaration" | "code" | "string" | "regex" | "page" | "other" | "comment" | "builtin";
/** `other`: the name is written in another way there, such as "target-fn" for targetFn. */
export interface Mention extends Place { readonly as: Taken; readonly test: boolean; readonly other?: boolean }
/** A place that looks like a call: "X(", "<X" or "$X". */
export interface Doubt extends Mention { readonly form: string }

/** `open`: the language allows calls without brackets. `where`: in a test, or inside a definition of the name. */
export interface Loose extends Place { readonly open: boolean; readonly where: "test" | "own" | "" }

/** A file as the lookup needs it. */
export interface CodeFile {
  readonly text: string;
  readonly lines: readonly string[];
  /** The lines with comments and strings blanked out. */
  readonly code: readonly string[];
  /** The scanner gave up: comments and strings are not told apart from code. */
  readonly limited: boolean;
  /** What stands at a place that is blank in `code`. */
  kindAt(line: number, column: number): TextKind | null;
}

export interface Callers {
  /** The name as the question writes it. */
  readonly name: string;
  /** Every call that is neither in a test (unless the question asks for tests) nor inside a definition of the name itself. */
  readonly calls: readonly Place[];
  readonly values: readonly Place[];
  readonly imports: readonly Place[];
  /** Places with "X(" that are not counted as calls, the most likely ones first. Definitions of X that are certain are in `definitions`. */
  readonly doubts: readonly Doubt[];
  readonly definitions: readonly Place[];
  /** Files that the scanner gave up on, so calls in them may stand in comments or strings. */
  readonly plainFiles: readonly string[];
  /** In code, but in no form listed above. */
  readonly unclear: readonly Place[];
  /** Every place in code, tests and own definition included, where the name stands without brackets and is neither defined nor imported. */
  readonly loose: readonly Loose[];
  /** Set only if there is no call: the places in the plain text that are in no other list. `more`: there are others. */
  readonly mentions: readonly Mention[];
  readonly more: boolean;
  /** Files that the index finds by the name and whose text was not searched, because there are too many. */
  readonly textsUnread: number;
  /** Every file was asked for the name. If not, only those were that the index finds by it. */
  readonly everywhere: boolean;
  /** The name was seen in one place, and in no other list there is another one. */
  readonly once: boolean;
  /** What was not looked at, or is not clear, so that the name may stand there. */
  readonly unseen: readonly string[];
  /** What else was not looked at, as sentences: packed files, what git ignores. Set if `everywhere`. */
  readonly not: readonly string[];
  /** The one place where the name stands, its line, and what was looked at. Set only if that is every file but those that `scope` names: "none found". */
  readonly only: (Place & { readonly text: string; readonly scope: Scope }) | null;
  /** The scanner of the index has recorded a definition of the name. */
  readonly recorded: boolean;
  /** Calls inside a definition of the same name: recursion, or a wrapper around another function of that name. */
  readonly own: readonly Place[];
  /** Calls in tests. Only looked for if there are no others; until then `testFiles` are unread. */
  readonly testCalls: readonly Place[];
  /** Test files that hold the name and were not read. */
  readonly testFilesUnread: number;
  /** Code files that hold the name and were not read, tests aside, and how many were read, with and without tests. */
  readonly filesUnread: number;
  readonly filesRead: number;
  readonly allRead: number;
  /** The name is a single word, which other things in the code may share. */
  readonly oneWord: boolean;
  /** The name consists of words too common to be indexed: only "X(" could be looked up. */
  readonly onlyCallForm: boolean;
  /** The name is also a keyword of some language and too common a word, so neither "X(" nor "X" was indexed. */
  readonly notIndexed: boolean;
}

/** Most files read for one name: a bound on time, and never a silent one. */
export const MAX_FILES = 3000;

/** "JSON.stringify(" does not call the repository's own stringify. */
const BUILT_IN = /\b(?:JSON|Math|Object|Array|Number|String|Promise|Reflect|Symbol|Date|console)\.$/;
/** The words of each language after which a name is being defined. Not after a dot: "node.type foo(x)" calls foo. */
const defines = (words: string, between = ""): RegExp => new RegExp(`(?<![.\\w$@:])(?:${words})\\s+${between}$`);
const DEFINES: Readonly<Record<string, RegExp>> = {
  js: defines("function\\*?|class|interface|type|enum|namespace"),
  py: defines("def|class|type"),
  go: defines("func|type", "(?:\\([^)]*\\)\\s*)?"),
  rust: defines("fn|struct|enum|trait|type|union|mod|macro_rules!"),
  java: defines("class|interface|enum|record"),
  cs: defines("class|interface|enum|struct|record"),
  c: defines("class|struct|enum|union|#\\s*define"),
  kotlin: new RegExp(`${defines("def|class|interface|object|trait|type|typealias|enum").source}|${defines("fun", "(?:<[^()]*>\\s*)?(?:[\\w<>?,.* ]+\\.)?").source}`), // and Scala: "fun <T> List<T>.name("
  swift: defines("func|class|struct|enum|protocol|actor|extension|typealias"),
  php: defines("function|class|interface|trait|enum|const", "&?"),
  ruby: defines("def|class|module", "(?:[\\w:]+(?:\\.|::))?"),
  elixir: defines("def|defp|defmacro|defmacrop|defguard|defguardp|defdelegate|defmodule|defprotocol|defimpl|@callback|@macrocallback|@type|@typep|@opaque", "(?:\\w+\\.)*"),
};
/** Elixir: "@spec name(...)" says what a function takes, and calls nothing. */
const SPEC = /^\s*@spec\s+$/;
/** Elixir: "&name/1" and "&Module.name/1" hand a function on to be called. */
const CAPTURE_BEFORE = /&\s*(?:\w+\.)*$/;
const CAPTURE_AFTER = /^[?!]?\/\d/;
/** Modules that come with Elixir: "Map.get(" does not call the repository's own get. */
const ELIXIR_BUILT_IN = /(?<![\w.])(?:Access|Agent|Enum|File|Float|IO|Integer|JSON|Kernel|Keyword|List|Map|MapSet|Path|Process|Regex|Stream|String|System|Task|Tuple)\.$/;
/** C, C++, Java, C#: "int foo(" declares foo, "return foo(" calls it. */
const TYPED = new Set(["c", "cs", "java"]);
const TYPE_BEFORE = /^\s*(?:[\w:<>,[\]?.@]+[\s*&]+)+$/;
const NOT_A_TYPE = /\b(?:return|else|throw|new|case|await|yield|in|do|goto|co_return|co_await|co_yield|and|or|not|is|as|sizeof|delete|emit|select|where|orderby|by|on|equals|when|if|while)\b/;
/** The line before ends in the middle of an expression. */
const GOES_ON = /(?:[-+*\/%&|^<=!?([,.]|\b(?:return|throw|case|in|and|or|not|is|as|when|where|select|await|yield))\s*$/;

/**
 * Do the words before a name make it a declaration ("static int foo(") and not a call in an expression ("ok && foo(", "n * foo(", "? foo(")? They must be types
 * from the first to the last, and must begin a statement: the same words after a line that ends in "+" are operands.
 */
function isDeclaration(before: string, previous: () => string): boolean {
  if (!TYPE_BEFORE.test(before) || NOT_A_TYPE.test(before) || before.includes("&&")) return false;
  let angle = 0;
  for (const w of before.trim().split(/\s+/)) {
    if (/^(?:[?:>.,]|<(?!\w))/.test(w) && angle === 0) return false; // "? foo(", "a < foo("
    if (/[^:]:$/.test(w) && !/^(?:public|private|protected):$/.test(w)) return false; // "default: foo("
    for (const c of w) {
      if (c === "<") angle++;
      else if (c === ">") angle--;
      else if (c === "," && angle === 0) return false;
      if (angle < 0) return false;
    }
  }
  return angle === 0 && !GOES_ON.test(previous());
}
/** Lines that import. What a line hands to a function is not imported: "require path_of" in Ruby, "require(path_of)" in JavaScript. */
const IMPORTS: Readonly<Record<string, RegExp>> = {
  js: /^\s*import\b(?!\s*[(.])/, py: /^\s*(?:import\b|from\b.*\bimport\b)/, go: /^\s*(?:import|package)\b/, rust: /^\s*use\s/, java: /^\s*(?:import|package)\b/, kotlin: /^\s*(?:import|package)\b/,
  swift: /^\s*import\b/, elixir: /^\s*(?:import|alias|require|use)\b(?!\s*[(.:])/, cs: /^\s*using\s+(?:static\s+)?(?:\w+\s*=\s*)?[\w.<>,\s]+;/, c: /^\s*(?:#\s*include|using\s)/, php: /^\s*use\s+(?!\()/, ruby: /^(?!)/,
};
const REQUIRE = /^\s*(?:const|let|var)\b[^=]*=\s*require\b/;
/** Words after which a variable or, in Ruby, an attribute is declared. In a language that needs no brackets, any other place in code can be a call. */
const DECLARES = /(?<![.\w$])(?:const|let|var|val|static|final|mut|readonly)\s+(?:[\w<>,.?[\]]+\s+)?$|^\s*attr_(?:reader|writer|accessor)\b[\s\w:,]*$/;
const VALUE_BEFORE = /(?:[(,=[{?|&:]|=>|\b(?:return|yield|default|go|defer))\s*(?:\*|&)?(?:[\w$]+\s*(?:\.|::)\s*)*$/;
const VALUE_AFTER = /^\s*(?:[),;\]}?]|$|\|\||&&)/;

/** Does `s`, which starts at a "<" or "[", hold type arguments followed by "("? */
function typeArgsThenCall(s: string, lang: string): boolean {
  let depth = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i] as string;
    if ("<[({".includes(c)) depth++;
    else if (">])}".includes(c)) {
      if (c === ">" && (s[i - 1] === "=" || s[i - 1] === "-")) continue; // "=>", "->"
      if (--depth === 0) return /^\s?\(/.test(s.slice(i + 1));
    } else if (c === "*") {
      // a pointer, or "any type" in Kotlin, stands beside a bracket or a comma; a product stands between two values. In Go "[a*b](" is rare enough
      if (lang !== "go" && !/[<([,&*]\s*$/.test(s.slice(Math.max(0, i - 20), i)) && !/^\s*(?:const\s*)?[>,)&*]/.test(s.slice(i + 1, i + 20))) return false;
    } else if (c === ";" ? depth < 2 : !/[\w\s,.|&?:'"=$-]/.test(c)) return false; // "{ a: string; b: number }", "[u8; 4]"
  }
  return false;
}

/** After a declaration: does its body follow the parameters? Then it is a definition for certain. `after` starts at the bracket. */
function bodyFollows(after: string): boolean {
  let depth = 0;
  for (let i = after.indexOf("("); i >= 0 && i < after.length; i++) {
    if (after[i] === "(") depth++;
    else if (after[i] === ")" && --depth === 0) return /^\s*(?:(?:const|override|noexcept|final|throws\s+[\w.,\s]+?)\s*)*\{/.test(after.slice(i + 1, i + 200));
  }
  return false;
}

function isCall(after: string, lang: string): boolean {
  if (/^(?:\?\.|!)?\s?\(/.test(after) || ((lang === "ruby" || lang === "elixir") && /^\?\(/.test(after))) return true; // in Ruby and Elixir "?" can end a name: "empty?(x)"
  if (lang === "elixir") return false; // no type arguments: "a <> (b)" is no call
  const args = /^(?:::|\?\.)?(?=<)/.exec(after);
  if (args !== null) return lang !== "py" && lang !== "go" && lang !== "ruby" && typeArgsThenCall(after.slice(args[0].length, 400), lang);
  return after.startsWith("[") && (lang === "go" || lang === "py" || lang === "kotlin") && typeArgsThenCall(after.slice(0, 400), lang);
}
/** Languages in which a call needs no brackets: "foo x", "foo { }", "a.foo", "a foo b". */
const OPEN: Readonly<Record<string, string>> = { ex: "Elixir", exs: "Elixir", rb: "Ruby", kt: "Kotlin", kts: "Kotlin", scala: "Scala", swift: "Swift" };
const openIn = (path: string): string | undefined => OPEN[path.slice(path.lastIndexOf(".") + 1).toLowerCase()];

/** Scala 3 passes a block with a colon: "name:" at the end of a line, "name: x =>". Not "class A:", and not "f { name: Int =>". */
const scalaBlock = (path: string, before: string, after: string): boolean =>
  /\.scala$/i.test(path) && /^:(?:\s*|\s+(?:\([\w\s,]*\)|[a-z_]\w*)\s*=>\s*)$/.test(after) && !/[({,]\s*$|\b(?:class|object|trait|enum|given|extension|package|def|val|var|type|with|extends|case)\b[^=]*$/.test(before);

/** Does text that the scanner took for no code hold a call of the name at this place? In a comment only "X(" counts, because prose has "X (as said above)". */
function wouldBeCall(raw: string, at: number, end: number, lang: string, open: boolean, kind: TextKind): boolean {
  if (raw[end] === "(") return true;
  if (lang === "elixir" && kind === "string" && raw.slice(Math.max(0, at - 2), at) === "<.") return true; // <.name ...> in a ~H template calls name
  if (kind === "comment") return false;
  const after = raw.slice(end, end + NEAR);
  return isCall(after, lang) || isElement(lang, raw.slice(Math.max(0, at - 2), at), after) || (open && /^\s?\{/.test(after));
}
const isElement = (lang: string, before: string, after: string): boolean => lang === "js" && /(?:^|[\s(>{,?:&|])<$/.test(before) && /^(?:[\s/>]|$)/.test(after);

/** "defined": certainly defined here, without brackets. */
type Kind = "defined" | "call" | "value" | "import" | "unclear" | "definition" | "declaration" | "builtin";

/** How much of a line is looked at on each side of a name. Lines can be as long as a file, and a name can stand on them thousands of times. */
const NEAR = 300;

function classify(path: string, lang: string, line: string, code: string, at: number, end: number, after: string, compound: boolean, key: string, firstOnLine: boolean, previous: () => string, following: () => string, textBetween: (from: number) => boolean): Kind {
  const from = Math.max(0, at - NEAR);
  const before = code.slice(from, at);
  const called = isCall(after, lang);
  const word = (DEFINES[lang] as RegExp).exec(before);
  if (word !== null && !textBetween(from + word.index)) return called ? "definition" : "defined"; // "#{type} #{foo(x)}": text stands between the two
  if (lang === "elixir" && SPEC.test(before)) return "declaration";
  if ((lang === "elixir" ? ELIXIR_BUILT_IN : BUILT_IN).test(before)) return called ? "builtin" : "unclear";
  if (lang === "elixir" && CAPTURE_BEFORE.test(before) && CAPTURE_AFTER.test(code.slice(end, end + NEAR))) return "call";
  if (firstOnLine && !/^\s*(?:async\s+)?(?:def|function|func|fn|class)\b/.test(line)) {
    const defined = definedOn(path, line); // "json(o) {", "app.use = function", "const f = () =>"
    if (defined !== null && keyOf(path, defined).replaceAll("$", "") === key && !/=\s*$/.test(before)) return called ? "definition" : "defined";
  }
  if (scalaBlock(path, before, code.slice(end, end + NEAR))) return "call";
  if (called) return from === 0 && TYPED.has(lang) && isDeclaration(before, previous) ? (bodyFollows(`${after}\n${following()}`) ? "definition" : "declaration") : "call";
  if (from === 0 && lang !== "ruby" && lang !== "elixir" && /^\s*@[\w.]*$/.test(before)) return "call"; // a decorator is called with what it stands on; in Ruby and Elixir it is a variable
  if (lang === "js" && !/\.[mc]?ts$/.test(path) && /(?:^|[\s(>{])<$/.test(before) && /^(?:[\s/>]|$)/.test(after)) return "call"; // <X ...>, a component
  if ((IMPORTS[lang] as RegExp).test(code.slice(0, 2000)) || (lang === "js" && REQUIRE.test(code.slice(0, 2000)) && !/=\s*require\b/.test(before))) return "import";
  if (compound) return "value";
  if (/^\s*(?:async\s+)?(?:def|function|func|fn)\b/.test(line) || (lang === "elixir" && /^\s*def\w*\s/.test(line))) return "unclear"; // a parameter
  return VALUE_BEFORE.test(before) && VALUE_AFTER.test(code.slice(end, end + NEAR)) ? "value" : "unclear";
}

interface Row { id: number; path: string; start: number; end: number; symbol: string | null; kind: string }

export interface CallSite extends Place { readonly row: Row }
export interface FoundCallers extends Callers { readonly sites: { readonly calls: CallSite[]; readonly values: CallSite[]; readonly imports: CallSite[] } }

export function findCallers(ix: HfyIndex, codeOf: (path: string) => CodeFile | null, name: string, key: string, isTest: (path: string) => boolean, maxFiles: number = MAX_FILES): FoundCallers {
  // "refs" holds every "X(" and every compound name; the words of the name in "body" find the other forms of a one-word name
  const words = tokenize(name);
  const query = (match: string): Row[] => ix.db.prepare('SELECT c.id AS id, f.path AS path, c.start AS start, c."end" AS "end", c.symbol AS symbol, c.kind AS kind FROM fts JOIN chunks c ON c.id = fts.rowid JOIN files f ON f.id = c.file_id WHERE fts MATCH ?').all(match) as unknown as Row[];
  const likely = query(`refs : "${key}"`);
  const files = new Map<string, Map<number, Row>>();
  const first = new Set<string>();
  const inText = new Set<string>();
  const put = (r: Row): void => {
    inText.add(r.path);
    if (!isCodeFile(r.path)) return;
    let m = files.get(r.path);
    if (m === undefined) files.set(r.path, (m = new Map()));
    m.set(r.id, r);
  };
  for (const r of likely) {
    put(r);
    first.add(r.path);
  }
  if (words.length > 0) query(`body : "${words.join(" ")}"`).forEach(put);

  const pattern = new RegExp(`(?<![\\p{L}\\p{N}_$])[_$]*${[...key].map((c) => c.replace(/[\\^$.*+?()[\]{}|/-]/g, "\\$&")).join("[_$]*")}[_$]*(?![\\p{L}\\p{N}_$])`, "giu");
  const compound = /[^_$]_+[^_$]|[a-z][A-Z]/.test(name);
  const calls: CallSite[] = [];
  const values: CallSite[] = [];
  const imports: CallSite[] = [];
  const unclear: Place[] = [];
  const own: Place[] = [];
  const testCalls: Place[] = [];
  const doubts: Doubt[] = [];
  const loose: Loose[] = [];
  const definitions: Place[] = [];
  let mayCall = false; // a place that is not counted as a call, but can be one
  const plainFiles: string[] = [];
  let left = maxFiles;
  const word = spelling(key);
  /** False if the file can not be read any more. */
  const read = (path: string, test: boolean): boolean => {
    const f = codeOf(path);
    if (f === null) return false;
    if (linesWith(f.text, [word]).size === 0) return true; // telling code from text takes far longer than this
    const lang = languageOf(path) as string;
    const open = openIn(path) !== undefined;
    if (f.limited) plainFiles.push(path);
    const seen = new Set<number>(); // windows overlap
    for (const row of [...(files.get(path) as Map<number, Row>).values()].sort((a, b) => a.start - b.start)) {
      const inOwn = row.symbol !== null && keyOf(path, row.symbol).replaceAll("$", "") === key;
      for (let l = row.start; l <= Math.min(row.end, f.code.length); l++) {
        if (seen.has(l)) continue;
        const code = f.code[l - 1] as string;
        const raw = f.lines[l - 1] as string;
        const place = { path, line: l };
        let taken: Taken | null = null;
        let form = `${name}(`;
        if (raw !== code) {
          for (const m of raw.matchAll(pattern)) {
            if (code[m.index] === raw[m.index]) continue;
            const end = m.index + m[0].length;
            const kind = f.kindAt(l, m.index) ?? "string";
            if (kind === "string" && lang === "kotlin" && m[0].startsWith("$")) { // "$name" in a string runs a method (Scala) or a property
              [taken, form] = ["inserted", `$${name}`];
              break;
            }
            if (!wouldBeCall(raw, m.index, end, lang, open, kind)) continue;
            taken = kind;
            form = raw[m.index - 1] === "<" && raw[end] !== "(" ? `<${name}` : `${name}(`;
            if (taken !== "comment") break;
          }
        }
        const kinds = new Set<Kind>();
        const previous = (): string => {
          for (let p = l - 1; p > 0 && p > l - 30; p--) if (/^\s*[^\s#]/.test(f.code[p - 1] as string)) return (f.code[p - 1] as string).slice(-NEAR);
          return "";
        };
        const following = (): string => f.code.slice(l, l + 12).map((x) => x.slice(0, NEAR)).join("\n");
        let n = 0;
        for (const m of code.matchAll(pattern)) {
          const end = m.index + m[0].length;
          let after = code.slice(end, end + 2 * NEAR);
          if (/^(?:::)?[<[]/.test(after) && after.length < NEAR) after = [after, ...f.code.slice(l, l + 6).map((x) => x.slice(0, NEAR))].join("\n"); // type arguments can go on over several lines
          const textBetween = (from: number): boolean => {
            for (let i = from; raw !== code && i < m.index; i++) if (raw[i] !== code[i]) return f.kindAt(l, i) !== "comment";
            return false;
          };
          const kind = classify(path, lang, raw, code, m.index, end, after, compound, key, n++ === 0, previous, following, textBetween);
          kinds.add(kind);
          const before = code.slice(Math.max(0, m.index - NEAR), m.index);
          if ((kind === "value" || kind === "unclear") && (open ? !DECLARES.test(before) : /\bnew\s+[\w.:\\]*$/.test(before))) mayCall = true; // "new X { a = 1 }" in C#, "new X;" in PHP
        }
        if (n === 0 && taken === null) continue;
        seen.add(l);
        if (!kinds.has("call")) {
          if (kinds.has("definition") || kinds.has("defined")) definitions.push(place);
          if (kinds.has("declaration")) doubts.push({ ...place, as: "declaration", test, form });
          else if (taken !== null) doubts.push({ ...place, as: taken, test, form });
          else if (kinds.has("builtin")) doubts.push({ ...place, as: "builtin", test, form });
        }
        if ((kinds.has("value") || kinds.has("unclear")) && !kinds.has("call")) loose.push({ ...place, open, where: test ? "test" : inOwn ? "own" : "" });
        if (kinds.has("call")) test ? testCalls.push(place) : inOwn ? own.push(place) : calls.push({ ...place, row });
        else if (test || inOwn) continue;
        else if (kinds.has("value")) values.push({ ...place, row });
        else if (kinds.has("import")) imports.push({ ...place, row });
        else if (kinds.has("unclear")) unclear.push(place);
      }
    }
    return true;
  };
  const order = (a: string, b: string): number => Number(first.has(b)) - Number(first.has(a)) || (a < b ? -1 : a > b ? 1 : 0);
  const main = [...files.keys()].filter((p) => !isTest(p)).sort(order);
  const tests = [...files.keys()].filter(isTest).sort(order);
  const readAll = (paths: string[], test: boolean): number => {
    const now = paths.slice(0, left);
    left -= now.length;
    return paths.length - now.filter((p) => read(p, test)).length;
  };
  const filesUnread = readAll(main, false);
  const testFilesUnread = calls.length > 0 ? tests.length : readAll(tests, true);
  const byPlace = (a: Place, b: Place): number => (a.path < b.path ? -1 : a.path > b.path ? 1 : a.line - b.line);
  for (const list of [calls, values, imports, unclear, own, testCalls, definitions, loose]) (list as Place[]).sort(byPlace);
  const text = calls.length > 0 ? null : plainText(ix, codeOf, name, word, isTest, mayCall || own.length + testCalls.length + doubts.length > 0, new Set([...values, ...imports, ...unclear, ...own, ...testCalls, ...definitions, ...loose, ...doubts].map(at)), inText, first, Math.max(0, left));
  doubts.sort((a, b) => Number(a.test) - Number(b.test) || ORDER.indexOf(a.as) - ORDER.indexOf(b.as) || byPlace(a, b));
  return { name, calls, values, imports, unclear, own, testCalls, loose, doubts, definitions, mentions: text?.mentions ?? [], more: text?.more ?? false, textsUnread: text?.textsUnread ?? 0, everywhere: text?.everywhere ?? false, once: text?.once ?? false, unseen: text?.unseen ?? [], not: text?.not ?? [], only: text?.only ?? null, recorded: ix.db.prepare("SELECT 1 FROM symbols WHERE lname = ? LIMIT 1").get(key) !== undefined, plainFiles, notIndexed: words.length === 0 && isKeyword(name), testFilesUnread, filesUnread, filesRead: main.length - filesUnread, allRead: main.length + tests.length - filesUnread - testFilesUnread, oneWord: !compound, onlyCallForm: words.length === 0 && !compound, sites: { calls, values, imports } };
}

const at = (p: Place): string => `${p.path}:${p.line}`;
/** Most places that are gathered from the plain text. */
const MAX_MENTIONS = 50;

/** Where the name stands in the plain text of all files. `known`: the places that are listed already. `mayCall`: one of them can be a call. `inText`: the files that
 * the index names, which are read first. If they do not settle it, all others are asked for by their words. */
function plainText(ix: HfyIndex, codeOf: (path: string) => CodeFile | null, asked: string, name: Spelling, isTest: (path: string) => boolean, mayCall: boolean, known: ReadonlySet<string>, inText: ReadonlySet<string>, first: ReadonlySet<string>, most: number): Pick<Callers, "mentions" | "more" | "textsUnread" | "everywhere" | "once" | "unseen" | "not" | "only"> {
  const mentions: Mention[] = [];
  const unseen: string[] = [];
  let one: Place | null = null;
  let seen = 0; // how often the name itself was seen
  let textsUnread = 0;
  let scope: Scope | null = null; // set if every file was asked for
  const look = (paths: Iterable<string>, spellings: readonly Spelling[], other: boolean): void => {
    const rank = (p: string): number => (isCodeFile(p) ? 0 : 2) + (first.has(p) ? 0 : 1);
    const files = [...paths].sort((a, b) => rank(a) - rank(b) || (a < b ? -1 : 1));
    for (const [i, path] of files.entries()) {
      if (mentions.length >= MAX_MENTIONS || i >= most) {
        textsUnread += files.length - i;
        break;
      }
      const f = codeOf(path);
      if (f === null) {
        unseen.push(`${path} (missing or not readable)`);
        continue;
      }
      const lines = linesWith(f.text, spellings);
      if (lines.size === 0 && !inText.has(path) && spellings[0]?.sure === true) unseen.push(`${path} (${UNCLEAR})`);
      for (const [line, n] of lines) {
        if (!other) seen += n;
        one ??= { path, line };
        if (known.has(at({ path, line })) || (other && mentions.some((m) => m.path === path && m.line === line))) continue;
        mentions.push({ path, line, other: inAnotherWay(f.lines[line - 1] ?? "", name), test: isTest(path), as: isCodeFile(path) ? (f.kindAt(line, columnOf(f.lines[line - 1] ?? "", spellings)) ?? "code") : "other" });
      }
    }
  };
  look(inText, [name], false);
  const place = one as Place | null; // set in look()
  const text = place === null ? "" : (codeOf(place.path)?.lines[place.line - 1] ?? "");
  const written = asWritten(text, name) ?? asked;
  // "$" inside a name also ends a word ("$a$b" in a string), so such a name can not be looked up by its words
  if (place !== null && seen === 1 && textsUnread === 0 && mentions.length === 0 && !mayCall && !/[^_$]\$+[^_$]/.test(asked + " " + written)) {
    const others = otherSpellings(written, place.path);
    const [same, other] = filesWith(ix, [[name], others]) as [string[], string[]];
    look(same.filter((p) => !inText.has(p)), [name], false);
    look(other, others, true);
    if (mentions.length === 0 && textsUnread === 0) {
      const e = elsewhere(ix, name, others);
      for (const p of e.places) mentions.push({ ...p, test: isTest(p.path), as: "other" });
      unseen.push(...e.unseen);
      scope = e.scope;
    }
  }
  const everywhere = scope !== null;
  const once = seen === 1 && mentions.length === 0;
  const only = place !== null && scope !== null && once && unseen.length === 0 ? { ...place, text: excerpt(text, columnOf(text, [name])), scope } : null;
  mentions.sort((a, b) => Number(a.test) - Number(b.test) || ORDER.indexOf(a.as) - ORDER.indexOf(b.as)); // keeps the order of the files
  return { mentions, more: textsUnread > 0, textsUnread, everywhere, once, unseen: [...new Set(unseen)], not: (scope as Scope | null)?.not ?? [], only };
}

/** A line as it is shown inside a sentence: the part around column `at`, and under the same guard as the evidence. */
function excerpt(line: string, at: number): string {
  const from = line.trimEnd().length <= 120 ? 0 : Math.max(0, at - 60);
  const part = line.slice(from, from + 120);
  return `${from > 0 ? "..." : ""}${(guardLines([part]).lines[0] as string).trim()}${line.slice(from + 120).trim() === "" ? "" : "..."}`;
}

/** Places as text, the lines of one file together: "a.ts:3,7, b.ts:1". */
function join(p: readonly Place[]): string {
  const files = new Map<string, number[]>();
  for (const { path, line } of p) files.set(path, [...(files.get(path) ?? []), line]);
  return [...files].map(([path, lines]) => `${path}:${lines.join(",")}`).join(", ");
}
const some = (p: readonly Place[], max: number): string => (max > 0 ? join(p.slice(0, max)) + (p.length > max ? `, and ${p.length - max} more` : "") : String(p.length));
/** The most likely hidden calls first. */
const ORDER: readonly Taken[] = ["inserted", "declaration", "code", "string", "regex", "page", "other", "comment", "builtin"];
const TAKEN_AS: Readonly<Record<Taken, string>> = { inserted: "put into a string with $, which can run it", code: "in code", other: "in a file that is not read as code", declaration: "looks like a declaration", string: "in a string", regex: "in a regular expression", page: "in page text outside the code tags", comment: "in a comment", builtin: "method of a built-in object, such as JSON" };
/** Every kind with its number, and the places of at most `max` of them, so that a name that fills the comments does not fill the answer. */
function describeDoubts(d: readonly Mention[], max: number): string {
  const out: string[] = [];
  let left = max;
  for (const test of [false, true]) for (const as of ORDER) {
    const all = d.filter((x) => x.as === as && x.test === test);
    if (all.length === 0) continue;
    out.push(`${all.length} ${TAKEN_AS[as]}${test ? ", in tests" : ""}${left > 0 ? ` (${some(all, left)})` : ""}`);
    left -= Math.min(all.length, left);
  }
  return out.join(", ");
}
const count = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;

/** Most places that are named in the text. The rest are counted. */
const MOST_NAMED = 8;

/** What was found and what is shown, as plain facts. `shown` counts the listed places that the pack holds. */
export function describeCallers(c: Callers, shown: number): string {
  if (c.only !== null) {
    const { files, git, not } = c.only.scope;
    return `calls of ${c.name}: none found outside ${at(c.only)}, the only place of the name in the ${count(files, "file")} ${git ? "that git does not ignore" : "of this folder"}${not.map((n) => `; ${n}`).join("")}\nThat line${c.recorded ? ", which the index lists as a definition" : ""}: ${c.only.text}\nCalls that do not write the name as a word of its own (by a framework, an operator, or a name made at run time) can not be seen`;
  }
  const listed = c.calls.length > 0 ? c.calls : c.values.length > 0 ? c.values : c.imports;
  const show = shown === listed.length ? (shown === 1 ? "shown" : "all shown") : `${shown} shown, ${listed.length - shown} NOT shown`;
  const out: string[] = [];
  let left = MOST_NAMED;
  /** At most `max` of these places, and no more than are left. */
  const name = (p: readonly Place[], max: number): string => {
    const n = Math.min(max, left);
    left -= Math.min(n, p.length);
    return some(p, n);
  };
  const doubts = (d: readonly Mention[], max: number): string => {
    const n = Math.min(max, left);
    left -= Math.min(n, d.length);
    return describeDoubts(d, n);
  };
  // in some languages a place without brackets can be a call, and which it is can not be told from the text
  const languages = [...new Set(c.loose.filter((l) => l.open).map((l) => openIn(l.path) as string))].sort().join(", ");
  const places = `${count(c.doubts.length, "other place")} with ${[...new Set(c.doubts.map((d) => `"${d.form}"`))].join(" or ")} not counted as ${c.doubts.length === 1 ? "a call" : "calls"}`;
  if (c.calls.length > 0) {
    out.push(`calls of ${c.name}: ${c.calls.length} found, ${show}`);
    // here the comments are only counted: there are calls to look at
    if (c.doubts.length > 0) out.push(`${places}: ${doubts(c.doubts, Math.min(5, c.doubts.filter((d) => d.as !== "comment" && d.as !== "builtin" && !d.test).length))}`);
  } else if (c.notIndexed) out.push(`calls of ${c.name}: not known, because "${c.name}" is also a keyword and is not indexed`);
  else {
    const all = c.filesUnread === 0 && c.testFilesUnread === 0 && !c.onlyCallForm;
    const where = c.testCalls.length + c.own.length > 0 || c.testFilesUnread > 0 ? " outside tests and its own definition" : "";
    out.push(`calls of ${c.name}: no certain call${where}${all ? "" : " in what was searched"}${c.doubts.length > 0 ? `, but ${places}, the likeliest first: ${doubts(c.doubts, 5)}` : ""}`);
    if (all) out.push(`every indexed code file that the name leads to was read (${c.allRead})`);
    if (listed.length > 0) out.push(`${c.values.length > 0 ? (languages === "" ? "uses without a call (passed on, assigned, or a type)" : `uses without brackets (in ${languages} these can be CALLS; or passed on, assigned, a type)`) : "imports"}: ${listed.length} found, ${show}`);
    if (c.values.length > 0 && c.imports.length > 0) out.push(`imports, not shown: ${name(c.imports, 3)}`);
  }
  if (c.filesUnread > 0) out.push(`searched ${c.filesRead} of ${c.filesRead + c.filesUnread} code files that the name leads to, so there may be more`);
  if (c.onlyCallForm && !c.notIndexed) out.push(`only the form "${c.name}(" was looked up, because the name is a word too common to index`);
  // the certain ones first
  if (c.own.length > 0) out.push(`calls inside a definition of ${c.name} itself, not shown: ${name(c.own, 3)}`);
  if (c.testCalls.length > 0) out.push(`calls in tests, not shown: ${name(c.testCalls, 5)}`);
  if (c.testFilesUnread > 0) out.push(`${count(c.testFilesUnread, "test file")} with the name not read`);
  if (c.calls.length === 0) {
    if (c.unclear.length > 0) out.push(`the name also stands in code in ${count(c.unclear.length, "other place")}: ${name(c.unclear, 5)}`);
    for (const [where, text] of [["test", "in tests"], ["own", "inside its own definition"]] as const) {
      const there = c.loose.filter((l) => l.where === where);
      if (there.length > 0) out.push(`without brackets ${text}: ${name(there, 3)}`);
    }
    const other = c.mentions.filter((m) => m.other === true).length;
    if (c.mentions.length > 0) out.push(`the name also stands in the text in ${c.more || !c.everywhere ? "at least " : ""}${count(c.mentions.length, "other place")}${other > 0 ? `, written in another way in ${other} of them` : ""}: ${doubts(c.mentions, 5)}`);
    if (c.textsUnread > 0 && c.filesUnread + c.testFilesUnread === 0) out.push(`the text of ${count(c.textsUnread, "file")} with its words was not searched`);
  } else {
    const beside = c.loose.filter((l) => l.where === "");
    if (beside.some((l) => l.open)) out.push(`without brackets in ${count(beside.length, "other place")} (in ${languages} these can be CALLS${c.oneWord ? "; or another thing" : ""}), not shown: ${name(beside, 3)}`);
    else if (c.values.length > 0) out.push(`also without a call, not shown: ${name(c.values, 3)}`);
  }
  if (c.plainFiles.length > 0) out.push(`${count(c.plainFiles.length, "file")} too tangled to tell code from comments and strings, read as plain text, so what is listed there may be no call: ${c.plainFiles.slice(0, 2).join(", ")}${c.plainFiles.length > 2 ? ", ..." : ""}`);
  if (c.unseen.length > 0) out.push(`${c.once ? "the name was seen in one place only, but this" : "this"} was not looked at, or not clear, and may hold ${c.once ? "it" : "the name too"}: ${c.unseen.slice(0, 3).join(", ")}${c.unseen.length > 3 ? `, and ${c.unseen.length - 3} more` : ""}`);
  out.push(...c.not);
  if (c.calls.length === 0) {
    if (!c.everywhere) out.push("only indexed files that the name leads to were searched, so it may stand in others");
    if (!c.notIndexed && !(c.once && c.unseen.length > 0)) out.push("some of the places named here may be calls");
  }
  // a line of its own: "X(" stands there too, but it is what the question is about
  return out.join("; ") + (c.calls.length === 0 && c.definitions.length > 0 ? `\n${c.recorded ? `definition of ${c.name}, not a call` : `not a call of ${c.name}`}: ${some(c.definitions, 3)}` : "");
}
