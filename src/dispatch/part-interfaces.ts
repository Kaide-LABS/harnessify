// Interfaces between parts (`build.parallel.interfaceSplit`): a spec may split a phase into parts that depend on each other when it writes down, for
// every cross-part dependency, what the providing part gives the consuming part. This module reads those blocks and decides, from the text alone, whether
// the interface is written down completely. Pure: no files, no git, no model. The same blocks give each builder its promise (`interfaceParagraph`) and the
// seam check what to look for afterwards (`interface-check.ts`).
//
// The blocks sit inside the spec's '## Contract between parts' section, one per providing part and file:
//
//   ### Interface: Part A provides to Part B
//   Provider: Part A
//   Consumer: Part B                (or "Part B, Part C")
//   File: src/store.js
//   Relies on: signature only
//   Exports:
//   - `export function load(filePath: string): Promise<{ nextId: number, notes: Note[] }>` throws: rejects with CorruptNotesError when the file is corrupt
//
// What is refused is listed in docs/osa/swarm-more-parts.md section 8.2. Every refusal is a plain sentence naming the block and the line.

import { CONTRACT_HEADING, NOT_INDEPENDENT_LINE } from "./phase-shape.ts";
import { isSharedFile, normaliseDeclaredPath, pathsOverlap, planPartSplit, type PartDeclaration } from "./part-split.ts";
import { PART_LETTERS, type PartLetter } from "./parts-index.ts";

export type ExportKind = "function" | "class" | "const" | "interface" | "type" | "enum";

export interface InterfaceExport {
  readonly name: string;
  readonly kind: ExportKind;
  /** The backticked declaration as the spec wrote it, whitespace collapsed. */
  readonly declaration: string;
  /** What the export throws or rejects with ("none" when it throws nothing). */
  readonly throws: string;
}

/** One providing part, one file, one consuming part. A block with several consumers gives one of these per consumer. */
export interface PartInterface {
  readonly provider: PartLetter;
  readonly consumer: PartLetter;
  /** Normalised repo-relative path of the file that exports the names. */
  readonly file: string;
  readonly exports: readonly InterfaceExport[];
  /** The block's heading, for reasons. */
  readonly label: string;
}

export type InterfaceReading = { readonly ok: true; readonly interfaces: readonly PartInterface[] } | { readonly ok: false; readonly reason: string };

/** Source files whose exports and imports the seam check can read in code. */
export const CHECKABLE_EXTENSIONS: readonly string[] = [".js", ".mjs", ".cjs", ".jsx", ".ts", ".mts", ".cts", ".tsx"];

export function isCheckablePath(path: string): boolean {
  const lower = path.toLowerCase();
  return CHECKABLE_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

const HEADING = /^(#{1,6})\s/;
const CONTRACT_LINE = new RegExp(`^(#{1,6})\\s*${CONTRACT_HEADING.replace(/^#+\s*/, "").replace(/\s+/g, "\\s+")}\\s*:?\\s*$`, "i");
/** "Interface", "Interface: Part A provides to Part B", "Interface A -> B"; not "Interfaces". */
const BLOCK_HEADING = /^(#{1,6})\s*Interface\b(?!s)\s*[:\-\u2013\u2014]?\s*(.*)$/i;
const KEY_LINE = /^\s*(?:[-*]\s+)?(?:\*\*)?(Provider|Consumers?|File|Relies\s+on|Exports)(?:\*\*)?\s*:(?:\*\*)?\s*(.*)$/i;
const BULLET = /^\s*[-*]\s+(.*)$/;

/** Words that point elsewhere or trail off. An interface that says one of these is not written down. */
const VAGUE_PHRASES: readonly RegExp[] = [
  /\betc\b/i,
  /\band so on\b/i,
  /\band the like\b/i,
  /\bas needed\b/i,
  /\bTBD\b/i,
  /\bTODO\b/i,
  /\bto be (?:decided|defined|determined|agreed)\b/i,
  /\bsee (?:part|the (?:part|spec|code|other))/i,
  /\bas (?:described|above|below|in part|specified elsewhere)\b/i,
  /\bsimilar to\b/i,
  /\bor similar\b/i,
  /\bsomething like\b/i,
  /\bthe usual\b/i,
  /\bwhatever\b/i,
  /\bsame as\b/i,
  /\u2026/,
  /(^|[^.\w$])\.\.\.(?![\w$.{[(])/,
];

/** The text as a reader sees it: full-width and other look-alike letters folded to plain ones, every kind of white space (a no-break space too) as one space. */
function plain(text: string): string {
  return text.normalize("NFKC").replace(/\s+/g, " ");
}

/**
 * The first vague phrase in `text`, or null. `outside` is the part of a line that is not inside a backticked declaration (its lead and its tail): there a `...`
 * is always a trailing off, while inside a declaration it may be a rest parameter.
 */
function vaguePhrase(text: string, outside = ""): string | null {
  const seen = plain(text);
  for (const re of VAGUE_PHRASES) {
    const found = re.exec(seen);
    if (found !== null) return found[0].trim() === "" ? "..." : found[0].trim();
  }
  return plain(outside).includes("...") ? "..." : null;
}

const VAGUE_WHOLE_TYPES = new Set(["any", "unknown", "object", "Object", "Function", "{}", "*", "mixed"]);

/** `(T)` as `T`, repeatedly, when the one pair of parentheses encloses all of the text. */
function unwrapParens(type: string): string {
  let t = type.trim();
  while (t.startsWith("(") && t.endsWith(")") && closing(t, 0) === t.length - 1) t = t.slice(1, -1).trim();
  return t;
}

/** True for a type that promises nothing: `any` anywhere, `object` or an empty `{}` anywhere, or a bare `unknown`, `Function`, in any spelling (spacing, brackets, full-width letters). */
function isVagueType(type: string): boolean {
  const t = plain(type).trim();
  if (t === "") return true;
  // A word followed by ':' is a property name in an object type, not a type.
  if (/(^|[^\w$.])(?:any|object)(?![\w$])(?!\s*\??:)/.test(t)) return true;
  if (/\{\s*\}/.test(t)) return true;
  for (const member of splitTop(splitTop(unwrapParens(t), "|").join("&"), "&")) {
    const m = unwrapParens(member);
    if (VAGUE_WHOLE_TYPES.has(m)) return true;
    if (m !== member.trim() && isVagueType(m)) return true;
  }
  return false;
}

const VAGUE_THROWS = /^(?:various|some|errors?|exceptions?|maybe|\?+|tbd|unknown|n\/a|depends)$/i;

const OPEN = "([{<";
const CLOSE = ")]}>";

/** Splits at `separator` where no bracket is open. `=>` is not a bracket. */
function splitTop(text: string, separator: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let current = "";
  for (let i = 0; i < text.length; i++) {
    const ch = text[i] as string;
    if (ch === ">" && text[i - 1] === "=") {
      current += ch;
      continue;
    }
    if (OPEN.includes(ch)) depth += 1;
    else if (CLOSE.includes(ch)) depth = Math.max(0, depth - 1);
    if (ch === separator && depth === 0) {
      out.push(current);
      current = "";
      continue;
    }
    current += ch;
  }
  out.push(current);
  return out;
}

/** Index of the bracket that closes the one at `open`, or -1. */
function closing(text: string, open: number): number {
  let depth = 0;
  for (let i = open; i < text.length; i++) {
    const ch = text[i] as string;
    if (ch === ">" && text[i - 1] === "=") continue;
    if (OPEN.includes(ch)) depth += 1;
    else if (CLOSE.includes(ch)) {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

/** Index of the first `needle` outside any bracket, or -1. */
function indexTop(text: string, needle: string, from = 0): number {
  let depth = 0;
  for (let i = from; i < text.length; i++) {
    const ch = text[i] as string;
    if (ch === ">" && text[i - 1] === "=") continue;
    if (OPEN.includes(ch)) depth += 1;
    else if (CLOSE.includes(ch)) depth = Math.max(0, depth - 1);
    else if (depth === 0 && text.startsWith(needle, i)) return i;
  }
  return -1;
}

/** Problems with one parameter list (the text between the parentheses). Empty = every parameter has a name and a real type. */
function parameterProblems(list: string, owner: string): string[] {
  const problems: string[] = [];
  const params = splitTop(list, ",").map((p) => p.trim()).filter((p) => p !== "");
  for (const param of params) {
    const colon = indexTop(param, ":");
    const shown = param.length > 40 ? `${param.slice(0, 40)}...` : param;
    if (colon <= 0) {
      problems.push(`${owner} has a parameter without a type ("${shown}")`);
      continue;
    }
    const nameText = param.slice(0, colon).trim().replace(/^\.\.\./, "").replace(/\?$/, "").trim();
    if (!/^[A-Za-z_$][\w$]*$/.test(nameText) && !/^[{[]/.test(nameText)) {
      problems.push(`${owner} has a parameter that is not a name ("${shown}")`);
      continue;
    }
    let type = param.slice(colon + 1);
    const eq = indexTop(type, "=");
    if (eq > 0 && type[eq + 1] !== ">") type = type.slice(0, eq);
    if (isVagueType(type)) problems.push(`${owner} parameter "${nameText}" has the type "${type.trim()}", which promises nothing`);
  }
  return problems;
}

/** Problems with `(params): return` starting at the opening parenthesis of `text`. `needsReturn` false for a constructor. */
function callableProblems(text: string, owner: string, needsReturn: boolean): string[] {
  const open = text.indexOf("(");
  if (open < 0) return [`${owner} has no parameter list in parentheses`];
  const close = closing(text, open);
  if (close < 0) return [`${owner} has an unclosed parameter list`];
  const problems = parameterProblems(text.slice(open + 1, close), owner);
  const rest = text.slice(close + 1).trim().replace(/;$/, "").trim();
  if (needsReturn) {
    if (!rest.startsWith(":")) problems.push(`${owner} has no return type after the parameter list`);
    else if (isVagueType(rest.slice(1))) problems.push(`${owner} returns "${rest.slice(1).trim()}", which promises nothing`);
  }
  return problems;
}

const MEMBER_MODIFIERS = /^(?:(?:public|static|readonly|async|get|set|abstract|override)\s+)+/;

/** Problems with the members written in braces after a class or interface. */
function memberProblems(body: string, owner: string): string[] {
  const problems: string[] = [];
  for (const raw of splitTop(body, ";")) {
    const member = raw.trim().replace(MEMBER_MODIFIERS, "");
    if (member === "") continue;
    const method = /^(constructor|[A-Za-z_$][\w$]*)\s*(?:<[^(]*>)?\s*\(/.exec(member);
    if (method !== null) {
      const name = method[1] as string;
      problems.push(...callableProblems(member.slice(method[0].length - 1), `'${owner}.${name}'`, name !== "constructor"));
      continue;
    }
    const property = /^([A-Za-z_$][\w$]*)\??\s*:\s*(.*)$/.exec(member);
    if (property !== null) {
      if (isVagueType(property[2] ?? "")) problems.push(`'${owner}.${property[1] as string}' has the type "${(property[2] ?? "").trim()}", which promises nothing`);
      continue;
    }
    problems.push(`'${owner}' has a member without a type ("${member.slice(0, 40)}")`);
  }
  return problems;
}

type DeclarationReading = { readonly ok: true; readonly name: string; readonly kind: ExportKind } | { readonly ok: false; readonly problems: readonly string[] };

/** A longer declaration is refused instead of read, so that no parse of one line can take long. */
const MAX_DECLARATION_LENGTH = 8000;

const DECLARATION_HEAD = /^export\s+(?:declare\s+)?(?:async\s+)?(function\*?|abstract\s+class|class|const|let|var|interface|type|enum)\s+([A-Za-z_$][\w$]*)/;

/** Reads one backticked export declaration and says what is missing from it. Pure. */
export function parseExportDeclaration(declaration: string): DeclarationReading {
  const text = declaration.trim();
  if (text.length > MAX_DECLARATION_LENGTH) return { ok: false, problems: [`"${text.slice(0, 50)}..." is longer than ${String(MAX_DECLARATION_LENGTH)} characters, which is too long to be one signature`] };
  if (/^export\s+default\b/.test(text)) return { ok: false, problems: [`"${text.slice(0, 50)}" is a default export; write a named export so consumers can be checked by name`] };
  const head = DECLARATION_HEAD.exec(text);
  if (head === null) return { ok: false, problems: [`"${text.slice(0, 50)}" is not an export declaration (it must begin with 'export function', 'export class', 'export const' and so on, then the name)`] };
  const kindWord = (head[1] as string).replace(/\*$/, "").replace(/\s+/g, " ");
  const name = head[2] as string;
  let rest = text.slice(head[0].length).trim();
  const generics = rest.startsWith("<") ? closing(rest, 0) : -1;
  if (generics > 0) {
    const typeParameters = rest.slice(1, generics);
    if (/(^|[^\w$.])any(?![\w$])/.test(plain(typeParameters))) return { ok: false, problems: [`'${name}' has the type parameter "${typeParameters.trim().slice(0, 40)}", which promises nothing`] };
    rest = rest.slice(generics + 1).trim();
  }
  const owner = `'${name}'`;
  if (kindWord === "function") {
    const problems = callableProblems(rest, owner, true);
    return problems.length > 0 ? { ok: false, problems } : { ok: true, name, kind: "function" };
  }
  if (kindWord === "const" || kindWord === "let" || kindWord === "var") {
    if (!rest.startsWith(":")) return { ok: false, problems: [`${owner} has no type (write 'export const ${name}: <type>')`] };
    const eq = indexTop(rest.slice(1), "=");
    const type = eq >= 0 ? rest.slice(1, 1 + eq) : rest.slice(1);
    return isVagueType(type) ? { ok: false, problems: [`${owner} has the type "${type.trim()}", which promises nothing`] } : { ok: true, name, kind: "const" };
  }
  if (kindWord === "type") {
    const definition = rest.startsWith("=") ? rest.slice(1).trim().replace(/;$/, "") : "";
    return definition === "" || isVagueType(definition) ? { ok: false, problems: [`${owner} has no usable definition (write 'export type ${name} = <type>')`] } : { ok: true, name, kind: "type" };
  }
  // class, abstract class, interface, enum: members in braces.
  const open = indexTopBrace(rest);
  const extendsSomething = /\bextends\b/.test(open >= 0 ? rest.slice(0, open) : rest);
  if (open < 0 || closing(rest, open) < 0) {
    if (kindWord.endsWith("class") && extendsSomething && /\{\s*\}\s*$/.test(rest)) return { ok: true, name, kind: "class" };
    return { ok: false, problems: [`${owner} lists no members in braces (write them: 'export ${kindWord} ${name} { ... }')`] };
  }
  const body = rest.slice(open + 1, closing(rest, open)).trim();
  if (body === "") {
    if (kindWord.endsWith("class") && extendsSomething) return { ok: true, name, kind: "class" };
    return { ok: false, problems: [`${owner} has an empty body, so nothing about it is written down`] };
  }
  if (kindWord === "enum") return { ok: true, name, kind: "enum" };
  const problems = memberProblems(body, name);
  return problems.length > 0 ? { ok: false, problems } : { ok: true, name, kind: kindWord === "interface" ? "interface" : "class" };
}

/** Index of the first `{` outside parentheses, brackets and angle brackets, or -1. */
function indexTopBrace(text: string): number {
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i] as string;
    if (ch === ">" && text[i - 1] === "=") continue;
    if (ch === "{" && depth === 0) return i;
    if ("([<".includes(ch)) depth += 1;
    else if (")]>".includes(ch)) depth = Math.max(0, depth - 1);
  }
  return -1;
}

/**
 * Which lines are inside a fenced code block (the fence lines too), as in Markdown: a fence opens with three or more backticks or tildes and closes with a line of
 * the same character, at least as long, and nothing after it (a line with an info string, or a shorter one, does not close). `unclosedAt` is the index of a fence
 * that never closes, or -1.
 */
function fencedLines(lines: readonly string[]): { readonly fenced: boolean[]; readonly unclosedAt: number } {
  const fenced: boolean[] = [];
  let open: { readonly char: string; readonly length: number; readonly at: number } | null = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? "";
    const mark = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    if (open === null) {
      // A backtick fence's info string holds no backtick: "```js code```" is inline code, not a fence.
      if (mark !== null && !((mark[1] as string).startsWith("`") && (mark[2] ?? "").includes("`"))) {
        open = { char: (mark[1] as string)[0] as string, length: (mark[1] as string).length, at: i };
        fenced.push(true);
        continue;
      }
      fenced.push(false);
      continue;
    }
    fenced.push(true);
    if (mark !== null && (mark[1] as string)[0] === open.char && (mark[1] as string).length >= open.length && (mark[2] ?? "").trim() === "") open = null;
  }
  return { fenced, unclosedAt: open === null ? -1 : open.at };
}

interface ContractSection {
  /** The lines of the section; a line inside a code fence is blank, so that an example written in the spec is read neither as a heading nor as a block. */
  readonly lines: string[];
  /** Why the section cannot be read, or null. */
  readonly problem: string | null;
}

/** The '## Contract between parts' section (headings inside code fences are skipped when finding it, and lines inside fences are blanked), or no lines when there is none. */
function contractLines(specMd: string): ContractSection {
  const lines = specMd.split(/\r?\n/);
  const { fenced, unclosedAt } = fencedLines(lines);
  const never = (at: number): string => `a code fence opened at line ${String(at + 1)} of the spec is never closed, so everything after it is quoted text and the interface blocks cannot be read (close it with a line of the same backticks or tildes)`;
  for (let i = 0; i < lines.length; i++) {
    if (fenced[i] === true) continue;
    const found = CONTRACT_LINE.exec((lines[i] ?? "").trim());
    if (found === null) continue;
    const level = (found[1] ?? "").length;
    const out: string[] = [];
    for (let j = i + 1; j < lines.length; j++) {
      if (fenced[j] === true) {
        out.push("");
        continue;
      }
      const next = lines[j] ?? "";
      const h = HEADING.exec(next);
      if (h !== null && (h[1] ?? "").length <= level) break;
      out.push(next);
    }
    return { lines: out, problem: unclosedAt > i ? never(unclosedAt) : null };
  }
  // An unclosed fence before the heading can hide it: when a line that looks like the heading is inside the fence, say so.
  if (unclosedAt >= 0 && lines.some((l, k) => k > unclosedAt && CONTRACT_LINE.test(l.trim()))) return { lines: [], problem: never(unclosedAt) };
  return { lines: [], problem: null };
}

const MAX_PARTS_VALUE_LENGTH = 300;

/** `text` without its parenthesised notes ("Part A (the parser)"), in one pass; an unclosed '(' keeps the rest as it is. */
function withoutParentheses(text: string): string {
  let out = "";
  let depthStart = -1;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i] as string;
    if (depthStart < 0) {
      if (ch === "(") depthStart = i;
      else out += ch;
    } else if (ch === ")") depthStart = -1;
  }
  return depthStart < 0 ? out : out + text.slice(depthStart);
}

/** Parts named in a Provider: or Consumer: value ("Part A", "A", "Part B, Part C", "Part B and Part C"). Null for any token that is not a part. */
function lettersOf(value: string): PartLetter[] | null {
  // A name is a letter or "Part X": a longer value is no list of parts, and is not scanned (an unclosed '(' repeated must not take quadratic time).
  if (value.length > MAX_PARTS_VALUE_LENGTH) return null;
  const tokens = value.split(/,|;|&|\band\b/i).map((t) => withoutParentheses(t).replace(/[`*]/g, "").trim()).filter((t) => t !== "");
  if (tokens.length === 0) return null;
  const letters: PartLetter[] = [];
  for (const token of tokens) {
    const m = /^(?:Part\s+)?([A-Za-z])$/i.exec(token);
    const letter = (m?.[1] ?? "").toUpperCase();
    if (!(PART_LETTERS as readonly string[]).includes(letter)) return null;
    if (!letters.includes(letter as PartLetter)) letters.push(letter as PartLetter);
  }
  return letters;
}

interface RawBlock {
  readonly label: string;
  readonly lines: readonly string[];
}

function blocksOf(lines: readonly string[]): RawBlock[] {
  const blocks: RawBlock[] = [];
  for (let i = 0; i < lines.length; i++) {
    const heading = BLOCK_HEADING.exec(lines[i] ?? "");
    if (heading === null) continue;
    const level = (heading[1] ?? "").length;
    const body: string[] = [];
    let j = i + 1;
    for (; j < lines.length; j++) {
      const h = HEADING.exec(lines[j] ?? "");
      if (h !== null && (h[1] ?? "").length <= level) break;
      body.push(lines[j] ?? "");
    }
    const label = (heading[2] ?? "").trim() === "" ? `Interface ${String(blocks.length + 1)}` : `Interface: ${(heading[2] ?? "").trim()}`;
    blocks.push({ label, lines: body });
    i = j - 1;
  }
  return blocks;
}

const MAX_PROBLEMS_SHOWN = 3;

function problemSentence(problems: readonly string[]): string {
  const shown = problems.slice(0, MAX_PROBLEMS_SHOWN).join("; ");
  return problems.length > MAX_PROBLEMS_SHOWN ? `${shown}; and ${String(problems.length - MAX_PROBLEMS_SHOWN)} more` : shown;
}

/**
 * Reads every interface block in the spec's contract section. No block at all gives `ok: true` with no interfaces (the parts are independent, as
 * before). Any block that is not written down completely gives `ok: false` with the problems, named by block and line. Pure.
 */
export function parseInterfaces(specMd: string): InterfaceReading {
  const section = contractLines(specMd);
  const blocks = blocksOf(section.lines);
  const interfaces: PartInterface[] = [];
  const problems: string[] = section.problem === null ? [] : [section.problem];
  const seen = new Map<string, string>();
  for (const block of blocks) {
    const where = `'${block.label}'`;
    const found: Record<string, string> = {};
    const exportLines: string[] = [];
    let inExports = false;
    for (const line of block.lines) {
      const key = KEY_LINE.exec(line);
      if (key !== null) {
        const name = (key[1] as string).toLowerCase().replace(/\s+/g, " ").replace(/^consumers$/, "consumer");
        if (name === "exports") {
          inExports = true;
          if ((key[2] ?? "").trim() !== "") exportLines.push((key[2] ?? "").trim());
          continue;
        }
        inExports = false;
        if (name in found) problems.push(`${where} has two '${key[1] as string}:' lines`);
        found[name] = (key[2] ?? "").trim();
        continue;
      }
      const bullet = BULLET.exec(line);
      if (bullet !== null && (inExports || (bullet[1] ?? "").includes("`"))) {
        exportLines.push((bullet[1] ?? "").trim());
        continue;
      }
      if (inExports && line.trim() !== "" && !/^\s{2,}\S/.test(line) && !bullet) inExports = false;
    }
    const before = problems.length;
    const providerLetters = found["provider"] === undefined ? null : lettersOf(found["provider"]);
    const consumerLetters = found["consumer"] === undefined ? null : lettersOf(found["consumer"]);
    if (found["provider"] === undefined) problems.push(`${where} has no 'Provider:' line`);
    else if (providerLetters === null || providerLetters.length !== 1) problems.push(`${where} must name exactly one providing part on its 'Provider:' line (for example 'Provider: Part A'), not "${found["provider"]}"`);
    if (found["consumer"] === undefined) problems.push(`${where} has no 'Consumer:' line`);
    else if (consumerLetters === null) problems.push(`${where} 'Consumer:' must name parts (for example 'Consumer: Part B'), not "${found["consumer"]}"`);
    let file: string | null = null;
    if (found["file"] === undefined) problems.push(`${where} has no 'File:' line`);
    else {
      file = normaliseDeclaredPath(found["file"].split(/\s+/)[0] ?? "");
      if (file === null) problems.push(`${where} names a file Harnessify cannot read ("${found["file"]}")`);
    }
    if (found["relies on"] === undefined) {
      problems.push(`${where} has no 'Relies on:' line (it must say 'Relies on: signature only')`);
    } else if (!/^(?:the\s+)?signatures?\s+only\.?$/i.test(found["relies on"].replace(/[`*]/g, "").trim())) {
      problems.push(`${where} relies on "${found["relies on"].slice(0, 80)}", which is behaviour that is not in the signature, so the consuming part cannot be built against the signature alone`);
    }
    if (exportLines.length === 0) problems.push(`${where} lists no exports`);
    const exports: InterfaceExport[] = [];
    const exportNames = new Set<string>();
    for (const text of exportLines) {
      const span = /`([^`\n]+)`/.exec(text);
      const shown = text.length > 60 ? `${text.slice(0, 60)}...` : text;
      if (span === null) {
        const vague = vaguePhrase(text);
        problems.push(`${where} has an export line that is not one backticked declaration ("${shown}")${vague !== null ? `; "${vague}" says nothing` : ""}`);
        continue;
      }
      const declaration = (span[1] ?? "").replace(/\s+/g, " ").trim();
      const tail = text.slice((span.index ?? 0) + span[0].length);
      const phrase = vaguePhrase(text, text.slice(0, span.index ?? 0) + " " + tail);
      if (phrase !== null) problems.push(`${where} line "${shown}" says "${phrase}", which leaves the interface open`);
      const reading = parseExportDeclaration(declaration);
      if (!reading.ok) {
        problems.push(...reading.problems.map((p) => `${where}: ${p}`));
        continue;
      }
      const throwsClause = /^[\s\u2014\u2013;,.:|-]*throws\s*:\s*(.*)$/i.exec(tail);
      const throwsText = (throwsClause?.[1] ?? "").trim().replace(/\.$/, "").trim();
      if (throwsClause === null || throwsText === "") {
        problems.push(`${where}: '${reading.name}' has no 'throws:' clause (write 'throws: none' when it throws and rejects with nothing)`);
        continue;
      }
      if (VAGUE_THROWS.test(throwsText)) {
        problems.push(`${where}: '${reading.name}' says it throws "${throwsText}", which names no error`);
        continue;
      }
      if (exportNames.has(reading.name)) {
        problems.push(`${where} declares '${reading.name}' twice`);
        continue;
      }
      exportNames.add(reading.name);
      exports.push({ name: reading.name, kind: reading.kind, declaration, throws: throwsText });
    }
    if (problems.length > before || providerLetters === null || consumerLetters === null || file === null) continue;
    const provider = providerLetters[0] as PartLetter;
    for (const consumer of consumerLetters) {
      for (const e of exports) {
        const key = `${provider}|${file.toLowerCase()}|${e.name}`;
        const earlier = seen.get(key);
        if (earlier !== undefined && earlier !== e.declaration) problems.push(`${where}: '${e.name}' in ${file} is declared with two different signatures ("${earlier.slice(0, 50)}" and "${e.declaration.slice(0, 50)}")`);
        seen.set(key, e.declaration);
      }
      interfaces.push({ provider, consumer, file, exports, label: block.label });
    }
  }
  if (problems.length > 0) return { ok: false, reason: problemSentence(problems) };
  return { ok: true, interfaces };
}

export type InterfaceCheck = { readonly ok: true; readonly interfaces: readonly PartInterface[] } | { readonly ok: false; readonly reason: string };

/** The cycle among `edges` (provider to consumer), as a path that ends where it starts, or null. */
export function findCycle(edges: readonly { readonly provider: string; readonly consumer: string }[]): string[] | null {
  const next = new Map<string, string[]>();
  for (const e of edges) {
    const list = next.get(e.provider);
    if (list === undefined) next.set(e.provider, [e.consumer]);
    else list.push(e.consumer);
  }
  const state = new Map<string, 1 | 2>();
  const path: string[] = [];
  const visit = (node: string): string[] | null => {
    state.set(node, 1);
    path.push(node);
    for (const to of next.get(node) ?? []) {
      if (state.get(to) === 1) return [...path.slice(path.indexOf(to)), to];
      if (state.get(to) === undefined) {
        const found = visit(to);
        if (found !== null) return found;
      }
    }
    path.pop();
    state.set(node, 2);
    return null;
  };
  for (const start of [...next.keys()].sort()) {
    if (state.get(start) === undefined) {
      const found = visit(start);
      if (found !== null) return found;
    }
  }
  return null;
}

/**
 * The check a split with interfaces must pass before the parts are built at the same time: every block is written down completely (`parseInterfaces`), its
 * parts are the spec's parts, its file is one the providing part declared and no other part's file, it is a file the seam check can read, and the parts'
 * dependencies have no cycle. A spec with no interface block passes with none. `parts` are the declared parts of an accepted `planPartSplit`. Pure.
 */
export function checkInterfaceSplit(specMd: string, parts: readonly PartDeclaration[]): InterfaceCheck {
  const reading = parseInterfaces(specMd);
  if (!reading.ok) return { ok: false, reason: `The interface between the parts is not written down completely: ${reading.reason}.` };
  const problems: string[] = [];
  for (const i of reading.interfaces) {
    const provider = parts.find((p) => p.letter === i.provider);
    const consumer = parts.find((p) => p.letter === i.consumer);
    if (provider === undefined || consumer === undefined) {
      problems.push(`'${i.label}' names Part ${provider === undefined ? i.provider : i.consumer}, which the spec does not declare`);
      continue;
    }
    if (i.provider === i.consumer) {
      problems.push(`'${i.label}' has Part ${i.provider} provide to itself`);
      continue;
    }
    if (!provider.files.some((f) => pathsOverlap(f, i.file) && (f.toLowerCase() === i.file.toLowerCase() || i.file.toLowerCase().startsWith(`${f.toLowerCase()}/`)))) {
      problems.push(`'${i.label}': ${i.file} is not one of Part ${i.provider}'s files (${provider.files.join(", ")})`);
    }
    const other = parts.find((p) => p.letter !== i.provider && p.files.some((f) => pathsOverlap(f, i.file)));
    if (other !== undefined) problems.push(`'${i.label}': ${i.file} also falls inside Part ${other.letter}'s files, so two parts claim it`);
    if (isSharedFile(i.file)) problems.push(`'${i.label}': ${i.file} is a shared file`);
    if (!isCheckablePath(i.file)) problems.push(`'${i.label}': ${i.file} is not a JavaScript or TypeScript file, so the seam check could not verify the exports afterwards`);
  }
  const cycle = findCycle(reading.interfaces);
  if (cycle !== null) problems.push(`the parts depend on each other in a cycle (${cycle.map((l) => `Part ${l}`).join(" -> ")}), so none of them can be built first against the others' promises`);
  if (problems.length > 0) return { ok: false, reason: `The interface between the parts cannot be used: ${problemSentence(problems)}.` };
  return { ok: true, interfaces: reading.interfaces };
}

/**
 * With `build.parallel.interfaceSplit`: why a spec that splits its parts, and whose interface blocks cannot be used, should be sent back to its author once,
 * or null (a spec that says the parts are not independent is respected; a spec with no block, or a usable one, passes). Pure.
 */
export function fixableInterfaceProblem(specMd: string): string | null {
  const plan = planPartSplit(specMd);
  if (!plan.parallel) return null;
  const checked = checkInterfaceSplit(specMd, plan.parts);
  return checked.ok ? null : `${checked.reason} Write every interface block completely (Provider, Consumer, File, 'Relies on: signature only', and one backticked 'export ...' declaration per name with typed parameters, a return type and 'throws:'), or write '${NOT_INDEPENDENT_LINE}' with a 'Reason:' line.`;
}

/**
 * Names declared across interfaces, for the events' `exports` figure. A block with two consumers is read as one interface per consumer, each holding the same
 * names; a name is counted once per providing file, not once per consumer.
 */
export function exportCount(interfaces: readonly PartInterface[]): number {
  const names = new Set<string>();
  for (const i of interfaces) for (const e of i.exports) names.add(`${i.provider}|${i.file.toLowerCase()}|${e.name}`);
  return names.size;
}

export interface BriefItem {
  /** The other part: the consumer in `provides`, the provider in `consumes`. */
  readonly other: PartLetter;
  readonly file: string;
  readonly exports: readonly { readonly declaration: string; readonly throws: string }[];
}

/** What one part is promised and what it promises, from the spec's blocks. */
export interface PartInterfaceBrief {
  readonly provides: readonly BriefItem[];
  readonly consumes: readonly BriefItem[];
}

/** The brief of part `letter`, or null when no interface involves it. Pure. */
export function partInterfaceBrief(interfaces: readonly PartInterface[], letter: string): PartInterfaceBrief | null {
  const item = (other: PartLetter, i: PartInterface): BriefItem => ({ other, file: i.file, exports: i.exports.map((e) => ({ declaration: e.declaration, throws: e.throws })) });
  const provides = interfaces.filter((i) => i.provider === letter).map((i) => item(i.consumer, i));
  const consumes = interfaces.filter((i) => i.consumer === letter).map((i) => item(i.provider, i));
  return provides.length === 0 && consumes.length === 0 ? null : { provides, consumes };
}

/** A name or path made safe for one prompt line. */
function clean(text: string): string {
  return text.replace(/[\u0000-\u001f\u007f-\u009f]+/g, " ").replace(/\s+/g, " ").trim();
}

function itemLines(items: readonly BriefItem[], side: "provides" | "consumes"): string[] {
  return items.flatMap((item) => [
    side === "consumes" ? `  From Part ${item.other}, file ${clean(item.file)}:` : `  To Part ${item.other}, file ${clean(item.file)}:`,
    ...item.exports.map((e) => `    - ${clean(e.declaration)} (errors: ${clean(e.throws)})`),
  ]);
}

/**
 * The paragraph of a builder turn in a part's worktree that has interfaces (`build.parallel.interfaceSplit`): what the part provides is a promise it keeps
 * exactly, and what it consumes is a promise it codes against, with the provider's code not in the worktree. Pure.
 */
export function interfaceParagraph(letter: string, brief: PartInterfaceBrief): string {
  const out: string[] = [`INTERFACES OF PART ${letter}: the spec's '## Contract between parts' section writes down what this part gives other parts and what it gets from them. The parts are built at the same time, so these are promises, not code you can read.`];
  if (brief.consumes.length > 0) {
    out.push(
      `YOU CONSUME (a promise from another part): ${brief.consumes.map((c) => `Part ${c.other}`).join(" and ")} ${brief.consumes.length === 1 ? "is" : "are"} being built right now in another worktree. ${brief.consumes.length === 1 ? "Its code is" : "Their code is"} NOT in your worktree. Code against exactly these names, signatures and errors, import only these names from those files (named imports only: no namespace import, no whole-module require, no dynamic import), and rely on nothing the signature does not say:`,
      ...itemLines(brief.consumes, "consumes"),
      `For your own tests write a stub or fake that satisfies exactly these signatures, in a file that is one of YOUR files. Do not create, edit or commit the other part's file: it is not yours, and a change to it makes the combine refuse your part. If your tests cannot run unless the module exists at its own path, you may put a temporary stub there to run them, but delete it before you commit and before you finish. If the promise is wrong or leaves out something you need, do not guess: build what it says and record the problem in your hand-over record's open_questions.`,
    );
  }
  if (brief.provides.length > 0) {
    out.push(
      `YOU PROVIDE (a promise to another part): ${brief.provides.map((p) => `Part ${p.other}`).join(" and ")} ${brief.provides.length === 1 ? "is" : "are"} being built right now against exactly this text, without your code. Export exactly these names from exactly these files with exactly these signatures (inputs, outputs and errors). Do not rename, remove or move one, and do not change a parameter or a return shape. More exports are allowed and nobody may rely on them. A name that is missing or renamed makes the seam check fail. If you cannot provide one as written, stop at that name and record it in open_questions instead of changing it:`,
      ...itemLines(brief.provides, "provides"),
    );
  }
  return out.join("\n");
}

/** What the model seam check is told when the merged code breaks a promise. */
export function mismatchNote(lines: readonly string[]): string {
  return [
    "INTERFACE PROMISES BROKEN: the spec's '## Contract between parts' section writes down the interface between the parts, and the merged code does not keep it:",
    ...lines.map((l) => `- ${l}`),
    "The spec's interface is the promise: the providing part must export exactly the declared names from the declared file, and the consuming part may import only declared names. Fix the side that departs from the spec (rename the export back, or change the import), commit, and say what you changed in work_done. Do not change the spec.",
  ].join("\n");
}
