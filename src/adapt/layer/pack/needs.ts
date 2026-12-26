// What a part needs, with the line where it says so: other parts, programs and files of the pack, files of the project, tools, sign-ins, services and models, tools of another host.

import { mentions } from "../../mentions.ts";
import { programName, words } from "../../shell.ts";
import forms from "./forms.json" with { type: "json" };
import { HOSTS, PROSE, looseHeader, type Host, type Kind } from "./kinds.ts";
import { lastOf, parentOf } from "./read.ts";
import warn from "./warn.json" with { type: "json" };

export type NeedKind = "part" | "program" | "file" | "project" | "tool" | "service" | "host";
export interface Need {
  readonly what: NeedKind;
  readonly name: string;
  readonly file: string;
  readonly line: number;
  /** The path in the pack, or the number of the part. */
  readonly to?: string;
}

/** Finds the file or folder of the pack that a text means: from the text's own folder, the part's, the folder of its plug-in, the root of the pack, and the AI tool's folder in the pack. */
export class Finder {
  private readonly all: ReadonlyMap<string, unknown>;
  private readonly dirs: ReadonlySet<string>;
  private readonly byName = new Map<string, string | null>();
  private readonly tops: readonly string[];
  constructor(all: ReadonlyMap<string, unknown>, dirs: ReadonlySet<string>) {
    this.all = all;
    this.dirs = dirs;
    for (const p of all.keys()) this.byName.set(lastOf(p), this.byName.has(lastOf(p)) ? null : p);
    this.tops = ["", ...[...dirs].filter((d) => /^\.(?:claude|cursor|codex|gemini|agents|github)$/.test(d))];
  }

  find(name: string, from: string, folder: string): string | undefined {
    const outside = /^(?:[~/]|\$|[A-Za-z]:|\{|%)/.test(name);
    const parts = name.replaceAll("\\", "/").split("/").filter((p) => p !== "" && p !== ".");
    const has = (p: string): boolean => this.all.has(p) || this.dirs.has(p);
    if (!outside) {
      const ups: string[] = [];
      for (let d = parentOf(from); d !== ""; d = parentOf(d)) ups.push(d);
      // `GLOSSARY.md` alone, in a text of a part and not beside it, is the one of the person's project
      const near = parts.length === 1 && folder !== "" && PROSE.test(name);
      for (const base of [...ups.slice(0, 1), folder, ...(near ? [] : [...ups.slice(1), ...this.tops])]) {
        const out = base === "" ? [] : base.split("/");
        let left = false;
        for (const p of parts) if (p !== "..") out.push(p); else if (out.pop() === undefined) left = true;
        if (!left && out.length > 0 && has(out.join("/"))) return out.join("/");
      }
      // a name alone, when only one file is called so
      return parts.length === 1 && !near ? (this.byName.get(parts[0] as string) ?? undefined) : undefined;
    }
    // the place after installing: the pack's own folders stand at the end of it
    const inner = parts.filter((p) => p !== "..");
    for (let i = 1; i < inner.length; i++) for (const base of [folder, ...this.tops]) {
      const p = [...(base === "" ? [] : [base]), ...inner.slice(i)].join("/");
      if (has(p) && (inner.length - i > 1 || base === folder)) return p;
    }
    return undefined;
  }
}

const [KNOWN, USUAL] = [new Set(warn.tools), new Set(warn.usual)];
const MODELS = new RegExp(warn.models, "gi");
/** The first word of each command in a line of shell text. A word that is not known counts only with an option behind it. */
export function toolsOf(line: string, sure: boolean): string[] {
  const out: string[] = [];
  let first = true;
  const all = words(line);
  for (const [i, w] of all.entries()) {
    if (w.op) first = /[;|&(]/.test(w.text);
    else if (first && !/^\w+=/.test(w.text)) {
      const name = programName(w.text);
      const next = all[i + 1];
      if (/^(?:sudo|then|do|else|time|exec|env|if|while|!|\$)$/.test(name)) continue;
      first = false;
      if (USUAL.has(name) || !/^[a-z][\w.+-]*$/.test(w.text)) continue;
      if (KNOWN.has(name) ? sure || next?.op === false : sure && next?.op === false && /^--?[a-z]/i.test(next.text)) out.push(name);
    }
  }
  return out;
}

const HOST_TOOLS = new Map<string, Host[]>();
for (const [host, tools] of Object.entries(forms.tools)) for (const t of tools) HOST_TOOLS.set(t, [...(HOST_TOOLS.get(t) ?? []), host as Host]);
/** The tools the person's own host has, or names in the same way. */
const foreign = (tool: string, host: Host): string | undefined => {
  const hosts = HOST_TOOLS.get(tool);
  return hosts === undefined || hosts.includes(host) ? undefined : HOSTS[hosts[0] as Host].name;
};

export interface Read {
  readonly text: (path: string) => string | null;
  readonly kindOf: (path: string) => Kind | undefined;
  readonly filesNamed: (path: string, folder: string) => ReturnType<typeof filesNamed>;
  /** The part whose text this is. */
  readonly partAt: (path: string) => string | undefined;
  /** Parts by their name in small letters; the nearest one is meant. */
  readonly named: (name: string, from: string) => string | undefined;
  readonly host: Host;
}
export interface Subject {
  readonly id: string;
  readonly path: string;
  /** Its own folder, or "" for a single file. */
  readonly folder: string;
}
const MAX_NEEDS = 400;

/** The files of the pack that a text names, with the line. */
export function filesNamed(text: string, path: string, folder: string, finder: Finder): { readonly name: string; readonly line: number; readonly to?: string }[] {
  const out: { name: string; line: number; to?: string }[] = [];
  const add = (name: string, line: number, known?: string): void => {
    const to = known ?? finder.find(name, path, folder);
    out.push({ name, line, ...(to === undefined ? {} : { to }) });
  };
  for (const m of mentions(text, path, new Set()).list) add(m.name, m.line);
  // folders, and files that are no plain names of files: in marks, as a link, or read by `@`
  text.split("\n").forEach((l, i) => {
    if (l.length <= 4000) for (const m of l.matchAll(/(?:[`"'(]|(?<!\S)@)((?:[~$.{][\w.${}-]*\/)?[\w.-]{1,100}(?:\/[\w.-]{1,100}){0,12})\/?(?=[`"')\s]|$)/g)) {
      const name = m[1] as string;
      if (!name.includes("/") || out.some((o) => o.line === i + 1 && o.name === name)) continue;
      const to = finder.find(name, path, folder);
      if (to !== undefined) add(name, i + 1, to);
    }
  });
  return out;
}

export function needsOf(s: Subject, r: Read): Need[] {
  const out = new Map<string, Need>();
  const todo = [s.path];
  const done = new Set(todo);
  const add = (n: Need): void => {
    const key = `${n.what}|${n.to ?? n.name}`;
    if (!out.has(key) && out.size < MAX_NEEDS) out.set(key, n);
  };
  for (let path = todo.pop(); path !== undefined; path = todo.pop()) {
    const text = r.text(path);
    if (text === null) continue;
    const file = path;
    const part = (name: string, line: number, id = r.named(name, s.path)): void => void (id !== undefined && id !== s.id && add({ what: "part", name, file, line, to: id }));

    for (const f of r.filesNamed(path, s.folder)) {
      const name = f.name;
      const { line, to } = f;
      // `AGENTS.md` in a text is the one of the person's project, not the pack's own
      if (to === undefined || (r.kindOf(to) === 5 && !name.includes("/"))) {
        add({ what: "project", name, file, line });
        continue;
      }
      if (to === s.path) continue;
      const other = r.partAt(to) ?? r.partAt(`${to}/SKILL.md`);
      const kind = r.kindOf(to);
      if (other !== undefined) part(name, line, other);
      else if (kind === 7) add({ what: "program", name, file, line, to });
      else {
        add({ what: "file", name, file, line, to });
        // a text beside it is read with it, so what that one needs the part needs too
        if (kind === 9 && s.folder !== "" && to.startsWith(`${s.folder}/`) && !done.has(to)) done.add(to), todo.push(to);
      }
    }

    const h = looseHeader(text);
    for (const field of ["skills", "agents", "handoffs"]) for (const w of (h.fields[field] ?? "").split(/[\s,[\]"']+/)) if (w.length > 1) part(w.replace(/^[-*]$/, ""), Math.max(1, text.split("\n").findIndex((l) => l.includes(w)) + 1));
    let fence: string | null = null;
    let paper: string | null = null; // inside `<<EOF`
    let goesOn = false;
    for (const [i, l] of text.split("\n").entries()) {
      const line = i + 1;
      if (l.length > 4000) continue;
      const mark = /^\s*(?:`{3,}|~{3,})\s*!?\s*([\w-]*)/.exec(l);
      if (mark !== null) {
        fence = fence === null ? (mark[1] as string).toLowerCase() : null;
        paper = null;
        continue;
      }
      const shell = fence !== null && /^(?:bash|sh|shell|zsh|console|terminal)$/.test(fence);
      if (paper !== null) paper = l.trim() === paper ? null : paper;
      else if (shell && !/^\s*#/.test(l)) {
        if (!goesOn) for (const t of toolsOf(l.replace(/^\s*[$>]\s+/, ""), true)) add({ what: "tool", name: t, file, line });
        goesOn = /\\\s*$/.test(l);
        paper = /<<-?\s*["']?(\w+)/.exec(l)?.[1] ?? null;
      }
      if (fence === null) {
        for (const m of l.matchAll(/`([^`]{2,400})`/g)) for (const t of toolsOf(m[1] as string, l[m.index - 1] === "!")) add({ what: "tool", name: t, file, line });
        for (const m of l.matchAll(/(?:`|\*\*|(?<!\w)["'](?=[\w:]+-)|\[)[/$@]?([\w][\w:. -]{0,80}?)(?:`|\*\*|["']|\])/g)) part(m[1] as string, line);
        for (const m of l.matchAll(/(?<![\w-])([\w][\w:-]{1,60})["'`*]{0,3} (?:sub-?)?(?:skill|agent|command)\b/gi)) part(m[1] as string, line);
      }
      for (const m of l.matchAll(/(?<![\w/.:~)}<-])\/([a-z][\w:-]{1,60})(?![\w/]|\.\w)/gi)) part(m[1] as string, line);
      for (const m of l.matchAll(/(?:subagent_type|agent|skill)["']?\s*[:=]\s*["'`]?([\w:-]{2,60})/gi)) part(m[1] as string, line);
      for (const m of l.matchAll(/\b[A-Z][A-Z0-9_]{0,60}(?:KEY|TOKEN)\b/g)) if (m[0].includes("_")) add({ what: "service", name: m[0], file, line });
      for (const m of l.matchAll(/\bhttps?:\/\/([\w.-]+\.[a-z]{2,24})(?=[:/\s"'`)>]|$)/gi)) add({ what: "service", name: (m[1] as string).toLowerCase(), file, line });
      for (const m of l.matchAll(MODELS)) add({ what: "service", name: m[0].replace(/[.-]+$/, "").toLowerCase(), file, line });
      for (const m of l.matchAll(/\b[A-Za-z]+(?:_[a-z]+|[a-z][A-Z][a-z]+)[A-Za-z_]*\b/g)) {
        const of = foreign(m[0], r.host);
        if (of !== undefined) add({ what: "host", name: `${m[0]} (${of})`, file, line });
      }
    }
  }
  return [...out.values()];
}

/** For each part, how many others it pulls in when its needs are followed to the end. A circle ends by itself. */
export function pulledIn(needs: ReadonlyMap<string, readonly Need[]>): Map<string, string[]> {
  const next = new Map([...needs].map(([id, ns]) => [id, [...new Set(ns.filter((n) => n.what === "part").map((n) => n.to as string))]] as const));
  const out = new Map<string, string[]>();
  for (const id of needs.keys()) {
    const seen = new Set([id]);
    // more than a few hundred is a knot whatever the exact number
    for (const x of seen) for (const y of seen.size > 500 ? [] : (next.get(x) ?? [])) seen.add(y);
    seen.delete(id);
    out.set(id, [...seen]);
  }
  return out;
}
