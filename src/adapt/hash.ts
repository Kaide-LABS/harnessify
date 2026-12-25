// The pin of a piece (A6): a list of (relative path, SHA-256) sorted by path, hashed again into one content hash.

import { sha256 } from "../hash.ts";
import type { FileHash } from "./types.ts";

const byPath = (a: FileHash, b: FileHash): number => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0);

/** Each entry is written as JSON, so no file name can imitate the border between two entries. A link counts as a link: its target text is hashed, never the target. */
export const contentHash = (files: readonly FileHash[]): string => sha256([...files].sort(byPath).map((f) => JSON.stringify([f.kind, f.path, f.sha])).join("\n"));

export interface FileChange {
  readonly what: "added" | "removed" | "changed";
  readonly path: string;
}

/** What differs between two file lists, sorted by path. */
export function diffFiles(before: readonly FileHash[], after: readonly FileHash[]): FileChange[] {
  const old = new Map(before.map((f) => [f.path, `${f.kind}:${f.sha}`]));
  const out: FileChange[] = [];
  for (const f of after) {
    const was = old.get(f.path);
    if (was === undefined) out.push({ what: "added", path: f.path });
    else if (was !== `${f.kind}:${f.sha}`) out.push({ what: "changed", path: f.path });
    old.delete(f.path);
  }
  for (const path of old.keys()) out.push({ what: "removed", path });
  return out.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
}
