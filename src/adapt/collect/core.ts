// Between the sources and the store. It knows no source by name: a source is a file in sources/ that exports `source`.

import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { memo } from "./form.ts";
import { checkManifest, idOf, seal } from "./seal.ts";
import { replaceFile } from "./store.ts";
import type { Config, Project, Store } from "./store.ts";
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
  let names: readonly string[] | undefined;
  const desk: Desk = {
    project: p.path, claude: c.claude, git: c.git, key: c.key, since: p.on[source]?.since ?? new Date().toISOString(), owns, go,
    // a list that can not be read stops all of it
    get names() {
      return (names ??= store.names());
    },
    isOn: (s) => p.on[s] !== undefined,
    load: (name, empty) => {
      if (later.has(name)) return later.get(name) as typeof empty;
      try {
        const found = JSON.parse(readFileSync(file(name), "utf8")) as typeof empty;
        memo(found);
        return found;
      } catch {
        return empty; // not there yet, damaged, or of an earlier form: begin anew
      }
    },
    save: (name, value) => void later.set(name, value),
    note: (text) => void notes.push(text),
  };
  return { desk, notes, keep: () => later.forEach((value, name) => replaceFile(file(name), memo(value))) };
}

/** A message that is recorded as not the person's. */
export const notTheirs = (r: Envelope): boolean => r.kind === "prompt.submitted" && r.author === "automation";
export class Off extends Error {}
export const stillOn = (store: Store, id: string, source: string, grant: string | undefined): boolean => store.config()?.projects[id]?.on[source]?.grant === grant;
export interface Taken { stored: number; /** Not stored, because they did not fit the form. */ refused: number }
/** Seals and stores. One record that can not be sealed does not hold up the others. `check` looks for what is there already; a hook leaves that to the reader. */
export function take(store: Store, c: Config, id: string, source: Source, drafts: Iterable<Draft>, check: boolean): Taken {
  const m = source.manifest;
  const grant = (c.projects[id] as Project).on[m.name]?.grant ?? "";
  store.names(); // a list of words that can not be read stops it: a message with such a word must get no label
  const known = check ? new Set(store.read(id).records.map((r) => r.id)) : new Set<string>();
  const forgotten = store.forgotten(id);
  const sealed: Envelope[] = [];
  let refused = 0;
  for (const d of drafts) {
    const key = idOf(c.key, d.key);
    if (known.has(key) || forgotten.has(key)) continue;
    known.add(key);
    try {
      const r = seal(d, m, c.key);
      if (Date.parse(r.expires_at) > Date.now()) sealed.push(r);
    } catch {
      refused++;
    }
  }
  // it can have been switched off, or forgotten, while we read
  if (sealed.length > 0 && !stillOn(store, id, m.name, grant)) throw new Off("switched off in the meantime");
  store.append(id, sealed);
  return { stored: sealed.length, refused };
}
