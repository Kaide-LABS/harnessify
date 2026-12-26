// `adapt pack look FOLDER`: what is in a pack somebody else made, what in it starts by itself, what it needs and what it costs. Only reads. This part runs in the guarded process of worker.ts.
// What starts by itself is found by the same code as in `adapt check-skills` (facts.ts); here stands only which files of a pack it is asked about.

import { dirname, join } from "node:path/posix";
import { jsonFacts, jsonRole, loadCommands, manifestFacts, parseLoose, textFileFacts, type JsonRole, type Report } from "../../facts.ts";
import { commandHits } from "../../screens.ts";
import { rank } from "../../states.ts";
import { show } from "../../text.ts";
import forms from "./forms.json" with { type: "json" };
import { MEDIA, PROSE, SITE, Sorter, headOf, hostOf, isKnownForm, isProgram, isText, promptsInProgram, wordsOf, type Host, type Kind, type Placed } from "./kinds.ts";
import { Finder, filesNamed, needsOf, pulledIn, type Need } from "./needs.ts";
import { LIMITS, PackFiles, gitFacts, lastOf, parentOf, type Limits } from "./read.ts";

export interface Part {
  /** Its path; for a row of a table with its number. */
  readonly id: string;
  readonly kind: Kind;
  readonly name: string;
  readonly path: string;
  readonly line?: number;
  /** Its description, or its first words. */
  readonly says: string;
  /** Tokens in every request while nobody uses it, and when it is used (without the texts it names). Estimates. */
  readonly idle: number;
  readonly used: number;
  /** The one AI tool that reads this place; missing: several do. */
  readonly host?: Host;
  readonly copies: readonly string[];
  readonly translations: number;
  readonly needs: readonly Need[];
  /** Ids of the others it pulls in. */
  readonly pulls: readonly string[];
  readonly licence?: string;
  /** The pack has a list of its parts, and this one is not in it. */
  readonly unlisted?: true;
  /** Only a name and a description, and it speaks to the assistant as to a role: the file does not show which of the two it is. */
  readonly mayBeRole?: true;
}
export interface Starter {
  readonly when: string;
  readonly command: string;
  readonly file: string;
  readonly line: number;
  /** `open`: when the folder of the pack itself is opened in that AI tool. `install`: once it is installed. `placed`: when somebody or an installer puts this file in its place. `use`: with the part. */
  readonly how: "open" | "install" | "placed" | "use";
  /** The gravest finding of check-skills on the command, only for the order on the screen: the gravest first. */
  readonly grave: number;
}
export interface PackLook {
  readonly schema: 1;
  readonly name: string;
  readonly host: Host;
  readonly address?: string;
  readonly commit?: string;
  readonly starters: readonly Starter[];
  /** Files that may start something and could not be read. */
  readonly doubts: readonly string[];
  readonly connectors: readonly { readonly name: string; readonly what: string; readonly file: string; readonly sample?: true }[];
  readonly parts: readonly Part[];
  /** Every file with its kind. */
  readonly files: readonly { readonly path: string; readonly kind: Kind }[];
  /** Characters of text, and how many of them have no place. */
  readonly text: { readonly all: number; readonly loose: number };
  readonly loose: readonly string[];
  readonly closed: readonly { readonly path: string; readonly why: string; readonly text: boolean }[];
  readonly links: readonly { readonly path: string; readonly target: string }[];
  readonly programs: { readonly prompts: number; readonly characters: number; readonly files: readonly string[] };
  /** Settings below folders for tests: they start nothing where they lie. */
  readonly inTests: number;
  /** Why the look is not whole. */
  readonly unfinished: readonly string[];
}

const graveOf = (command: string): number => Math.max(-1, ...commandHits(command.slice(0, 20_000)).map((h) => rank(h.severity)));

/** 2.5 characters of Latin script are about one token; any other sign counts as one. */
export function tokens(text: string): number {
  const other = text.length - text.replace(/[^\u0000-\u024F\u2000-\u22FF]/g, "").length;
  return Math.round((text.length - other) / 2.5) + other;
}

/** Forms in which something starts by itself and that this command only names: by the place, for some also by a word in the file. */
const UNREAD = (forms.unread as readonly { readonly path: string; readonly has?: string }[]).map((u) => ({ path: new RegExp(u.path), has: u.has === undefined ? undefined : new RegExp(u.has, "m") }));
const unreadAt = (path: string): typeof UNREAD => UNREAD.filter((u) => u.path.test(`/${path.toLowerCase()}`));
/** A file that only shows how a setting could look: nothing reads it under this name. */
const isSample = (path: string): boolean => /(?:^|[._-])(?:sample|example|template|dist)(?:[._-]|$)/i.test(lastOf(path));
/** `CLAUDE.md` and `AGENTS.md` as one text under two names: harmless when the other one lies in the pack and was read. */
const sameText = (l: { readonly path: string; readonly target: string }, files: PackFiles): boolean => {
  const [name, target] = [lastOf(l.path), l.target.replaceAll("\\", "/")];
  const at = join(parentOf(l.path), target);
  return ((name === "CLAUDE.md" && lastOf(at) === "AGENTS.md") || (name === "AGENTS.md" && lastOf(at) === "CLAUDE.md")) && !target.startsWith("/") && files.sizes.has(at) && files.text(at) !== null;
};
const AS_ROLE = /(?:^|[\n.!:])[>*_#\s-]{0,20}(?:you are|you're)\b|\u4f60\u662f|\u60a8\u662f/i;
const SETTINGS = forms.settings.map((s) => ({ path: new RegExp(s.path), role: s.role as JsonRole | "market" }));
const roleOf = (path: string): JsonRole | "market" | null => SETTINGS.find((s) => s.path.test(`/${path.toLowerCase()}`))?.role ?? jsonRole(path);
const isObj = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === "object" && !Array.isArray(v);
const LICENCES: readonly (readonly [string, RegExp])[] = [["MIT", /permission is hereby granted, free of charge/i], ["Apache-2.0", /apache license\s+version 2\.0/i], ["AGPL", /gnu affero general public/i], ["LGPL", /gnu lesser general public/i], ["GPL", /gnu general public/i], ["MPL-2.0", /mozilla public license/i], ["CC0", /cc0|creative commons zero/i], ["CC BY-SA", /attribution-sharealike/i], ["CC BY", /creative commons attribution|cc[- ]by/i], ["BSD", /redistribution and use in source and binary forms/i], ["ISC", /permission to use, copy, modify, and\/or distribute/i]];

export interface Asked {
  readonly root: string;
  readonly name: string;
  readonly host: Host;
  readonly limits?: Limits;
  /** After this long nothing more is looked for; what is left out is said. */
  readonly ms?: number;
}

export function lookAtPack(o: Asked, early: (l: PackLook) => void = () => {}): PackLook {
  const begin = Date.now();
  const files = new PackFiles(o.root, o.limits ?? LIMITS);
  const git = gitFacts(o.root);
  const sorter = new Sorter(files);
  const finder = new Finder(files.sizes, files.dirs);
  const unfinished = new Set<string>(files.unlisted.map((u) => `not listed: ${u}`));
  const starters: Starter[] = git.starts.map((s) => ({ ...s, command: show(s.command, 2000, "command"), line: 0, how: "open" as const, grave: graveOf(s.command) }));
  const doubts = new Set<string>();
  /** Links stand last: the short screen names only the first few places. */
  const linked = new Set<string>();
  const connectors: { name: string; what: string; file: string; sample?: true }[] = [];
  const connector = (name: string, what: string, file: string): void => void connectors.push({ name, what, file, ...(isSample(file) ? { sample: true as const } : {}) });
  const parts: Part[] = [];
  const kinds = new Map<string, Placed>();
  const [text, programs] = [{ all: 0, loose: 0 }, { prompts: 0, characters: 0, files: [] as string[] }];
  const loose: string[] = [];
  let inTests = 0;
  const result = (): PackLook => ({
    schema: 1, name: o.name, host: o.host, ...(git.address === undefined ? {} : { address: git.address }), ...(git.commit === undefined ? {} : { commit: git.commit }),
    starters, doubts: [...doubts, ...linked], connectors, parts, files: [...kinds].map(([path, p]) => ({ path, kind: p.kind })), text, loose,
    closed: [...files.closed].map(([path, why]) => ({ path, why, text: isText(path) })), links: files.links, programs, inTests, unfinished: [...unfinished],
  });

  // ---- what starts by itself: settings first, because they also name parts
  const report = (how: Starter["how"], at = ""): Report => ({
    run: (r) => {
      const name = /^to start the connector "((?:[^"\\]|\\.)*)"/.exec(r.when)?.[1];
      if (name !== undefined) return connector(name, show(r.command, 300, "command"), at || r.file);
      if (starters.length < 5000) starters.push({ when: show(r.when, 300), command: show(r.command, 2000, "command"), file: at || r.file, line: r.line, how, grave: graveOf(r.command) });
      else unfinished.add("more commands start by themselves than are listed");
    },
    find: (check, _severity, message, file, _line, quote) => {
      const name = check === 4 ? /^the connector "((?:[^"\\]|\\.)*)" talks to a service/.exec(message)?.[1] : undefined;
      if (name !== undefined && !connectors.some((c) => c.name === name && c.file === (at || file))) connector(name, show(quote ?? "", 300), at || file);
    },
    unfinished: (why, mayRun) => void (mayRun === true && doubts.add(why)),
  });
  /** What the pack lists of itself: for each folder of a plug-in, the paths by what they are. */
  const lists: { readonly base: string; readonly role: string; readonly path: string }[] = [];
  const settings = new Map<string, JsonRole | "market">();
  const read = new Set<string>();
  const examine = (path: string, role: JsonRole | "market", how: Starter["how"]): void => {
    if (read.has(path)) return;
    read.add(path);
    const src = files.text(path);
    if (src === null) return void doubts.add(`${JSON.stringify(path)} ${files.closed.get(path) ?? "could not be read"}`);
    try {
      const v = parseLoose(src);
      const manifest = (entry: unknown, base: string): void => {
        if (base !== "") sorter.bases.add(base);
        for (const n of manifestFacts(entry, path, src, report("install"))) {
          const at = [base, n.path].filter((x) => x !== "" && x !== ".").join("/");
          if (n.role === "command" || n.role === "agent" || n.role === "skills") lists.push({ base, role: n.role, path: at }), at !== "" && sorter.bases.add(at);
          else if (files.sizes.has(at)) examine(at, n.role, "install");
          else doubts.add(`${JSON.stringify(path)} names ${JSON.stringify(at)}, which is not there`);
        }
      };
      if (role === "manifest") manifest(v, dirname(parentOf(path) || ".").replace(/^\.$/, ""));
      else if (role === "market") for (const p of isObj(v) && Array.isArray(v.plugins) ? v.plugins : []) manifest(p, isObj(p) && typeof p.source === "string" ? p.source.replace(/^(?:\.\/)+|^\.$|\/+$/g, "") : "");
      // one editor calls its list of connectors `servers`
      else jsonFacts(role, role === "mcp" && isObj(v) && isObj(v.servers) && v.mcpServers === undefined ? { mcpServers: v.servers } : v, path, src, report(how));
    } catch {
      doubts.add(`${JSON.stringify(path)} could not be read as settings`);
    }
  };
  for (const path of files.sizes.keys()) {
    const role = roleOf(path);
    if (role !== null) settings.set(path, role);
  }
  // the lists first, and a plug-in's own list after the list of plug-ins that names it
  const turn = (role: string): number => (role === "market" ? 0 : role === "manifest" ? 1 : 2);
  for (const [path, role] of [...settings].sort(([, a], [, b]) => turn(a) - turn(b))) {
    if (sorter.isTest(path)) inTests++;
    // a folder such as `hooks` can hold other lists too; those are looked at below, by what is in them
    else if (role !== "hooks" || /(?:^|\/)hooks\.json$/i.test(path) || /"hooks"/.test(files.text(path) ?? '"hooks"')) examine(path, role, /(?:^|\/)\.(?!mcp)[a-z]+\/(?:.*\/)?[^/]+$/i.test(path) && role !== "market" && role !== "manifest" ? "open" : "install");
  }
  // settings that a plug-in brings, and links in a place where an AI tool looks: it would follow them
  for (const p of files.sizes.keys()) if (lastOf(p) === "settings.json" && files.dirs.has([parentOf(p), ".claude-plugin"].filter((x) => x !== "").join("/")) && !sorter.isTest(p)) settings.set(p, "settings"), examine(p, "settings", "install");
  for (const l of files.links) if (!sameText(l, files) && (roleOf(l.path) !== null || isKnownForm(l.path) || /(?:^|\/)(?:\.[a-z]+|hooks|skills|commands|agents)$|(?:^|\/)skills\/[^/]+$|(?:^|\/)\.[a-z]+\/(?:plugins?|extensions|workflows)$/i.test(l.path) || unreadAt(l.path).length > 0)) linked.add(`${JSON.stringify(l.path)} is a link to ${JSON.stringify(l.target)}, and links are not followed`);
  sorter.findFolders();
  early(result());
  for (const l of lists) for (const p of files.sizes.keys()) if (l.role !== "skills" && /\.md$/i.test(p) && (p === l.path || (l.path !== l.base && p.startsWith(`${l.path}/`)))) sorter.named.set(p, l.role === "command" ? 1 : 3);

  // ---- every file and its kind: the known forms first, then what they name, then the rest
  const cache = new Map<string, ReturnType<typeof filesNamed>>();
  const namedIn = (path: string, folder: string): ReturnType<typeof filesNamed> => {
    const key = `${folder}\n${path}`;
    let out = cache.get(key);
    if (out === undefined) cache.set(key, (out = filesNamed(files.text(path) ?? "", path, folder, finder)));
    return out;
  };
  const below = new Map<string, string[]>();
  for (const p of files.sizes.keys()) for (let d = parentOf(p); d !== ""; d = parentOf(d)) below.get(d)?.push(p) ?? below.set(d, [p]);
  const followed = new Set<string>();
  /** Everything these texts name, and what that names in turn. A page of the maker's site leads to the whole site, so it is not followed. A standing text describes the pack for those who work on it, and so do
   * the texts it leads to: a folder or a page of the site that stands there is not read because of it. The other parts go first, so that what they name counts in full. */
  const follow = (from: readonly string[]): void => {
    const isStanding = (p: string): boolean => /^(?:claude|agents|gemini)\.md$/i.test(lastOf(p)) || kinds.get(p)?.kind === 5;
    for (const standing of [false, true]) {
      const todo = from.filter((p) => isStanding(p) === standing);
      for (let p = todo.pop(); p !== undefined && Date.now() < end; p = todo.pop()) {
        if (followed.has(p)) continue;
        followed.add(p);
        if (SITE.test(p) && sorter.owner(p) === "") continue;
        for (const { to } of namedIn(p, sorter.owner(p))) {
          if (to === undefined || (standing && (!files.sizes.has(to) || SITE.test(to)))) continue;
          for (const x of files.sizes.has(to) ? [to] : (below.get(to) ?? []).slice(0, 2000)) if (!sorter.references.has(x)) sorter.references.add(x), PROSE.test(x) && !isStanding(x) && todo.push(x);
        }
      }
    }
  };
  const end = begin + (o.ms ?? 45_000);
  const all = [...files.sizes.keys()].sort();
  const known = all.filter((p) => isKnownForm(p) && !sorter.isTest(p));
  for (const p of known) files.text(p);
  follow(known);
  for (const p of sorter.references) if (!MEDIA.test(p)) files.text(p);
  sorter.findSeries();
  const first = new Set(known);
  const rest = (p: string): number => (first.has(p) ? 0 : PROSE.test(p) ? 1 : 2);
  const isPart = (k: Kind): boolean => k <= 5;
  for (const p of [...all].sort((a, b) => rest(a) - rest(b))) {
    if (!MEDIA.test(p)) files.text(p);
    kinds.set(p, sorter.place(p));
  }
  follow(all.filter((p) => isPart((kinds.get(p) as Placed).kind)));
  for (const p of sorter.references) if ((kinds.get(p)?.kind ?? 0) >= 9) kinds.set(p, sorter.place(p));
  for (const [p, role] of settings) if (!sorter.isTest(p)) kinds.set(p, { kind: role === "market" || role === "manifest" ? 10 : role === "mcp" ? 8 : 6 });

  // ---- settings by what is in them, and texts that start something
  for (const p of all) {
    if (sorter.isTest(p) && !sorter.named.has(p)) continue;
    const src = MEDIA.test(p) ? null : files.text(p);
    // the one place for what starts in a form that is not read; a file that could not be opened counts, whatever stands in it
    if (unreadAt(p).some((u) => u.has === undefined || src === null || u.has.test(src))) doubts.add(`${JSON.stringify(p)} is in a form that this command does not read`);
    if (src === null) continue;
    if (/\.json(?:c|\.\w+)?$/i.test(p) && !read.has(p) && !/lock/i.test(lastOf(p))) {
      const role = /"(?:hooks|statusLine)"\s*:\s*\{|"apiKeyHelper"\s*:/.test(src) ? "settings" : /"mcpServers"\s*:\s*\{/.test(src) ? "mcp" : null;
      if (role !== null) examine(p, role, "placed"), kinds.set(p, { kind: role === "mcp" ? 8 : 6 });
    }
    if (/(?:^|\/)package\.json$/i.test(p)) installs(src, p, starters);
    const { kind } = kinds.get(p) as Placed;
    if (!isPart(kind) || !/\.(?:md|mdc|toml)$/i.test(p)) continue;
    const rendered = /(?:^|\/)skill\.md$/i.test(p) || (kind === 1 && /(?:^|\/)commands?\//i.test(p)) || sorter.named.get(p) === 1;
    const r = report("use");
    if (/\.toml$/i.test(p)) for (const m of src.matchAll(/!\{([^}\n]{1,2000})\}/g)) r.run({ check: 3, when: "when it is called", command: m[1] as string, file: p, line: src.slice(0, m.index).split("\n").length });
    else {
      textFileFacts(src, p, { rendered, agent: kind === 3 }, r);
      if (rendered) loadCommands(src, p, true, r);
    }
  }
  early(result());

  // ---- the text that has no place, and orders that lie in programs
  for (const [p, { kind }] of kinds) {
    const t = MEDIA.test(p) ? null : files.text(p);
    if (isText(p) && files.closed.get(p) !== "is not readable text") {
      const size = t?.length ?? files.sizes.get(p) ?? 0;
      text.all += size;
      if (kind === 11 || t === null) (text.loose += size), loose.push(p);
    } else if (kind === 11) loose.push(p);
    if (t !== null && !sorter.isTest(p) && isProgram(p, t) && !/[._-](?:test|spec)\.\w+$|(?:^|\/)test_[^/]*$/i.test(p)) {
      const found = promptsInProgram(t, p);
      if (found.n > 0) (programs.prompts += found.n), (programs.characters += found.characters), programs.files.push(p);
    }
  }

  // ---- the parts
  const licences = new Map<string, string>();
  for (const p of all) {
    if (!/^(?:licen[cs]e|copying)(?:[-._][\w.-]+)?$/i.test(lastOf(p)) || licences.has(parentOf(p))) continue;
    const src = files.text(p) ?? "";
    licences.set(parentOf(p), LICENCES.find(([, re]) => re.test(src.slice(0, 5000)))?.[0] ?? "its text is not known to this command");
  }
  const licenceOf = (path: string): string | undefined => {
    for (let d = parentOf(path); ; d = parentOf(d)) if (licences.has(d) || d === "") return licences.get(d);
  };
  const isUnlisted = (path: string, kind: Kind): boolean => {
    const role = /(?:^|\/)skill\.md$/i.test(path) ? "skills" : kind === 3 ? "agent" : "command";
    const mine = lists.filter((l) => l.role === role && (l.base === "" || path.startsWith(`${l.base}/`)));
    return mine.length > 0 && !mine.some((l) => l.path === "" || path === l.path || path.startsWith(`${l.path}/`));
  };
  const same = new Map<string, Part>();
  const byPart = new Map<string, string>();
  const translated = new Map<string, number>();
  for (const { translationOf } of kinds.values()) if (translationOf !== undefined) translated.set(translationOf, (translated.get(translationOf) ?? 0) + 1);
  /** First the copy in the form of the person's own tool, then the one that several read. */
  const near = (p: string): number => (hostOf(p) === o.host ? 0 : hostOf(p) === undefined ? 1 : 2);
  const found = [...kinds].filter(([, k]) => isPart(k.kind) && k.translationOf === undefined).sort(([a], [b]) => near(a) - near(b) || a.split("/").length - b.split("/").length || (a < b ? -1 : 1));
  // tables last: a row that begins like a part is a copy of it
  const heads = new Map<string, Part>();
  for (const [path, placed] of [...found.filter(([, k]) => k.rows === undefined), ...found.filter(([, k]) => k.rows !== undefined)]) {
    const licence = licenceOf(path);
    const more = licence === undefined ? {} : { licence };
    if (placed.rows !== undefined) {
      for (const [i, r] of placed.rows.entries()) if (heads.has(r.head) && r.head.length >= 60) (heads.get(r.head)?.copies as string[]).push(`${path}#${i + 1}`);
      else parts.push({ id: `${path}#${i + 1}`, kind: 1, name: r.name, path, ...(r.line === 0 ? {} : { line: r.line }), says: "", idle: 0, used: Math.round(r.length / 2.5), copies: [], translations: 0, needs: [], pulls: [], ...more });
      continue;
    }
    const h = sorter.header(path);
    const isSkill = /^skill\.md$/i.test(lastOf(path));
    const file = lastOf(path).replace(/^\.(?=[^.]+$)/, "").replace(/\.(?:prompt|instructions|agent|chatmode)?\.?(?:md|mdc|txt|toml|prompt)$/i, "");
    const name = h.fields.name || (isSkill || sorter.series.has(path) ? lastOf(parentOf(path)) || o.name : file);
    const key = files.text(path) === null ? path : wordsOf(h.body, name);
    const twin = same.get(key);
    if (twin !== undefined) {
      (twin.copies as string[]).push(path);
      byPart.set(path, twin.id);
      continue;
    }
    const says = h.fields.description || (h.body.split("\n").find((l) => /\p{L}/u.test(l) && !/^\s*(?:<!--|```)/.test(l)) ?? "").replace(/^[#>\s*-]+/, "");
    const host = hostOf(path);
    const own: Part = { id: path, kind: placed.kind, name, path, says: says.slice(0, 1000), idle: placed.kind === 5 ? tokens(h.body) : placed.kind === 2 || placed.kind === 3 ? tokens(`${name}${h.fields.description ?? ""}`) : 0, used: tokens(h.body), ...(host === undefined ? {} : { host }), copies: [], translations: translated.get(path) ?? 0, needs: [], pulls: [], ...(h.fields.license ? { licence: h.fields.license.slice(0, 200) } : more), ...(isUnlisted(path, placed.kind) ? { unlisted: true as const } : {}), ...(placed.kind === 2 && !isKnownForm(path) && h.fields.name && h.fields.description && AS_ROLE.test(h.body.slice(0, 600)) ? { mayBeRole: true as const } : {}) };
    same.set(key, own);
    parts.push(own);
    heads.set(headOf(h.body), own);
    byPart.set(path, own.id);
  }
  early(result());

  // ---- what each part needs
  const names = new Map<string, string[]>();
  for (const [path, id] of byPart) for (const n of new Set([sorter.header(path).fields.name ?? "", /^skill\.md$/i.test(lastOf(path)) || sorter.series.has(path) ? lastOf(parentOf(path)) : lastOf(path).replace(/\..*$/, "")])) if (n.length > 1 && kinds.get(path)?.kind !== 5) names.set(n, [...(names.get(n) ?? []), id === path ? path : `${path}\n${id}`]);
  const shared = (a: string, b: string): number => {
    const [x, y] = [a.split("/"), b.split("/")];
    let n = 0;
    while (n < x.length && x[n] === y[n]) n++;
    return n;
  };
  const named = (name: string, from: string): string | undefined => {
    const all = names.get(name) ?? names.get(name.split(":").at(-1) as string) ?? [];
    const best = all.reduce<string | undefined>((m, p) => (m === undefined || shared(p, from) > shared(m, from) ? p : m), undefined);
    return best?.split("\n").at(-1);
  };
  const needs = new Map<string, Need[]>();
  for (const p of parts) {
    if (p.id !== p.path) continue;
    if (Date.now() > end) {
      unfinished.add("there was no time to look for the needs of every part");
      break;
    }
    needs.set(p.id, needsOf({ id: p.id, path: p.path, folder: /^skill\.md$/i.test(lastOf(p.path)) ? parentOf(p.path) : "" }, { text: (x) => files.text(x), kindOf: (x) => kinds.get(x)?.kind, filesNamed: namedIn, partAt: (x) => byPart.get(x), named, host: o.host }));
  }
  const pulls = pulledIn(needs);
  for (const [i, p] of parts.entries()) if (needs.has(p.id)) parts[i] = { ...p, needs: needs.get(p.id) as Need[], pulls: pulls.get(p.id) as string[] };
  return result();
}

/** Commands that a package manager starts while it installs. */
function installs(src: string, path: string, out: Starter[]): void {
  try {
    const v = JSON.parse(src) as unknown;
    const s = isObj(v) && isObj(v.scripts) ? v.scripts : {};
    for (const k of ["preinstall", "install", "postinstall", "prepare"]) if (typeof s[k] === "string") out.push({ when: `when its packages are installed (${k})`, command: show(s[k] as string, 2000, "command"), file: path, line: src.slice(0, Math.max(0, src.indexOf(`"${k}"`))).split("\n").length, how: "install", grave: graveOf(s[k] as string) });
  } catch {
    // not valid: npm would not read it either
  }
}
