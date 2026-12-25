// Between the sources and the store. It knows no source by name: a source is a file in sources/ that exports `source`.

import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { checkManifest, idOf, seal } from "./seal.ts";
import { Store, replaceFile } from "./store.ts";
import type { Config, Project } from "./store.ts";
import type { Desk, Draft, Envelope, Source } from "./types.ts";

const FOLDER = fileURLToPath(new URL("./sources/", import.meta.url));

export async function loadSource(name: string): Promise<Source | null> {
  if (!/^[a-z][a-z0-9-]{0,30}$/.test(name)) return null;
  const file = ["ts", "mjs"].map((end) => join(FOLDER, `${name}.${end}`)).find((f) => existsSync(f));
  if (file === undefined) return null;
  const { source } = (await import(pathToFileURL(file).href)) as { source: Source };
  if (source.manifest.name !== name) throw new Error(`the source in ${name} calls itself ${source.manifest.name}`);
  checkManifest(source.manifest);
  return source;
}
export async function allSources(): Promise<Source[]> {
  const names = readdirSync(FOLDER).filter((f) => /^[a-z][a-z0-9-]*\.(?:ts|mjs)$/.test(f)).map((f) => f.replace(/\.\w+$/, "")).sort();
  return (await Promise.all(names.map(loadSource))).filter((s) => s !== null);
}

export interface Room { readonly desk: Desk; readonly notes: string[]; /** Writes what the source wants to remember. */ keep(): void }
export function room(store: Store, c: Config, id: string, source: string): Room {
  const p = c.projects[id] as Project;
  const notes: string[] = [];
  const later = new Map<string, unknown>();
  const file = (name: string): string => join(store.dir(id), `${source}-${name}`);
  const desk: Desk = {
    project: p.path, claude: c.claude, git: c.git, key: c.key, since: p.on[source]?.since ?? new Date().toISOString(), file,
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
  store.append(id, sealed);
  return { stored: sealed.length, refused };
}
