// Every file of settings, rules and skills is read through here. A repository can bring a link to anywhere, an endless file or a pipe: only an ordinary file of a sensible size is
// opened, and one that a project brings only if it lies in that project also when its links are followed.

import { closeSync, openSync, readSync, statSync } from "node:fs";
import { sep } from "node:path";
import { full, same } from "../collect/store.ts";

const LARGEST = 2_000_000;
export const inside = (path: string, folder: string): boolean => same(path + sep).startsWith(same(folder.endsWith(sep) ? folder : folder + sep));

/** The text; null: there is no such file; false: it is there and is not read. `within`: the folder that the file must not lead out of. */
export function readSmall(path: string, within?: string, most = LARGEST): string | null | false {
  try {
    const st = statSync(path, { throwIfNoEntry: false });
    if (st === undefined) return null;
    if (!st.isFile() || st.size > most || (within !== undefined && !inside(full(path), full(within)))) return false;
    const fd = openSync(path, "r");
    try {
      // no more than the limit is taken, whatever the size of the file claims
      const held = Buffer.allocUnsafe(most + 1);
      let n = 0;
      for (let got = 1; got > 0 && n <= most; n += got) got = readSync(fd, held, n, held.length - n, null);
      return n > most ? false : held.toString("utf8", 0, n);
    } finally {
      closeSync(fd);
    }
  } catch {
    return false;
  }
}
