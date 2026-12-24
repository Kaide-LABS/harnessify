// "What calls X?": reads every indexed code file that holds the name and sorts the places where it occurs.
//   call     X(...), X<T>(...), X?.(...), X!(...), @X, <X ...> in JSX
//   value    X handed over without being called: map(X), { onSave: X }, return X; for compound names any other mention (a type, a re-export)
//   import   import, require, use
// Strings, comments and the definitions of X do not count. Calls inside X itself and in tests are counted, not listed. What was not read is reported, so
// "no call" is said only when every file that holds the name was read.

import { definedOn, isCodeFile } from "./chunker.ts";
import type { HfyIndex } from "./index.ts";
import { languageOf } from "./lexer.ts";
import { nameKey, tokenize } from "./tokenize.ts";

export interface Place { readonly path: string; readonly line: number }

export interface Callers {
  /** The name as the question writes it. */
  readonly name: string;
  /** Every call that is neither in a test (unless the question asks for tests) nor inside a definition of the name itself. */
  readonly calls: readonly Place[];
  readonly values: readonly Place[];
  readonly imports: readonly Place[];
  /** In code, but in no form listed above. */
  readonly unclear: readonly Place[];
  /** Calls inside a definition of the same name: recursion, or a wrapper around another function of that name. */
  readonly own: readonly Place[];
  /** Calls in tests. Only looked for if there are no others; until then `testFiles` are unread. */
  readonly testCalls: readonly Place[];
  /** Test files that hold the name and were not read. */
  readonly testFilesUnread: number;
  /** Code files that hold the name and were not read, tests aside, and how many were read. */
  readonly filesUnread: number;
  readonly filesRead: number;
  /** The name is a single word, which other things in the code may share. */
  readonly oneWord: boolean;
  /** The name consists of words too common to be indexed: only "X(" could be looked up. */
  readonly onlyCallForm: boolean;
}

/** Most files read for one name: a bound on time, and never a silent one. */
export const MAX_FILES = 3000;

/** "JSON.stringify(" does not call the repository's own stringify. */
const BUILT_IN = /\b(?:JSON|Math|Object|Array|Number|String|Promise|Reflect|Symbol|Date|console)\.$/;
const DEFINES = /\b(?:def|function\*?|func|fn|fun|sub|class|interface|type|struct|enum|trait)\s+(?:\([^)]*\)\s*)?$/;
/** C, C++, Java, C#: "int foo(" declares foo, "return foo(" calls it. */
const TYPED = new Set(["c", "cs", "java"]);
const TYPE_BEFORE = /^\s*(?:[\w:<>,[\]?.@]+[\s*&]+)+$/;
const NOT_A_TYPE = /\b(?:return|else|throw|new|case|await|yield|in|do|goto|co_return|co_await|co_yield|and|or|not|is|as)\b/;
const IMPORTS = /^\s*(?:import\b|from\b.*\bimport\b|use\s|using\s|require\b|#\s*include|package\b|(?:const|let|var)\b.*=\s*require\b)/;
const VALUE_BEFORE = /(?:[(,=[{?|&:]|=>|\b(?:return|yield|default|go|defer))\s*(?:\*|&)?(?:[\w$]+\s*(?:\.|::)\s*)*$/;
const VALUE_AFTER = /^\s*(?:[),;\]}?]|$|\|\||&&)/;

/** Does `s`, which starts at a "<" or "[", hold type arguments followed by "("? */
function typeArgsThenCall(s: string): boolean {
  let depth = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i] as string;
    if ("<[({".includes(c)) depth++;
    else if (">])}".includes(c)) {
      if (c === ">" && (s[i - 1] === "=" || s[i - 1] === "-")) continue; // "=>", "->"
      if (--depth === 0) return /^\s?\(/.test(s.slice(i + 1));
    } else if (!/[\w\s,.|&?:'"=$-]/.test(c)) return false;
  }
  return false;
}

function isCall(after: string, lang: string): boolean {
  if (/^(?:\?\.|!)?\s?\(/.test(after)) return true;
  const args = /^(?:::|\?\.)?(?=<)/.exec(after);
  if (args !== null) return lang !== "py" && lang !== "go" && lang !== "ruby" && typeArgsThenCall(after.slice(args[0].length, 400));
  return after.startsWith("[") && (lang === "go" || lang === "py" || lang === "kotlin") && typeArgsThenCall(after.slice(0, 400));
}

type Kind = "call" | "value" | "import" | "unclear" | null;

function classify(path: string, lang: string, line: string, code: string, at: number, end: number, after: string, compound: boolean, key: string, firstOnLine: boolean): Kind {
  const before = code.slice(0, at);
  if (DEFINES.test(before) || BUILT_IN.test(before)) return null;
  if (firstOnLine && !/^\s*(?:async\s+)?(?:def|function|func|fn|class)\b/.test(line)) {
    const defined = definedOn(path, line); // "json(o) {", "app.use = function", "const f = () =>"
    if (defined !== null && nameKey(defined).replaceAll("$", "") === key && !/=\s*$/.test(before)) return null;
  }
  if (isCall(after, lang)) {
    return TYPED.has(lang) && TYPE_BEFORE.test(before) && !NOT_A_TYPE.test(before) ? null : "call";
  }
  if (/^\s*@[\w.]*$/.test(before)) return "call"; // a decorator is called with what it stands on
  if (lang === "js" && !/\.[mc]?ts$/.test(path) && /(?:^|[\s(>{])<$/.test(before) && /^(?:[\s/>]|$)/.test(after)) return "call"; // <X ...>, a component
  if (IMPORTS.test(code)) return "import";
  if (compound) return "value";
  if (/^\s*(?:async\s+)?(?:def|function|func|fn)\b/.test(line)) return "unclear"; // a parameter
  return VALUE_BEFORE.test(before) && VALUE_AFTER.test(code.slice(end)) ? "value" : "unclear";
}

interface Row { id: number; path: string; start: number; end: number; symbol: string | null; kind: string }

export interface CallSite extends Place { readonly row: Row }
export interface FoundCallers extends Callers { readonly sites: { readonly calls: CallSite[]; readonly values: CallSite[]; readonly imports: CallSite[] } }

export function findCallers(ix: HfyIndex, codeOf: (path: string) => { text: string; lines: readonly string[]; code: readonly string[] } | null, name: string, key: string, isTest: (path: string) => boolean, maxFiles: number = MAX_FILES): FoundCallers {
  // "refs" holds every "X(" and every compound name; the words of the name in "body" find the other forms of a one-word name
  const words = tokenize(name);
  const query = (match: string): Row[] => ix.db.prepare('SELECT c.id AS id, f.path AS path, c.start AS start, c."end" AS "end", c.symbol AS symbol, c.kind AS kind FROM fts JOIN chunks c ON c.id = fts.rowid JOIN files f ON f.id = c.file_id WHERE fts MATCH ?').all(match) as unknown as Row[];
  const likely = query(`refs : "${key}"`);
  const files = new Map<string, Map<number, Row>>();
  const first = new Set<string>();
  const put = (r: Row): void => {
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
  let left = maxFiles;
  const read = (path: string, test: boolean): void => {
    const f = codeOf(path);
    if (f === null || !f.text.toLowerCase().replace(/[_$]/g, "").includes(key)) return;
    const lang = languageOf(path) as string;
    const seen = new Set<number>(); // windows overlap
    for (const row of [...(files.get(path) as Map<number, Row>).values()].sort((a, b) => a.start - b.start)) {
      const inOwn = row.symbol !== null && nameKey(row.symbol).replaceAll("$", "") === key;
      for (let l = row.start; l <= Math.min(row.end, f.code.length); l++) {
        if (seen.has(l)) continue;
        const code = f.code[l - 1] as string;
        const kinds = new Set<Kind>();
        let n = 0;
        for (const m of code.matchAll(pattern)) {
          const end = m.index + m[0].length;
          let after = code.slice(end);
          if (/^(?:::)?[<[]/.test(after)) after = [after, ...f.code.slice(l, l + 6)].join("\n"); // type arguments can go on over several lines
          kinds.add(classify(path, lang, f.lines[l - 1] as string, code, m.index, end, after, compound, key, n++ === 0));
        }
        if (n === 0) continue;
        seen.add(l);
        const place = { path, line: l };
        if (kinds.has("call")) test ? testCalls.push(place) : inOwn ? own.push(place) : calls.push({ ...place, row });
        else if (test || inOwn) continue;
        else if (kinds.has("value")) values.push({ ...place, row });
        else if (kinds.has("import")) imports.push({ ...place, row });
        else if (kinds.has("unclear")) unclear.push(place);
      }
    }
  };
  const order = (a: string, b: string): number => Number(first.has(b)) - Number(first.has(a)) || (a < b ? -1 : a > b ? 1 : 0);
  const main = [...files.keys()].filter((p) => !isTest(p)).sort(order);
  const tests = [...files.keys()].filter(isTest).sort(order);
  const readAll = (paths: string[], test: boolean): number => {
    const now = paths.slice(0, left);
    left -= now.length;
    for (const p of now) read(p, test);
    return paths.length - now.length;
  };
  const filesUnread = readAll(main, false);
  const testFilesUnread = calls.length > 0 ? tests.length : readAll(tests, true);
  const byPlace = (a: Place, b: Place): number => (a.path < b.path ? -1 : a.path > b.path ? 1 : a.line - b.line);
  for (const list of [calls, values, imports, unclear, own, testCalls]) (list as Place[]).sort(byPlace);
  return { name, calls, values, imports, unclear, own, testCalls, testFilesUnread, filesUnread, filesRead: main.length - filesUnread, oneWord: !compound, onlyCallForm: words.length === 0 && !compound, sites: { calls, values, imports } };
}

const some = (p: readonly Place[]): string => p.slice(0, 5).map((x) => `${x.path}:${x.line}`).join(", ") + (p.length > 5 ? `, and ${p.length - 5} more` : "");
const count = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;

/** What was found and what is shown, as plain facts. `shown` counts the listed places that the pack holds. */
export function describeCallers(c: Callers, shown: number): string {
  const listed = c.calls.length > 0 ? c.calls : c.values.length > 0 ? c.values : c.imports;
  const show = shown === listed.length ? (shown === 1 ? "shown" : "all shown") : `${shown} shown, ${listed.length - shown} NOT shown`;
  const out: string[] = [];
  if (c.calls.length > 0) out.push(`calls of ${c.name}: ${c.calls.length} found, ${show}`);
  else {
    const all = c.filesUnread === 0 && !c.onlyCallForm;
    const where = c.testCalls.length + c.own.length > 0 || c.testFilesUnread > 0 ? " outside tests and its own definition" : "";
    out.push(all ? `calls of ${c.name}: none found${where}; every indexed code file that holds the name was read (${c.filesRead})` : `calls of ${c.name}: none found${where} in what was searched`);
    if (listed.length > 0) out.push(`${c.values.length > 0 ? `uses without a call (passed on, assigned, or a type${c.oneWord ? "; some may be another thing of that name" : ""})` : "imports"}: ${listed.length} found, ${show}`);
  }
  if (c.filesUnread > 0) out.push(`searched ${c.filesRead} of ${c.filesRead + c.filesUnread} code files that hold the name, so there may be more`);
  if (c.onlyCallForm) out.push(`only the form "${c.name}(" was looked up, because the name is a word too common to index`);
  if (c.calls.length > 0 && c.values.length > 0) out.push(`also used without a call${c.oneWord ? " (some may be another thing of that name)" : ""}, not shown: ${some(c.values)}`);
  if (c.calls.length === 0 && c.unclear.length > 0) out.push(`the name also stands in code in ${count(c.unclear.length, "other place")}, perhaps another thing: ${some(c.unclear)}`);
  if (c.own.length > 0) out.push(`calls inside a definition of ${c.name} itself, not shown: ${some(c.own)}`);
  if (c.testCalls.length > 0) out.push(`calls in tests, not shown: ${some(c.testCalls)}`);
  if (c.testFilesUnread > 0) out.push(`${count(c.testFilesUnread, "test file")} with the name not read`);
  return out.join("; ");
}
