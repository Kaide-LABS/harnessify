// Reads a piece from disk, once: the bytes that are hashed are the bytes that are checked. Links are recorded, never followed. Nothing is executed.

import { createHash } from "node:crypto";
import { closeSync, constants, fstatSync, lstatSync, openSync, opendirSync, readSync, readlinkSync } from "node:fs";
import { join, posix } from "node:path";
import { sha256 } from "../hash.ts";
import { contentHash } from "./hash.ts";
import type { FileHash, Piece } from "./types.ts";

/** Check 11: above these a piece counts as not fully checked. */
export const MAX_FILE = 1024 * 1024;
export const MAX_FILES = 200;
/** Above these no fingerprint is made at all, so nobody can keep the command busy for ever. */
const HARD_FILES = 20_000;
const HARD_BYTES = 512 * 1024 * 1024;
const HARD_DEPTH = 32;
/** Bytes kept in memory for the checks. */
const KEEP_BYTES = 48 * 1024 * 1024;

/** What git itself keeps of the history of a cloned folder. Its settings and hooks (`.git/config`, `.git/hooks`) are read like any file. */
const GIT_STORE = /^\.git\/(?:objects\/|index$|packed-refs$|logs\/|refs\/)/;

export interface ReadFile {
  /** Relative, with forward slashes on every system. */
  readonly path: string;
  /** null when it was too large to be checked. */
  readonly bytes: Buffer | null;
  /** Larger than the checks of words take. It is read all the same because the host takes commands from such a file: a command must not get off the screen by padding. */
  readonly large?: true;
}

export interface Tree {
  readonly hash: string | null;
  readonly files: readonly FileHash[];
  readonly read: readonly ReadFile[];
  readonly links: readonly { readonly path: string; readonly target: string }[];
  readonly unfinished: readonly string[];
}

/** Text as the host reads it (2.1.358, tried out): a byte that is no UTF-8 does not stop it, and settings may be UTF-16 with its mark in front. */
export const hostText = (b: Buffer): string => (b[0] === 0xff && b[1] === 0xfe ? b.toString("utf16le") : b.toString("utf8")).replace(/^\uFEFF/, "");

/** Opens a regular file without following a link and without blocking on a pipe or a device. */
export function readRegular(path: string, onChunk: (b: Buffer) => void): void {
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    if (!fstatSync(fd).isFile()) throw new Error("not a regular file");
    const buf = Buffer.allocUnsafe(256 * 1024);
    for (let n = readSync(fd, buf, 0, buf.length, null); n > 0; n = readSync(fd, buf, 0, buf.length, null)) onChunk(Buffer.from(buf.subarray(0, n)));
  } finally {
    closeSync(fd);
  }
}

export function readTree(piece: Pick<Piece, "path" | "shape" | "text" | "extra">): Tree {
  const files: FileHash[] = [];
  const read: ReadFile[] = [];
  const links: { path: string; target: string }[] = [];
  const unfinished = new Set<string>();
  let whole = true;
  let kept = 0;
  let total = 0;
  const lost = (why: string): void => {
    whole = false;
    unfinished.add(why);
  };

  const one = (rel: string, abs: string): void => {
    const most = piece.shape === "file" || /\.(?:md|json)$/i.test(rel) ? KEEP_BYTES : MAX_FILE;
    const h = createHash("sha256");
    const parts: Buffer[] = [];
    let size = 0;
    try {
      readRegular(abs, (b) => {
        h.update(b);
        size += b.length;
        total += b.length;
        if (total > HARD_BYTES) throw new Error("too much");
        if (size <= most) parts.push(b);
      });
    } catch {
      lost(total > HARD_BYTES ? "it is too large to be fingerprinted" : `the file ${JSON.stringify(rel)} could not be read`);
      return;
    }
    files.push({ path: rel, sha: h.digest("hex"), kind: "file" });
    if (GIT_STORE.test(rel)) return; // fingerprinted, and no text for anybody
    if (size > MAX_FILE) unfinished.add(`the file ${JSON.stringify(rel)} is larger than 1 MB`);
    else if (kept + size > KEEP_BYTES) unfinished.add("it holds more text than the checks read");
    const keep = size <= most && kept + size <= KEEP_BYTES;
    if (keep) kept += size;
    read.push({ path: rel, bytes: keep ? Buffer.concat(parts) : null, ...(size > MAX_FILE ? { large: true as const } : {}) });
  };

  if (piece.shape === "inline") {
    const bytes = Buffer.from(piece.text ?? "", "utf8");
    files.push({ path: ".mcp.json", sha: sha256(bytes), kind: "file" });
    read.push({ path: ".mcp.json", bytes });
  } else if (piece.shape === "file") {
    one(posix.basename(piece.path.replaceAll("\\", "/")), piece.path);
  } else {
    const todo: { rel: string; depth: number }[] = [{ rel: "", depth: 0 }];
    let seen = 0;
    for (let d = todo.pop(); d !== undefined; d = todo.pop()) {
      if (d.depth > HARD_DEPTH) {
        lost("its folders are nested too deeply");
        continue;
      }
      try {
        const dir = opendirSync(join(piece.path, d.rel));
        try {
          for (let e = dir.readSync(); e !== null; e = dir.readSync()) {
            if (++seen > HARD_FILES) break;
            const rel = d.rel === "" ? e.name : `${d.rel}/${e.name}`;
            const abs = join(piece.path, rel);
            // lstat, not the entry's own type: some file systems do not report one
            const st = lstatSync(abs, { throwIfNoEntry: false });
            if (st === undefined) lost(`the file ${JSON.stringify(rel)} could not be read`);
            else if (st.isSymbolicLink()) {
              const target = readlinkSync(abs);
              links.push({ path: rel, target });
              files.push({ path: rel, sha: sha256(target), kind: "link" });
            } else if (st.isDirectory()) todo.push({ rel, depth: d.depth + 1 });
            else if (st.isFile()) one(rel, abs);
            else lost(`${JSON.stringify(rel)} is neither a file nor a folder`);
            if (total > HARD_BYTES) break;
          }
        } finally {
          dir.closeSync();
        }
      } catch {
        lost(d.rel === "" ? "its folder could not be read" : `the folder ${JSON.stringify(d.rel)} could not be read`);
      }
      if (seen > HARD_FILES || total > HARD_BYTES) {
        lost("it is too large to be fingerprinted");
        break;
      }
    }
    if (files.length > MAX_FILES) unfinished.add(`it holds more than ${MAX_FILES} files`);
  }
  if (piece.extra !== undefined) files.push({ path: "(marketplace entry)", sha: sha256(piece.extra), kind: "file" });
  if (files.length === 0 && whole) lost("it is empty");
  return { hash: whole ? contentHash(files) : null, files, read, links, unfinished: [...unfinished] };
}
