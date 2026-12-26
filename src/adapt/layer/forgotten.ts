// What the person told Adapt to forget is never sent again, although Claude Code's own session files, which the reader reads, still hold it. Kept: for one event the number that the
// record already keeps (collect/store.ts), and for a whole project or everything only the moment, here. No word of the person is in either.

import { createHash } from "node:crypto";
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { idOf } from "../collect/seal.ts";
import { full, replaceFile, same, Store } from "../collect/store.ts";

export const FORGOTTEN = "forgotten.json";
interface Marks { all?: string; projects?: Record<string, string> }
const print = (path: string): string => createHash("sha256").update(same(path)).digest("hex");

/** What a folder keeps when it is renamed or moved on its disk; null: it is not there. */
function itself(path: string): string | null {
  const st = statSync(path, { bigint: true, throwIfNoEntry: false });
  return st?.isDirectory() === true && st.ino !== 0n ? `folder ${st.dev}:${st.ino}` : null;
}

const moments = (v: unknown): boolean => v === undefined || typeof v === "string";
const object = (v: unknown): v is object => typeof v === "object" && v !== null && !Array.isArray(v);
/** Null: the note is there and can not be read. */
function marks(layer: string): Marks | null {
  const file = join(layer, FORGOTTEN);
  if (!existsSync(file)) return {};
  try {
    const m = JSON.parse(readFileSync(file, "utf8")) as Marks;
    if (object(m) && moments(m.all) && (m.projects === undefined || (object(m.projects) && Object.values(m.projects).every(moments)))) return m;
  } catch {
    // below
  }
  return null;
}
export const damaged = (layer: string): boolean => marks(layer) === null;

/**
 * `path`: the project that is forgotten; null: everything. A damaged note does not stop it: what it held can not be known, so it is taken to have held everything until now, and
 * nothing that was typed before is sent from then on.
 */
export function markForgotten(layer: string, path: string | null, now = new Date()): void {
  const at = now.toISOString();
  const m = path === null ? null : marks(layer);
  const folder = path === null ? null : itself(path);
  const next: Marks = path === null ? { all: at } : { ...(m ?? { all: at }), projects: { ...m?.projects, [print(path)]: at, ...(folder === null ? {} : { [print(folder)]: at }) } };
  replaceFile(join(layer, FORGOTTEN), JSON.stringify(next));
}

/** May this still be sent? `key`: the number of the event in Claude Code's file, "" for a record of ours, which is gone with its `forget`. `path`: its project. */
export function forgotten(store: Store, layer: string): (key: string, path: string, at: string) => boolean {
  const m = marks(layer);
  if (m === null) throw new Error(`The note of what you told Adapt to forget can not be read, so nothing is sent. \`adapt forget everything\` clears this. It is ${join(layer, FORGOTTEN)}`);
  const ids = new Set(store.projects().flatMap((id) => [...store.forgotten(id)]));
  let secret = "";
  if (ids.size > 0) {
    try {
      secret = store.config()?.key ?? "";
    } catch {
      // below
    }
    if (secret === "") throw new Error("You told Adapt to forget events, and without its settings it can not tell which. Nothing is sent. `adapt forget everything` clears this");
  }
  return (key, path, at) => {
    if (m.all !== undefined && at <= m.all) return true;
    if (key !== "" && ids.size > 0 && ids.has(idOf(secret, key))) return true;
    // also a folder below a project that was forgotten
    for (let here = full(path); m.projects !== undefined; here = dirname(here)) {
      const folder = itself(here);
      // under this name, or as this folder under another name
      if ([here, folder].some((n) => n !== null && at <= (m.projects?.[print(n)] ?? ""))) return true;
      if (dirname(here) === here) break;
    }
    return false;
  };
}

/** Changes with every `forget`: a `read` that is open meanwhile must not go on with what it read before. */
export function stamp(store: Store, layer: string): string {
  const file = join(layer, FORGOTTEN);
  return JSON.stringify([existsSync(file) ? readFileSync(file, "utf8") : "", store.projects().map((id) => [...store.forgotten(id)])]);
}
