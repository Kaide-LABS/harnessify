// What each file of a pack is, decided by how it comes to act and not by what its maker calls it. Where the AI tools look for their files stands in forms.json.

import { sha256 } from "../../../hash.ts";
import { SCRIPT_NAME } from "../../shell.ts";
import forms from "./forms.json" with { type: "json" };
import { lastOf, parentOf, type PackFiles } from "./read.ts";
import warn from "./warn.json" with { type: "json" };

export const KINDS = { 1: "called text", 2: "offered text", 3: "role", 4: "scoped text", 5: "standing text", 6: "starter", 7: "program", 8: "connector", 9: "reference", 10: "about the pack", 11: "loose text" } as const;
export type Kind = keyof typeof KINDS;
export type Host = keyof typeof forms.hosts;
export const HOSTS = forms.hosts;

export interface Header {
  readonly fields: Readonly<Record<string, string>>;
  readonly body: string;
  readonly has: boolean;
}
/** Read line by line and not by a strict reader: a header that is not valid is normal in a pack. What it could start is read by the strict one, see look.ts. */
export function looseHeader(text: string, toml = false): Header {
  const m = toml ? null : (/^\s*---[^\S\n]*\r?\n([^]{0,65536}?)\r?\n---[^\S\n]*(?:\r?\n|$)/.exec(text) ?? /^\s*---[^\S\n]*\r?\n((?:[\w-]{1,60}:[^\n]*\n){1,200})/.exec(text));
  const fields: Record<string, string> = Object.create(null) as Record<string, string>;
  let key = "";
  for (const line of (toml ? text.slice(0, 65536) : (m?.[1] ?? "")).split(/\r?\n/)) {
    const f = (toml ? /^([A-Za-z][\w-]*)\s*=\s*(.*)$/ : /^([A-Za-z][\w-]*)\s*:(.*)$/).exec(line);
    if (f !== null) (key = (f[1] as string).toLowerCase()), (fields[key] = (f[2] as string).trim());
    else if (key !== "" && line.trim() !== "" && !toml) fields[key] = `${fields[key]} ${line.trim()}`;
  }
  for (const k of Object.keys(fields)) fields[k] = (fields[k] as string).replace(/^[>|][+-]?\s+/, "").replace(/^(["']{1,3})([^]*)\1$/, "$2").trim();
  return { fields, body: m === null ? text : text.slice(m[0].length), has: m !== null || (toml && Object.keys(fields).length > 0) };
}

const INSTRUCTION = new RegExp(`(?<!\\w)(?:${warn.instruction.join("|")})(?!\\w)`, "gi");
/** How many instruction words, counted up to `most`. */
export function instructionWords(text: string, most = 3): number {
  let n = 0;
  INSTRUCTION.lastIndex = 0;
  while (n < most && INSTRUCTION.exec(text) !== null) n++;
  return n;
}

export const PROSE = /\.(?:md|mdx|mdc|markdown|txt|rst|adoc|prompt)$/i;
/** Text whose share is counted: prose, tables, and files without an ending or with a dot in front (`.cursorrules`). */
export const isText = (path: string): boolean => PROSE.test(path) || /\.[ct]sv$/i.test(path) || /^\.?[^.]+$/.test(lastOf(path));
export const MEDIA = /\.(?:png|jpe?g|gif|webp|avif|ico|icns|bmp|tiff?|psd|woff2?|ttf|otf|eot|mp[34]|m4a|wav|ogg|webm|mov|avi|pdf|docx?|xlsx?|pptx?|zip|gz|tgz|bz2|xz|7z|tar|wasm|so|dylib|dll|class|pyc|o|a|db|sqlite3?|bin|dat|node)$/i;
const PROGRAM = /\.(?:go|rs|java|kt|kts|swift|c|h|cc|cpp|hpp|cs|m|mm|scala|dart|ex|exs|erl|clj|hs|ml|r|jl|vue|svelte|sol|zig|nu|gd|tcl|sql)$/i;
export const isProgram = (path: string, text: string | null): boolean => SCRIPT_NAME.test(path) || PROGRAM.test(path) || (text?.startsWith("#!") === true && !PROSE.test(path));

const TEST_FOLDER = /^(?:tests?|evals?|fixtures?|__tests__)$|-(?:tests|evals|fixtures)$/i;
const LICENCE = /^(?:licen[cs]e|copying|notice)(?:[-._][\w.-]+)?$/i;
const README = /^readme(?:[-._][\w.-]+)?$/i;
const ABOUT = /^(?:change-?log|changes|history|release-?notes|contributing|contributors|authors|maintainers|governance|code[-_]of[-_]conduct|security|support|roadmap|citation|codeowners|version|third[-_]party[-_\w]*)(?:\.\w+)?$/i;
/** Folders for the maker's own work and for a web site, at any depth. */
export const SITE = /(?:^|\/)(?:docs?|docs?-site|website|site|\.github|\.changeset|\.vscode|\.devcontainer|changelog\.d|changelogs?|\.husky|\.circleci|\.gitlab)\//i;
const LANGUAGE = /^[a-z]{2}(?:[-_][a-z]{2,4})?$/i;

type Form = { readonly path: RegExp; readonly kind: number | string; readonly bare?: number; readonly described?: number; readonly host?: string; readonly exact?: boolean };
const ready = (all: readonly { path: string; exact?: boolean; kind: number | string; bare?: number; described?: number; host?: string }[]): Form[] => all.map((f) => ({ ...f, path: new RegExp(f.path) }));
const [TEXTS, FOLDERS] = [ready(forms.texts), ready(forms.folders)];
const HOST_FOLDERS = Object.entries(forms.hosts).map(([id, h]) => [id as Host, new RegExp(h.folder)] as const);
const formOf = (path: string, all: readonly Form[]): Form | undefined => all.find((f) => f.path.test(f.exact === true ? `/${path}` : `/${path.toLowerCase()}`));
/** The tool that alone reads this place; undefined: several do. */
export const hostOf = (path: string): Host | undefined => HOST_FOLDERS.find(([, re]) => re.test(`/${path.toLowerCase()}`))?.[0] ?? (formOf(path, TEXTS)?.host as Host | undefined);
/** Does its place alone tell that an AI tool reads it? Those are opened first. */
export const isKnownForm = (path: string): boolean => formOf(path, TEXTS) !== undefined;

const everyFile = (pattern: string): boolean => pattern.split(/[\s,"'[\]]+/).some((p) => /^(?:\*|\*\*|(?:\*\*\/|\/)?\*(?:\.\*)?|\/?\*\*(?:\/\*\*)*\/?(?:\*(?:\.\*)?)?|\.\/?)$/.test(p));
/** A rule: always there, with certain files, offered by its description, or only when it is called. */
function ruleKind(f: Header["fields"], form: Pick<Form, "bare" | "described">): Kind {
  const pattern = (f.globs ?? f.paths ?? f.applyto ?? "").replace(/^\[\s*\]$/, "");
  if (/^true\b/i.test(f.alwaysapply ?? "") || f.trigger === "always_on" || everyFile(pattern)) return 5;
  if (pattern !== "") return 4;
  if (f.trigger === "manual") return 1;
  if (f.trigger === "model_decision") return 2;
  return ((f.description ?? "") !== "" ? form.described : form.bare) as Kind;
}

/** One thing in the pack that is not a part: every file has a kind. */
export interface Placed {
  readonly kind: Kind;
  /** The called texts of a table. */
  readonly rows?: readonly { readonly name: string; readonly length: number; readonly line: number; readonly head: string }[];
  /** It says the same as this one in another language. */
  readonly translationOf?: string;
}

export class Sorter {
  readonly files: PackFiles;
  /** Folders that hold a SKILL.md or a text of a series: what lies below belongs to the part. */
  folders = new Set<string>();
  /** Places that a list of plug-ins or a plug-in names: they act wherever they lie, also below a folder called `tests`. */
  readonly bases = new Set<string>();
  /** Named in a manifest, so it acts wherever it lies. */
  readonly named = new Map<string, Kind>();
  /** Texts and data that a part names, directly or through another one. */
  readonly references = new Set<string>();
  readonly series = new Map<string, Placed>();
  private readonly headers = new Map<string, Header>();

  constructor(files: PackFiles) {
    this.files = files;
  }

  /** After the lists of the pack were read, because they decide what is only a test. */
  findFolders(): void {
    this.folders = new Set([...this.files.sizes.keys()].filter((p) => /(?:^|\/)skill\.md$/i.test(p) && !this.isTest(p)).map(parentOf));
  }

  /** Below a folder for tests. The part's own folder does not count: `web-tests/SKILL.md` is a part. */
  isTest(path: string): boolean {
    const dirs = parentOf(path).split("/");
    const own = /(?:^|\/)skill\.md$/i.test(path) ? dirs.length - 1 : this.owner(path) === "" ? -1 : this.owner(path).split("/").length - 1;
    const named = dirs.findLastIndex((_, i) => this.bases.has(dirs.slice(0, i + 1).join("/")));
    return dirs.some((d, i) => i > named && i !== own && TEST_FOLDER.test(d));
  }

  /** The folder of the part it lies in, or "" (also when the pack or a plug-in as a whole is one part: then it only owns what it names, and its `commands` are commands). */
  owner(path: string): string {
    for (let d = parentOf(path); d !== ""; d = parentOf(d)) if (this.folders.has(d) && !this.files.dirs.has(`${d}/.claude-plugin`)) return d;
    return "";
  }

  header(path: string): Header {
    let h = this.headers.get(path);
    if (h === undefined) this.headers.set(path, (h = looseHeader(this.files.text(path) ?? "", /\.toml$/i.test(path))));
    return h;
  }

  /** Five or more sibling folders with a text of the same name and without a header. */
  findSeries(): void {
    const groups = new Map<string, string[]>();
    for (const p of this.files.sizes.keys()) {
      const dir = parentOf(p);
      if (dir === "" || !PROSE.test(p) || README.test(lastOf(p)) || LICENCE.test(lastOf(p)) || ABOUT.test(lastOf(p)) || /^skill\.md$/i.test(lastOf(p)) || this.owner(p) !== "" || this.isTest(p) || SITE.test(p)) continue;
      const key = `${parentOf(dir)}\n${lastOf(p)}`;
      groups.set(key, [...(groups.get(key) ?? []), p]);
    }
    for (const all of groups.values()) {
      if (all.length < 5) continue;
      if (all.filter((p) => LANGUAGE.test(lastOf(parentOf(p)))).length * 2 > all.length) {
        const first = all.find((p) => /^en\b/i.test(lastOf(parentOf(p)))) ?? (all[0] as string);
        for (const p of all) if (p !== first) this.series.set(p, { kind: 11, translationOf: first });
      } else {
        const plain = all.filter((p) => !this.header(p).has && this.files.text(p) !== null);
        if (plain.length >= 5 && plain.filter((p) => instructionWords(this.files.text(p) as string) >= 3).length * 2 >= plain.length) for (const p of all) this.series.set(p, { kind: 1 }), this.folders.add(parentOf(p));
      }
    }
  }

  /** The first that fits. */
  place(path: string): Placed {
    const name = lastOf(path);
    const text = (): string | null => this.files.text(path);
    const named = this.named.get(path);
    const owner = this.owner(path);
    if (named !== undefined) return { kind: /(?:^|\/)readme\.md$/i.test(path) ? 10 : named };
    if (this.isTest(path) || LICENCE.test(name) || README.test(name) || (owner === "" && ABOUT.test(name))) return { kind: 10 };
    const series = this.series.get(path);
    if (series !== undefined) return series.translationOf === undefined ? series : { ...series, kind: this.place(series.translationOf).kind };

    const kindBy = (form: Form): Kind => {
      const f = this.header(path).fields;
      if (form.kind === "rule") return ruleKind(f, form);
      return form.kind === 2 && /^true\b/i.test(f["disable-model-invocation"] ?? "") ? 1 : (form.kind as Kind);
    };
    const known = formOf(path, TEXTS);
    if (known !== undefined) return { kind: kindBy(known) };
    if (isProgram(path, isText(path) || !/\.\w+$/.test(name) ? text() : null)) return { kind: 7 };
    if (MEDIA.test(path)) return { kind: owner !== "" || this.references.has(path) ? 9 : 10 };
    const f = PROSE.test(path) ? this.header(path).fields : {};
    const role = (f.name ?? "") !== "" && (f.description ?? "") !== "" && (f.tools !== undefined || f.model !== undefined || /(?:^|\/)agents\//i.test(path));
    if (owner !== "") return { kind: role ? 3 : 9 };
    if (SITE.test(path)) return { kind: this.references.has(path) ? 9 : 10 };
    // a pattern in the header tells more than the name of the folder: rules often lie in one called `prompts`
    if (f.globs || f.applyto || f.alwaysapply) return { kind: ruleKind(f, { bare: 1, described: 2 }) };
    const folder = formOf(path, FOLDERS);
    if (folder !== undefined) return { kind: kindBy(folder) };
    if (role) return { kind: 3 };
    if ((f.name ?? "") !== "" && (f.description ?? "") !== "") return { kind: 2 };
    const rows = /\.(?:[ct]sv|json)$/i.test(path) ? promptTable(text() ?? "", path) : [];
    if (rows.length > 0) return { kind: 1, rows };
    if (this.references.has(path)) return { kind: 9 };
    // `.gitignore` and the like set up the maker's own tools
    if (/^\.[^.]+$/.test(name)) return { kind: 10 };
    if (PROSE.test(path) || /\.[ct]sv$/i.test(path)) return { kind: 11 };
    // a file for building the pack, unless it is full of orders
    return { kind: (text()?.length ?? 0) >= 400 && !/lock(?:\.\w+)?$|\.(?:s?css|svg|xml)$/i.test(name) && instructionWords(text() as string) >= 3 ? 11 : 10 };
  }
}

/** Rows of a table with quotes as CSV has them, with the line each begins in. */
function* cells(text: string, sign: string): Generator<{ readonly row: string[]; readonly line: number }> {
  let [row, cell, quoted, line, first]: [string[], string, boolean, number, number] = [[], "", false, 1, 1];
  let from = 0;
  for (let i = 0; i <= text.length; i++) {
    const c = text[i];
    if (c === "\n") line++;
    if (quoted) {
      if (c === undefined) return;
      if (c !== '"') continue;
      cell += text.slice(from, i);
      if (text[i + 1] === '"') from = ++i;
      else (quoted = false), (from = i + 1);
    } else if (c === '"' && cell === "" && i === from) (quoted = true), (from = i + 1);
    else if (c === sign || c === "\n" || c === undefined) {
      row.push((cell + text.slice(from, i)).replace(/\r$/, ""));
      [cell, from] = ["", i + 1];
      if (c !== sign) {
        yield { row, line: first };
        [row, first] = [[], line];
      }
    }
  }
}

/** A list of five rows or more in which one column holds orders of 200 characters or more in at least half of them: each row is one called text. */
export function promptTable(text: string, path: string): { name: string; length: number; line: number; head: string }[] {
  let rows: { row: string[]; line: number }[] = [];
  if (/\.json$/i.test(path)) {
    try {
      const v = JSON.parse(text) as unknown;
      const list = Array.isArray(v) ? v : v !== null && typeof v === "object" ? Object.values(v).find((x) => Array.isArray(x) && x.length >= 5) : undefined;
      if (!Array.isArray(list) || !list.every((x) => x !== null && typeof x === "object" && !Array.isArray(x))) return [];
      const keys = [...new Set((list as object[]).slice(0, 50).flatMap((x) => Object.keys(x)))].slice(0, 50);
      rows = (list as Record<string, unknown>[]).map((x) => ({ row: keys.map((k) => (typeof x[k] === "string" ? (x[k] as string) : "")), line: 0 }));
    } catch {
      return [];
    }
  } else rows = [...cells(text, /\.tsv$/i.test(path) ? "\t" : ",")].filter((r) => r.row.some((c) => c !== "")).slice(1);
  if (rows.length < 5) return [];
  const width = Math.min(50, Math.max(...rows.slice(0, 50).map((r) => r.row.length)));
  const columns = Array.from({ length: width }, (_, i) => i);
  const orders = columns.find((i) => rows.filter((r) => (r.row[i]?.length ?? 0) >= 200 && instructionWords(r.row[i] as string, 2) >= 2).length * 2 >= rows.length);
  if (orders === undefined) return [];
  const total = (i: number): number => rows.reduce((n, r) => n + (r.row[i]?.length ?? 0), 0);
  const name = columns.filter((i) => i !== orders && new Set(rows.map((r) => r.row[i] ?? "").filter((x) => x !== "")).size >= rows.length * 0.9).sort((a, b) => total(a) - total(b))[0];
  return rows.filter((r) => (r.row[orders] ?? "") !== "").map((r, i) => ({ name: (name === undefined ? "" : (r.row[name] as string)) || `row ${i + 1}`, length: (r.row[orders] as string).length, line: r.line, head: headOf(r.row[orders] as string) }));
}

/** The same words, whatever the spaces and signs: one part. Of very short texts the name counts too. */
export function wordsOf(body: string, name: string): string {
  const w = body.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
  return sha256(w.length < 40 ? `${name}\n${w}` : w);
}

/** How a text begins: a table that only repeats the beginnings of the parts holds no parts of its own. */
export const headOf = (body: string): string => body.slice(0, 1000).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "").slice(0, 120);

/** Texts of 400 characters or more in a program with three instruction words. Not read: a text put together from pieces, and the notes that Python puts under `def x():`. */
export function promptsInProgram(source: string, path: string): { readonly n: number; readonly characters: number } {
  let [n, characters] = [0, 0];
  const ticks = /\.(?:[cm]?[jt]sx?|go|vue|svelte)$/i.test(path); // elsewhere a backtick opens no text
  for (let i = 0; i < source.length; i++) {
    const c = source[i] as string;
    if (c !== '"' && c !== "'" && !(ticks && c === "`")) continue;
    const sign = c !== "`" && source.startsWith(c.repeat(3), i) ? c.repeat(3) : c;
    let end = i + sign.length;
    while (end < source.length && !source.startsWith(sign, end) && (sign.length === 3 || c === "`" || source[end] !== "\n")) end += source[end] === "\\" ? 2 : 1;
    const text = source.slice(i + sign.length, end);
    const note = sign.length === 3 && /:[^\S\n]*\r?\n\s*$/.test(source.slice(Math.max(0, i - 80), i));
    if (text.length >= 400 && !note && instructionWords(text) >= 3) (n += 1), (characters += text.length);
    // an apostrophe in a comment opens nothing: its line ends first
    if (source.startsWith(sign, end)) i = end + sign.length - 1;
  }
  return { n, characters };
}
