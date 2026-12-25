// The one door to the file system for every path that a scanned piece, a setting or a link can name. Asking for `\\computer\share` or `/net/computer` contacts that computer, and
// Windows then sends the person's sign-in along. So the TEXT of a path decides first, links are followed here one step at a time, and each step is judged before it is asked for.

import { lstatSync, readlinkSync, realpathSync } from "node:fs";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";

/** Folders under which a system connects to the computer that the next name says (automount tables of macOS and Linux). */
const AUTOMOUNT = /^((?:\/system\/volumes\/data)?\/(?:net|hosts?|network(?:\/servers)?|afs|smb|cifs|nfs|misc|coda|ipfs|ipns))(?:\/+([^/]+)|\/*$)/;
/** On Windows these names are devices in every folder. */
const DEVICE_NAME = /(?:^|\/)(?:con|prn|aux|nul|com[\d¹²³]|lpt[\d¹²³])(?:[.:][^/]*)?\s*(?=\/|$)/;

/** Which other computer (or device) a path leads to, by its text alone. null: a place on this computer. A drive letter is the person's own doing, whatever lies behind it. */
export function computerOf(path: string): string | null {
  const p = path.replaceAll("\\", "/").toLowerCase();
  // only slashes, as in a pattern of a shell (`${B##*//}`): the root of this computer
  if (/^\/+$/.test(p)) return null;
  const device = /^(?:\/\/+[?.]|\/\?\?)(?:\/+(.*))?$/s.exec(p);
  if (device !== null) return /^unc\/+([^/]+)/.exec(device[1] ?? "")?.[1] ?? "(device)";
  const share = /^\/\/+([^/]*)/.exec(p);
  if (share !== null) return share[1] as string;
  const mount = AUTOMOUNT.exec(p);
  if (mount !== null) return `${mount[1]}/${mount[2] ?? ""}`;
  return sep === "\\" && DEVICE_NAME.test(p) ? "(device)" : null;
}

/** Is `child` the folder `parent` or in it? By the text. */
export const inside = (child: string, parent: string): boolean => {
  const r = relative(resolve(parent), resolve(child));
  return r === "" || (!r.startsWith(`..${sep}`) && r !== ".." && !isAbsolute(r));
};

/** `/`, `C:\`, `\\computer\share\`. */
const rootOf = (path: string): string => (dirname(path) === path ? path : rootOf(dirname(path)));

/** Thrown in place of asking for a place on another computer. */
export class FarAway extends Error {
  readonly place: string;
  constructor(place: string) {
    super("a place on another computer");
    this.place = place;
  }
}

export interface Door {
  /** By the text alone: would asking for it reach a computer that is not the person's own choice? */
  readonly far: (path: string) => boolean;
  /** The real place, every link followed. Throws `FarAway` before anything there is asked for, and like `realpathSync` when it does not exist. */
  readonly real: (path: string) => string;
  /** The same, but the last part is not followed: for looking at a link itself. */
  readonly place: (path: string) => string;
}

/** The real place of something the PERSON chose (home, project). Only for those: it follows every link. */
export function realOwn(path: string): string {
  try {
    return realpathSync(path);
  } catch {
    return resolve(path);
  }
}

/** `own`: places the person chose. When one of them lies on another computer, that computer is in use already, so paths on it stay open; every other computer stays closed. */
export function door(own: readonly string[]): Door {
  const mine = new Set<string>();
  for (const o of own) {
    const c = computerOf(o);
    if (c === null || c === "(device)") continue;
    mine.add(c);
    // on the way to `/net/server` stands `/net`
    if (c.startsWith("/")) for (let d = dirname(c); d !== "/"; d = dirname(d)) mine.add(`${d}/`);
  }
  const far = (path: string): boolean => [path, resolve(path)].some((p) => {
    const c = computerOf(p);
    return c !== null && !mine.has(c) && !(c === "(device)" && own.some((o) => computerOf(o) === c && inside(p, o)));
  });
  const check = (path: string): string => {
    if (far(path)) throw new FarAway(path);
    return path;
  };
  /** Where a link leads; null: it is none. A folder on the way is asked for once. */
  const links = new Map<string, string | null>();
  const step = (path: string): string | null => {
    let to = links.get(path);
    if (to === undefined) links.set(path, (to = lstatSync(check(path)).isSymbolicLink() ? check(readlinkSync(path)) : null));
    return to;
  };
  const real = (path: string): string => {
    check(path);
    // Windows works out `..` before it asks; other systems do it on the way, after the links
    const start = sep === "\\" || !isAbsolute(path) ? resolve(path) : path;
    let at = rootOf(start);
    const todo = start.slice(at.length).split(sep).reverse();
    for (let part = todo.pop(), n = 0; part !== undefined; part = todo.pop()) {
      if (part === "" || part === ".") continue;
      if (part === "..") {
        at = dirname(at);
        continue;
      }
      const next = join(at, part);
      const to = step(next);
      if (to === null) {
        at = next;
        continue;
      }
      if (++n > 40) throw Object.assign(new Error("too many links"), { code: "ELOOP" });
      const whole = isAbsolute(to) ? check(sep === "\\" ? resolve(at, to) : to) : to;
      if (isAbsolute(to)) at = rootOf(whole);
      todo.push(...whole.slice(isAbsolute(to) ? at.length : 0).split(sep === "\\" ? /[\\/]/ : "/").reverse());
    }
    return at;
  };
  const place = (path: string): string => {
    const p = resolve(check(path));
    return dirname(p) === p ? p : check(join(real(dirname(p)), basename(p)));
  };
  return { far, real, place };
}
