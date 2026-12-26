// The names in a pack, and its texts within fixed limits. All names first, then file after file. Links are named and never followed; nothing is started or written.

import { lstatSync, opendirSync, readlinkSync } from "node:fs";
import { join } from "node:path";
import { hostText, readRegular } from "../../tree.ts";

const MB = 1024 * 1024;
export interface Limits {
  /** Files opened, bytes in all, bytes of one file. */
  readonly files: number;
  readonly bytes: number;
  readonly each: number;
  readonly names: number;
  /** For listing and opening together. */
  readonly ms: number;
}
export const LIMITS: Limits = { files: 20_000, bytes: 200 * MB, each: 20 * MB, names: 300_000, ms: 25_000 };
const MAX_DEPTH = 64;

export const parentOf = (path: string): string => path.slice(0, Math.max(0, path.lastIndexOf("/")));
export const lastOf = (path: string): string => path.slice(path.lastIndexOf("/") + 1);

export class PackFiles {
  readonly root: string;
  /** Path with forward slashes, and the size. */
  readonly sizes = new Map<string, number>();
  readonly dirs = new Set<string>();
  readonly links: { readonly path: string; readonly target: string }[] = [];
  /** What was not opened, and why. */
  readonly closed = new Map<string, string>();
  /** Folders that could not be listed, or the reason why the list of names ends early. */
  readonly unlisted: string[] = [];
  private readonly texts = new Map<string, string | null>();
  private readonly limits: Limits;
  private readonly end: number;
  private opened = 0;
  private bytes = 0;

  constructor(root: string, limits: Limits = LIMITS) {
    this.root = root;
    this.limits = limits;
    this.end = Date.now() + limits.ms;
    this.list();
  }

  place(path: string): string {
    return join(this.root, ...path.split("/"));
  }

  private list(): void {
    const todo = [{ dir: "", depth: 0 }];
    let n = 0;
    // folders near the top first, so that a deep heap of files can not push them out
    for (let i = 0; i < todo.length; i++) {
      const { dir, depth } = todo[i] as { dir: string; depth: number };
      try {
        const d = opendirSync(this.place(dir));
        try {
          for (let e = d.readSync(); e !== null; e = d.readSync()) {
            if (++n > this.limits.names || Date.now() > this.end) return void this.unlisted.push(`the names after the first ${n - 1}: there are too many`);
            const path = dir === "" ? e.name : `${dir}/${e.name}`;
            const st = lstatSync(this.place(path), { throwIfNoEntry: false });
            if (st === undefined) this.closed.set(path, "could not be read");
            else if (st.isSymbolicLink()) this.links.push({ path, target: readlinkSync(this.place(path)) });
            else if (st.isDirectory()) {
              if (e.name.toLowerCase() === ".git") {
                if (dir !== "") this.unlisted.push(`${path}: git's own folder inside the pack, which can hold programs that git starts`);
                continue;
              }
              this.dirs.add(path);
              if (depth < MAX_DEPTH) todo.push({ dir: path, depth: depth + 1 });
              else this.unlisted.push(`the folder ${path}: nested too deeply`);
            } else if (st.isFile()) this.sizes.set(path, st.size);
            else this.closed.set(path, "is neither a file nor a folder");
          }
        } finally {
          d.closeSync();
        }
      } catch {
        this.unlisted.push(`the folder ${dir === "" ? "itself" : dir}: it could not be read`);
      }
    }
  }

  /** The text of a file; null when it is none or was not opened (then the reason stands in `closed`). */
  text(path: string): string | null {
    const known = this.texts.get(path);
    if (known !== undefined) return known;
    const size = this.sizes.get(path);
    if (size === undefined) return null;
    const l = this.limits;
    const why = size > l.each ? `is larger than ${Math.round(l.each / MB)} MB` : this.opened >= l.files ? `comes after the first ${l.files} files` : this.bytes + size > l.bytes ? `comes after the first ${Math.round(l.bytes / MB)} MB` : Date.now() > this.end ? "was not reached in time" : undefined;
    let out: string | null = null;
    if (why !== undefined) this.closed.set(path, why);
    else {
      this.opened++;
      const parts: Buffer[] = [];
      let got = 0;
      try {
        readRegular(this.place(path), (b) => {
          if ((got += b.length) > l.each) throw new Error("it grew");
          parts.push(b);
        });
        const b = Buffer.concat(parts);
        // a picture or a program under a wrong name is no text; UTF-16 with its mark in front is
        out = b.subarray(0, 4096).includes(0) && !(b[0] === 0xff && b[1] === 0xfe) ? null : hostText(b);
        if (out === null) this.closed.set(path, "is not readable text");
      } catch {
        this.closed.set(path, "could not be read");
      }
      this.bytes += got;
    }
    this.texts.set(path, out);
    return out;
  }
}

/** Address and commit of a cloned folder, and what git would start in it. Only `.git` of the folder itself, a few small files. */
export function gitFacts(root: string): { readonly address?: string; readonly commit?: string; readonly starts: readonly { readonly when: string; readonly command: string; readonly file: string }[] } {
  /** Every step on the way has to be a real folder: a link could lead to another computer. */
  const real = (path: string): boolean => path.split("/").every((_, i, all) => lstatSync(join(root, ".git", ...all.slice(0, i)), { throwIfNoEntry: false })?.isDirectory() === true);
  const small = (path: string): string => {
    try {
      const at = join(root, ".git", path);
      const st = real(path) ? lstatSync(at, { throwIfNoEntry: false }) : undefined;
      if (st?.isFile() !== true || st.size > MB) return "";
      const parts: Buffer[] = [];
      readRegular(at, (b) => void parts.push(b));
      return Buffer.concat(parts).toString("utf8");
    } catch {
      return "";
    }
  };
  if (!real("x")) return { starts: [] };
  const config = small("config");
  const head = small("HEAD").trim();
  const ref = /^ref: (refs\/[\w./-]+)$/.exec(head)?.[1];
  const commit = ref === undefined || ref.includes("..") ? head : small(ref).trim() || (small("packed-refs").split("\n").find((l) => l.endsWith(` ${ref}`)) ?? "").slice(0, 40);
  const address = /^\s*url\s*=\s*(\S.*)$/m.exec(config)?.[1];
  const starts: { when: string; command: string; file: string }[] = [];
  for (const m of config.matchAll(/^\s*(fsmonitor|sshCommand|hooksPath|pager|editor|clean|smudge|process|textconv)\s*=\s*(\S.*)$/gim)) if (!/^(?:true|false|\/dev\/null)$/i.test(m[2] as string)) starts.push({ when: "when git is used in this folder", command: `${m[1]} = ${m[2]}`, file: ".git/config" });
  try {
    if (!real("hooks/x")) throw new Error("no such folder");
    const d = opendirSync(join(root, ".git", "hooks"));
    try {
      for (let e = d.readSync(), n = 0; e !== null && n < 1000; e = d.readSync(), n++) if (!e.name.endsWith(".sample")) starts.push({ when: `when git is used in this folder (${e.name})`, command: `.git/hooks/${e.name}`, file: `.git/hooks/${e.name}` });
    } finally {
      d.closeSync();
    }
  } catch {
    // no such folder
  }
  return { ...(address === undefined ? {} : { address }), ...(/^[0-9a-f]{40,64}$/.test(commit) ? { commit } : {}), starts };
}
