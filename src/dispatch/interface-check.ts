// What the merged code must keep of the interfaces a spec wrote down (`build.parallel.interfaceSplit`). Runs in code, on the merge commit, with no model:
//
//   1. every declared export exists in the providing part's file under the declared name (a renamed or removed export is `missing_export`, a file that is not
//      there is `missing_file`);
//   2. every file of a part imports, from another part's files, only names that an interface from that part to this one declares for that file
//      (`undeclared_name`), and only from a file an interface declares (`undeclared_dependency`). A namespace import, a whole-module `require` and a dynamic import
//      count as importing every name.
//
// The suite on the merge is the third check and stays the suite gate's own. Exports and imports are read with regular expressions from JavaScript and TypeScript
// files. A syntax the scan cannot read is never a mismatch: a file that re-exports `export * from ...` or assigns `module.exports` to something other than an
// object literal cannot list its names, so a name not found there is reported as not checked. Pure functions first, then the git reader.

import { posix } from "node:path";
import type { PartDeclaration } from "./part-split.ts";
import { isCheckablePath, type PartInterface } from "./part-interfaces.ts";
import type { PartLetter } from "./parts-index.ts";
import { runProcess } from "../util/exec.ts";

export type InterfaceMismatchKind = "missing_file" | "missing_export" | "undeclared_name" | "undeclared_dependency";

export interface InterfaceMismatch {
  readonly kind: InterfaceMismatchKind;
  readonly provider: PartLetter;
  /** The consuming parts: the ones the spec declares for a missing export, the importing part for an undeclared import. */
  readonly consumers: readonly PartLetter[];
  readonly file: string;
  readonly names: readonly string[];
  readonly detail: string;
}

export interface InterfaceCheckResult {
  readonly mismatches: readonly InterfaceMismatch[];
  /** Things the scan could not decide (a file that re-exports everything, a file it could not read). They never fail the check. */
  readonly notChecked: readonly string[];
  readonly filesRead: number;
}

const REGEX_AFTER_WORDS = new Set(["return", "typeof", "case", "in", "of", "delete", "void", "throw", "new", "else", "do", "yield", "await", "instanceof"]);

/** True when the `/` at `at` in `before` starts a regular expression literal and not a division, judged by what comes before it. */
function startsRegex(before: string, at: number): boolean {
  let k = at - 1;
  while (k >= 0 && /\s/.test(before[k] as string)) k -= 1;
  if (k < 0) return true;
  const last = before[k] as string;
  if (/[(,=:[!&|?{};+\-*%~^]/.test(last)) return true;
  if (last === ">") return before[k - 1] === "=";
  if (/[\w$]/.test(last)) {
    let from = k;
    while (from > 0 && /[\w$]/.test(before[from - 1] as string)) from -= 1;
    return REGEX_AFTER_WORDS.has(before.slice(from, k + 1));
  }
  return false;
}

const MAX_REGEX_LENGTH = 1000;

/** Index of the `/` that closes the regular expression literal opened at `start`, or -1 when the line has none (then it was a division). */
function regexEnd(source: string, start: number): number {
  let inClass = false;
  // A literal longer than this is read as a division: a line of many opening slashes with no closing one must not be scanned to its end from each of them.
  const limit = Math.min(source.length, start + 1 + MAX_REGEX_LENGTH);
  for (let i = start + 1; i < limit; i++) {
    const ch = source[i] as string;
    if (ch === "\n" || ch === "\r") return -1;
    if (ch === "\\") {
      i += 1;
      continue;
    }
    if (inClass) {
      if (ch === "]") inClass = false;
    } else if (ch === "[") inClass = true;
    else if (ch === "/") return i;
  }
  return -1;
}

/**
 * Comments replaced by spaces (same length). String and template literals are left alone, or, with `blankStrings`, have their contents replaced by spaces so
 * that text inside a string is never read as code. Not a parser: a regular expression literal with a quote can confuse it.
 */
export function stripComments(source: string, blankStrings = false): string {
  let out = "";
  let i = 0;
  while (i < source.length) {
    const ch = source[i] as string;
    const next = source[i + 1];
    if (ch === "/" && next === "/") {
      while (i < source.length && source[i] !== "\n") {
        out += " ";
        i += 1;
      }
      continue;
    }
    if (ch === "/" && next === "*") {
      out += "  ";
      i += 2;
      while (i < source.length && !(source[i] === "*" && source[i + 1] === "/")) {
        out += source[i] === "\n" ? "\n" : " ";
        i += 1;
      }
      out += "  ";
      i += 2;
      continue;
    }
    if (ch === "/" && startsRegex(source, i)) {
      const end = regexEnd(source, i);
      if (end > 0) {
        // The body of a regular expression literal is neither code nor a string: a quote or backtick inside it must not open one.
        out += blankStrings ? "/" + " ".repeat(end - i - 1) + "/" : source.slice(i, end + 1).replace(/[`'"]/g, " ");
        i = end + 1;
        continue;
      }
    }
    if (ch === '"' || ch === "'" || ch === "`") {
      const quote = ch;
      out += ch;
      i += 1;
      const keep = (c: string): string => (blankStrings && c !== "\n" ? " " : c);
      while (i < source.length && source[i] !== quote) {
        if (source[i] === "\\") {
          out += keep(source[i] as string);
          i += 1;
        }
        if (i < source.length) out += keep(source[i] as string);
        i += 1;
        if (quote !== "`" && source[i] === "\n") break;
      }
      if (i < source.length) out += source[i] as string;
      i += 1;
      continue;
    }
    out += ch;
    i += 1;
  }
  return out;
}

export interface ExportScan {
  readonly names: ReadonlySet<string>;
  /** True when the file exports names the scan cannot list (`export * from`, `module.exports = something`). */
  readonly opaque: boolean;
}

function entryNames(list: string): string[] {
  return list
    .split(",")
    .map((entry) => entry.trim().replace(/^type\s+/, ""))
    .filter((entry) => entry !== "")
    .map((entry) => {
      const as = /\bas\s+([A-Za-z_$][\w$]*)\s*$/.exec(entry);
      return as !== null ? (as[1] as string) : entry.replace(/\s.*$/, "");
    });
}

/** The names inside an object or array binding pattern (`{ x, y: z, ...rest }`, `[a, , b]`). */
function patternNames(pattern: string): string[] {
  const out: string[] = [];
  const close = pattern.startsWith("{") ? pattern.lastIndexOf("}") : pattern.lastIndexOf("]");
  for (const entry of splitDepth0(pattern.slice(1, close < 0 ? undefined : close))) {
    const e = entry.trim().replace(/^\.\.\./, "");
    const target = e.includes(":") ? e.slice(e.indexOf(":") + 1) : e;
    const id = /^[\s{[]*([A-Za-z_$][\w$]*)/.exec(target.replace(/=.*$/, ""));
    if (id !== null) out.push(id[1] as string);
  }
  return out;
}

/** Splits at commas outside brackets. */
function splitDepth0(text: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = "";
  for (const ch of text) {
    if ("({[".includes(ch)) depth += 1;
    else if (")}]".includes(ch)) depth = Math.max(0, depth - 1);
    if (ch === "," && depth === 0) {
      parts.push(current);
      current = "";
    } else current += ch;
  }
  parts.push(current);
  return parts;
}

/**
 * The names bound by the declarators after `export const` (`text` has comments and strings blanked, `start` is just after the keyword): each declarator of a comma
 * list, also over several lines and with arrow functions or objects in the initialisers, and the names inside a binding pattern. A statement ends at a `;` or a line
 * end outside any bracket, unless the line goes on (it ends with an operator or a comma, or the next line begins with one).
 */
function declaredNames(text: string, start: number): string[] {
  const names: string[] = [];
  let depth = 0;
  let declarator = "";
  let inInit = false;
  const flush = (): void => {
    const trimmed = declarator.trim();
    declarator = "";
    inInit = false;
    if (trimmed === "") return;
    if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
      names.push(...patternNames(trimmed));
      return;
    }
    const id = /^([A-Za-z_$][\w$]*)/.exec(trimmed);
    if (id !== null) names.push(id[1] as string);
  };
  let angle = 0;
  // The first token of an initialiser may open type parameters (`<T, U>(x: T) => x`): their commas do not separate declarators.
  let initStart = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i] as string;
    if (ch === ";" && depth === 0) break;
    // The next export statement ends this one, whatever is left open (so each statement is read once).
    if (ch === "e" && text.startsWith("export", i) && !/[\w$]/.test(text[i - 1] ?? "") && !/[\w$]/.test(text[i + 6] ?? "")) break;
    if (ch === "\n" && depth === 0) {
      let p = i - 1;
      while (p >= start && /\s/.test(text[p] as string)) p -= 1;
      let n = i + 1;
      while (n < text.length && /\s/.test(text[n] as string)) n += 1;
      const before = p >= start ? (text[p] as string) : "";
      const after = n < text.length ? (text[n] as string) : "";
      const goesOn = /[,=+\-*/%&|^?:<(.[{!~]/.test(before) || (before === ">" && text[p - 1] === "=") || /[,.?:+\-*/%&|^=(\[`)\]}]/.test(after) || /^(?:in|instanceof)\b/.test(text.slice(n, n + 11));
      if (p >= start && !goesOn) break;
    }
    if (ch === "=" && text[i + 1] === ">") {
      declarator += "=>";
      i += 1;
      continue;
    }
    const opensAngle = ch === "<" && (!inInit || initStart);
    if (initStart && !/\s/.test(ch)) initStart = false;
    if ("({[".includes(ch) || opensAngle) {
      if (ch === "<") angle += 1;
      else depth += 1;
    } else if (")}]".includes(ch)) depth = Math.max(0, depth - 1);
    else if (ch === ">" && angle > 0) angle -= 1;
    if (depth === 0 && angle === 0 && ch === "=" && !inInit) {
      inInit = true;
      initStart = true;
      declarator += " ";
      continue;
    }
    if (depth === 0 && angle === 0 && ch === "," ) {
      flush();
      continue;
    }
    if (!inInit) declarator += ch;
  }
  flush();
  return names;
}

/** The names a JavaScript or TypeScript source exports. */
export function scanExports(source: string): ExportScan {
  const text = stripComments(source, true);
  const withStrings = stripComments(source);
  const names = new Set<string>();
  let opaque = false;
  for (const m of text.matchAll(/\bexport\s+(?:declare\s+)?(?:async\s+)?(?:abstract\s+)?(?:function(?:\s*\*\s*|\s+)|class\s+|interface\s+|type\s+|(?:const\s+)?enum\s+|namespace\s+)([A-Za-z_$][\w$]*)/g)) names.add(m[1] as string);
  // `export const a = 1, b = 2;` and `export const { x, y: z } = obj;` export every name they bind.
  for (const m of text.matchAll(/\bexport\s+(?:declare\s+)?(?:const|let|var)\s+(?!enum\b)/g)) for (const n of declaredNames(text, (m.index ?? 0) + m[0].length)) names.add(n);
  if (/\bexport\s+default\b/.test(text)) names.add("default");
  // `export { a, b as c }`: a list holds no braces, so a missing '}' cannot make the scan run on.
  for (const m of text.matchAll(/\bexport\s*(?:type\s+)?\{([^{}]*)\}/g)) for (const n of entryNames(m[1] ?? "")) names.add(n);
  for (const m of text.matchAll(/\bexport\s*\*\s*as\s+([A-Za-z_$][\w$]*)\s+from/g)) names.add(m[1] as string);
  if (/\bexport\s*\*\s*from/.test(text)) opaque = true;
  // TypeScript's `export = x` and `export import a = require(...)`.
  if (/\bexport\s*=(?!=)/.test(text)) opaque = true;
  for (const m of text.matchAll(/\bexport\s+import\s+([A-Za-z_$][\w$]*)\s*=/g)) names.add(m[1] as string);
  for (const m of text.matchAll(/\b(?:module\.)?exports\.([A-Za-z_$][\w$]*)\s*=/g)) names.add(m[1] as string);
  for (const m of withStrings.matchAll(/\b(?:module\.)?exports\s*\[\s*['"]([^'"]+)['"]\s*\]\s*=(?!=)/g)) names.add(m[1] as string);
  for (const m of withStrings.matchAll(/Object\.defineProperty\(\s*(?:module\.)?exports\s*,\s*['"]([^'"]+)['"]/g)) names.add(m[1] as string);
  // Names added by a call (`Object.assign(module.exports, { a })`) are not listed by the scan.
  if (/\bObject\s*\.\s*(?:assign|defineProperties)\s*\(\s*(?:module\s*\.\s*)?exports\b/.test(text)) opaque = true;
  const assign = /\bmodule\.exports\s*=\s*(\{)?/.exec(text);
  if (assign !== null) {
    if (assign[1] === undefined) opaque = true;
    else {
      const start = assign.index + assign[0].length;
      let depth = 1;
      let end = start;
      while (end < text.length && depth > 0) {
        if (text[end] === "{") depth += 1;
        else if (text[end] === "}") depth -= 1;
        end += 1;
      }
      // Brackets are counted on the text with its strings blanked (a '}' in a string value is not one), the keys are read from the same offsets of the text with its strings.
      const body = text.slice(start, end - 1);
      let level = 0;
      let from = 0;
      const entries: string[] = [];
      for (let i = 0; i <= body.length; i++) {
        const ch = body[i];
        if (ch !== undefined && "({[".includes(ch)) level += 1;
        else if (ch !== undefined && ")}]".includes(ch)) level -= 1;
        if (i === body.length || (ch === "," && level === 0)) {
          entries.push(withStrings.slice(start + from, start + i));
          from = i + 1;
        }
      }
      for (const entry of entries) {
        const trimmed = entry.trim();
        if (trimmed === "") continue;
        if (trimmed.startsWith("...")) {
          opaque = true;
          continue;
        }
        const key = /^(?:async\s+)?(?:get\s+|set\s+)?['"]?([A-Za-z_$][\w$]*)['"]?/.exec(trimmed);
        if (key !== null) names.add(key[1] as string);
      }
    }
  }
  return { names, opaque };
}

export interface ImportRef {
  readonly specifier: string;
  /** Imported names. "*" = everything (namespace import, whole-module require, dynamic import); "default" = the default export. Empty = import for side effects. */
  readonly names: readonly string[];
}

function clauseNames(clause: string): string[] {
  const names: string[] = [];
  let rest = clause.trim().replace(/^type\s+/, "");
  const braces = /\{([^}]*)\}/.exec(rest);
  if (braces !== null) {
    names.push(
      ...(braces[1] ?? "")
        .split(",")
        .map((e) => e.trim().replace(/^type\s+/, ""))
        .filter((e) => e !== "")
        .map((e) => e.replace(/\s+as\s+.*$/, "").trim()),
    );
    rest = rest.replace(braces[0], " ");
  }
  if (/\*\s*as\s+[A-Za-z_$][\w$]*/.test(rest)) {
    names.push("*");
    rest = rest.replace(/\*\s*as\s+[A-Za-z_$][\w$]*/, " ");
  }
  if (/[A-Za-z_$][\w$]*/.test(rest.replace(/,/g, " "))) names.push("default");
  return names;
}

/**
 * Every import of a JavaScript or TypeScript source: `import ... from`, `import "x"`, `export ... from`, `import("x")` and `require("x")`. Structure is read from the
 * text with comments and the insides of strings blanked, so an import written in a comment or inside a string is not one; the specifier is read from the same offsets
 * of the text with its strings kept. Every pattern is bounded (a clause stops at the next `import`, a brace list holds no brace), so the scan is linear.
 */
export function scanImports(source: string): ImportRef[] {
  const text = stripComments(source, true);
  const kept = stripComments(source);
  const refs: ImportRef[] = [];
  // The specifier is a quoted string whose blanked insides are spaces; `index` of its group is where to read it from `kept`.
  const specifierOf = (m: RegExpMatchArray, group: number): string | null => {
    const at = m.indices?.[group];
    if (at === undefined) return null;
    const value = kept.slice(at[0], at[1]);
    return value.includes("${") || value.includes("\n") ? null : value;
  };
  const re = (pattern: string): RegExp => new RegExp(pattern, "dg");
  for (const m of text.matchAll(re("\\bimport(?![\\w$])((?:(?!\\bimport(?![\\w$]))[^'\"`;()])*?)(?<![\\w$])from(?![\\w$])\\s*(['\"])([ ]*)\\2"))) {
    const specifier = specifierOf(m, 3);
    if (specifier !== null) refs.push({ specifier, names: clauseNames(m[1] ?? "") });
  }
  for (const m of text.matchAll(re("\\bimport(?![\\w$])\\s*(['\"])([ ]*)\\1"))) {
    const specifier = specifierOf(m, 2);
    if (specifier !== null) refs.push({ specifier, names: [] });
  }
  for (const m of text.matchAll(re("\\bexport(?![\\w$])\\s*(?:type(?![\\w$])\\s*)?(\\*|\\{[^{}]*\\})(?:\\s*as\\s+[A-Za-z_$][\\w$]*)?\\s*from\\s*(['\"])([ ]*)\\2"))) {
    const specifier = specifierOf(m, 3);
    if (specifier !== null) refs.push({ specifier, names: m[1] === "*" ? ["*"] : clauseNames(m[1] ?? "") });
  }
  // `import("x")` and `import("x", { with: ... })`; a template without a substitution counts as a string.
  for (const m of text.matchAll(re("\\bimport\\s*\\(\\s*(['\"`])([ \\n]*)\\1\\s*[,)]"))) {
    const specifier = specifierOf(m, 2);
    if (specifier !== null) refs.push({ specifier, names: ["*"] });
  }
  for (const m of text.matchAll(re("\\brequire\\s*\\(\\s*(['\"`])([ \\n]*)\\1\\s*\\)"))) {
    const specifier = specifierOf(m, 2);
    if (specifier === null) continue;
    const before = text.slice(Math.max(0, (m.index ?? 0) - 400), m.index ?? 0);
    const destructured = /(?:const|let|var)\s*\{([^}]*)\}\s*=\s*(?:await\s+)?$/.exec(before);
    refs.push({
      specifier,
      names: destructured === null ? ["*"] : (destructured[1] ?? "").split(",").map((e) => e.trim().replace(/\s*[:=].*$/, "")).filter((e) => e !== ""),
    });
  }
  return refs;
}

const SOURCE_SWAPS: Readonly<Record<string, readonly string[]>> = { ".js": [".ts", ".tsx"], ".mjs": [".mts"], ".cjs": [".cts"], ".jsx": [".tsx"] };
const BARE_EXTENSIONS: readonly string[] = [".js", ".mjs", ".cjs", ".ts", ".mts", ".cts", ".tsx", ".jsx"];

/** The repo-relative path a relative import of `fromFile` refers to, found in `tree` (lower-case path to real path), or null (a package, a built-in, a missing file). */
export function resolveRelativeImport(fromFile: string, specifier: string, tree: ReadonlyMap<string, string>): string | null {
  if (!specifier.startsWith(".")) return null;
  // A Windows separator in a relative specifier ('.\\a', '..\\x') is read as '/', and a trailing '/' names the folder's index.
  const joined = posix.normalize(posix.join(posix.dirname(fromFile), specifier.replace(/\\/g, "/"))).replace(/\/+$/, "");
  if (joined.startsWith("../") || joined === "..") return null;
  const ext = posix.extname(joined).toLowerCase();
  const candidates = [joined, ...(SOURCE_SWAPS[ext] ?? []).map((e) => joined.slice(0, -ext.length) + e), ...BARE_EXTENSIONS.map((e) => joined + e), ...BARE_EXTENSIONS.map((e) => `${joined}/index${e}`)];
  for (const candidate of candidates) {
    const real = tree.get(candidate.toLowerCase());
    if (real !== undefined) return real;
  }
  return null;
}

/** The part that owns `path` (a path of the merged tree, compared as it is) by its declared files or folders, or null. */
function ownerOf(path: string, parts: readonly PartDeclaration[]): PartLetter | null {
  const x = path.normalize("NFC").toLowerCase();
  return parts.find((p) => p.files.some((f) => x === f.toLowerCase() || x.startsWith(`${f.toLowerCase()}/`)))?.letter ?? null;
}

const GIT_TIMEOUT_MS = 60_000;
const MAX_FILES = 400;
const MAX_BYTES = 1_000_000;
const READ_CONCURRENCY = 8;

async function readBlob(repoDir: string, commit: string, path: string): Promise<string | null> {
  const shown = await runProcess({ command: "git", args: ["show", `${commit}:${path}`], cwd: repoDir, timeoutMs: GIT_TIMEOUT_MS, maxOutputBytes: MAX_BYTES });
  return shown.exitCode === 0 ? shown.stdout : null;
}

async function inBatches<T, R>(items: readonly T[], size: number, run: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = [];
  for (let i = 0; i < items.length; i += size) out.push(...(await Promise.all(items.slice(i, i + size).map(run))));
  return out;
}

function listed(names: readonly string[], limit = 12): string {
  return names.length === 0 ? "nothing" : names.length > limit ? `${names.slice(0, limit).join(", ")} and ${String(names.length - limit)} more` : names.join(", ");
}

export interface InterfaceCheckInput {
  readonly repoDir: string;
  /** The merge commit (or any commit holding the combined tree). */
  readonly commit: string;
  readonly parts: readonly PartDeclaration[];
  readonly interfaces: readonly PartInterface[];
}

/** Checks the merged tree against the interfaces. Throws when git cannot list or read the tree (the caller records that, and never fails the build for it). */
export async function checkInterfaces(input: InterfaceCheckInput): Promise<InterfaceCheckResult> {
  const mismatches: InterfaceMismatch[] = [];
  const notChecked: string[] = [];
  const listing = await runProcess({ command: "git", args: ["ls-tree", "-r", "--name-only", "-z", input.commit], cwd: input.repoDir, timeoutMs: GIT_TIMEOUT_MS });
  if (listing.exitCode !== 0) throw new Error(`git ls-tree failed: ${listing.stderr.trim().split(/\r?\n/)[0] ?? ""}`);
  const tree = new Map<string, string>();
  for (const path of listing.stdout.split("\0")) if (path !== "") tree.set(path.toLowerCase(), path);

  // 1. Every declared export exists, per providing file.
  const byFile = new Map<string, { provider: PartLetter; file: string; names: Map<string, true>; consumers: Set<PartLetter> }>();
  for (const i of input.interfaces) {
    const key = `${i.provider}|${i.file.toLowerCase()}`;
    const entry = byFile.get(key) ?? { provider: i.provider, file: i.file, names: new Map<string, true>(), consumers: new Set<PartLetter>() };
    for (const e of i.exports) entry.names.set(e.name, true);
    entry.consumers.add(i.consumer);
    byFile.set(key, entry);
  }
  let filesRead = 0;
  for (const entry of byFile.values()) {
    const real = tree.get(entry.file.toLowerCase());
    const declared = [...entry.names.keys()];
    if (real === undefined) {
      mismatches.push({ kind: "missing_file", provider: entry.provider, consumers: [...entry.consumers], file: entry.file, names: declared, detail: `Part ${entry.provider} was to provide ${listed(declared)} in ${entry.file}, and that file is not in the merged code` });
      continue;
    }
    const source = await readBlob(input.repoDir, input.commit, real);
    if (source === null) {
      notChecked.push(`${real} could not be read from the merged code`);
      continue;
    }
    filesRead += 1;
    const scan = scanExports(source);
    const missing = declared.filter((n) => !scan.names.has(n));
    if (missing.length === 0) continue;
    if (scan.opaque) {
      notChecked.push(`${real} re-exports or assigns names the scan cannot list, so ${listed(missing)} could not be checked`);
      continue;
    }
    mismatches.push({
      kind: "missing_export",
      provider: entry.provider,
      consumers: [...entry.consumers],
      file: real,
      names: missing,
      detail: `${real} (Part ${entry.provider}) does not export ${listed(missing)}, which the spec declares for Part ${[...entry.consumers].join(" and Part ")}. It exports: ${listed([...scan.names])}`,
    });
  }

  // 2. Every part's source files import only declared names from another part's files.
  const sources: { readonly path: string; readonly part: PartLetter }[] = [];
  for (const real of tree.values()) {
    const part = ownerOf(real, input.parts);
    if (part !== null && isCheckablePath(real)) sources.push({ path: real, part });
  }
  if (sources.length > MAX_FILES) {
    notChecked.push(`${String(sources.length)} source files are in the parts, so only the first ${String(MAX_FILES)} were scanned for imports`);
    sources.length = MAX_FILES;
  }
  const found = new Map<string, InterfaceMismatch>();
  const read = await inBatches(sources, READ_CONCURRENCY, async (s) => ({ ...s, text: await readBlob(input.repoDir, input.commit, s.path) }));
  for (const file of read) {
    if (file.text === null) {
      notChecked.push(`${file.path} could not be read from the merged code`);
      continue;
    }
    filesRead += 1;
    for (const ref of scanImports(file.text)) {
      const target = resolveRelativeImport(file.path, ref.specifier, tree);
      if (target === null) continue;
      const owner = ownerOf(target, input.parts);
      if (owner === null || owner === file.part) continue;
      const declared = input.interfaces.filter((i) => i.provider === owner && i.consumer === file.part && i.file.toLowerCase() === target.toLowerCase());
      if (declared.length === 0) {
        const key = `undeclared_dependency|${owner}|${file.part}|${target}`;
        const earlier = found.get(key);
        found.set(key, {
          kind: "undeclared_dependency",
          provider: owner,
          consumers: [file.part],
          file: target,
          names: [...new Set([...(earlier?.names ?? []), ...ref.names])],
          detail: earlier?.detail ?? `${file.path} (Part ${file.part}) imports ${target} (Part ${owner}), and the spec declares no interface from Part ${owner} to Part ${file.part} for that file`,
        });
        continue;
      }
      const allowed = new Set(declared.flatMap((d) => d.exports.map((e) => e.name)));
      const extra = ref.names.filter((n) => !allowed.has(n));
      if (extra.length === 0) continue;
      const key = `undeclared_name|${owner}|${file.part}|${target}`;
      const earlier = found.get(key);
      found.set(key, {
        kind: "undeclared_name",
        provider: owner,
        consumers: [file.part],
        file: target,
        names: [...new Set([...(earlier?.names ?? []), ...extra])],
        detail: earlier?.detail ?? `${file.path} (Part ${file.part}) imports ${extra.map((n) => (n === "*" ? "everything (a namespace, whole-module or dynamic import)" : n)).join(", ")} from ${target} (Part ${owner}), but the spec declares only ${listed([...allowed])}`,
      });
    }
  }
  mismatches.push(...found.values());
  return { mismatches, notChecked, filesRead };
}

/** One line per mismatch, for the model seam check's note and the result's warning. */
export function mismatchLines(mismatches: readonly InterfaceMismatch[]): string[] {
  return mismatches.map((m) => `${m.kind}: ${m.detail}`);
}
