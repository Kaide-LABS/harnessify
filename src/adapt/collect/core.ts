// Between the sources and the store. It knows no source by name: a source is a file in sources/ that exports `source`.

import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { filter } from "./filter.ts";
import { checkManifest, idOf, seal } from "./seal.ts";
import { Store, replaceFile } from "./store.ts";
import type { Config, Project } from "./store.ts";
import type { Desk, Draft, Envelope, Source } from "./types.ts";

const FOLDER = fileURLToPath(new URL("./sources/", import.meta.url));

export async function loadSource(name: string): Promise<Source | null> {
  if (!/^[a-z][a-z0-9-]{0,30}$/.test(name)) return null;
  const file = ["ts", "mjs"].map((end) => join(FOLDER, `${name}.${end}`)).find((f) => existsSync(f));
  if (file === undefined) return null;
  const { source } = (await import(pathToFileURL(file).href)) as { source?: Source };
  if (source?.manifest === undefined) throw new Error(`the source in ${name} exports no source`);
  if (source.manifest.name !== name) throw new Error(`the source in ${name} calls itself ${source.manifest.name}`);
  checkManifest(source.manifest);
  return source;
}
/** One that is broken does not hold up the others: it is named. */
export async function loadSources(names: readonly string[]): Promise<{ sources: Source[]; broken: string[] }> {
  const all = await Promise.all(names.map((n) => loadSource(n).catch(() => n)));
  return { sources: all.filter((s) => s !== null && typeof s !== "string"), broken: all.filter((s) => typeof s === "string") };
}
export const allSources = (): ReturnType<typeof loadSources> => loadSources([...new Set(readdirSync(FOLDER).filter((f) => /^[a-z][a-z0-9-]*\.(?:ts|mjs)$/.test(f)).map((f) => f.replace(/\.\w+$/, "")))].sort());

export interface Room { readonly desk: Desk; readonly notes: string[]; /** Writes what the source wants to remember. */ keep(): void }
export function room(store: Store, c: Config, id: string, source: string, go: () => boolean = () => true): Room {
  const p = c.projects[id] as Project;
  const notes: string[] = [];
  const later = new Map<string, unknown>();
  const file = (name: string): string => join(store.dir(id), `${source}-${name}`);
  const owned = new Map<string, boolean>();
  const owns = (folder: string): boolean => {
    let is = owned.get(folder);
    if (is === undefined) owned.set(folder, (is = store.owner(c, folder) === id));
    return is;
  };
  const desk: Desk = {
    project: p.path, claude: c.claude, git: c.git, key: c.key, since: p.on[source]?.since ?? new Date().toISOString(), file, owns, go,
    clean: (text) => {
      try {
        return filter(text, store.names()).text;
      } catch {
        return null;
      }
    },
    isOn: (s) => p.on[s] !== undefined,
    load: (name, empty) => {
      if (later.has(name)) return later.get(name) as typeof empty;
      try {
        return JSON.parse(readFileSync(file(name), "utf8")) as typeof empty;
      } catch {
        return empty; // not there yet, or damaged: begin anew
      }
    },
    save: (name, value) => void later.set(name, value),
    note: (text) => void notes.push(text),
  };
  return { desk, notes, keep: () => later.forEach((value, name) => replaceFile(file(name), JSON.stringify(value))) };
}

/** A message that is recorded as not the person's. */
export const notTheirs = (r: Envelope): boolean => r.kind === "prompt.submitted" && r.author === "automation";
/**
 * Projects that were recorded while a narrower rule said who wrote a message: what `again` now shows to be the person's takes the place of the record that is there, under the same number,
 * consent and time of recording. Nothing is added. It looks again only when there are records of that kind that it has not seen. Gives how many it set right.
 */
export function mend(store: Store, c: Config, id: string, sources: readonly Source[], again: () => Iterable<Draft>): number {
  const mark = join(store.dir(id), "all-mend.json");
  const state = (all: readonly Envelope[]): string => JSON.stringify({ rule: 2, count: all.length, newest: all.reduce((n, r) => (r.recorded_at > n ? r.recorded_at : n), "") });
  const wrong = store.read(id).records.filter(notTheirs);
  if (wrong.length === 0 || (existsSync(mark) && readFileSync(mark, "utf8") === state(wrong))) return 0;
  // a list of words that can not be read stops all of it here: nothing is marked as looked at
  const names = store.names();
  const left = new Map(wrong.map((r) => [r.id, r]));
  const right = new Map<string, Envelope>();
  for (const d of again()) {
    const old = left.get(idOf(c.key, d.key));
    const m = sources.find((s) => s.manifest.name === old?.source.adapter)?.manifest;
    if (old === undefined || m === undefined) continue;
    try {
      right.set(old.id, seal(d, m, { person: old.subject.person, project: id, grant: old.consent.grant, key: c.key, names }, Date.parse(old.recorded_at)));
      left.delete(old.id);
    } catch {
      // the filter or a rule refuses it: the record stays as it is, without words
    }
  }
  store.replace(id, right);
  replaceFile(mark, state([...left.values()]));
  return right.size;
}

export class Off extends Error {}
export const stillOn = (store: Store, id: string, source: string, grant: string | undefined): boolean => store.config()?.projects[id]?.on[source]?.grant === grant;
export interface Taken { stored: number; /** Not stored: the filter could not vouch for them, or they did not fit their manifest. */ refused: number }
/** Seals and stores. One record that can not be sealed does not hold up the others. `check` looks for what is there already; a hook leaves that to the reader. */
export function take(store: Store, c: Config, id: string, source: Source, drafts: Iterable<Draft>, check: boolean): Taken {
  const m = source.manifest;
  const subject = { person: c.person, project: id, grant: (c.projects[id] as Project).on[m.name]?.grant ?? "", key: c.key, names: store.names() };
  const known = check ? new Set(store.read(id).records.map((r) => r.id)) : new Set<string>();
  const forgotten = store.forgotten(id);
  const sealed: Envelope[] = [];
  let refused = 0;
  for (const d of drafts) {
    const key = idOf(c.key, d.key);
    if (known.has(key) || forgotten.has(key)) continue;
    known.add(key);
    try {
      const r = seal(d, m, subject);
      if (Date.parse(r.expires_at) > Date.now()) sealed.push(r);
    } catch {
      refused++;
    }
  }
  // it can have been switched off, or forgotten, while we read
  if (sealed.length > 0 && !stillOn(store, id, m.name, subject.grant)) throw new Off("switched off in the meantime");
  store.append(id, sealed);
  return { stored: sealed.length, refused };
}
