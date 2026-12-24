// Fetch: `E3` or `path:10-40` in, exact current lines out. A pointer carries the hash of its range TEXT (and cheap per-line hashes to find it again).
// OK     the range text still hashes to the recorded value, at the same lines.
// MOVED  the same text now sits at other lines (or in another file with the same content hash): served at the new place, with the new range.
// STALE  the text is gone or changed. Nothing from the old text is served, because it is not stored; the caller must search again.

import { readFileSync } from "node:fs";
import { guardLines } from "./guard.ts";
import { lineHash, sha256, short, splitLines } from "./hash.ts";
import type { HfyIndex } from "./index.ts";

export type FetchStatus = "OK" | "MOVED" | "STALE" | "RAW";

export interface FetchResult {
  readonly status: FetchStatus;
  readonly id: string;
  readonly path: string;
  readonly start: number;
  readonly end: number;
  readonly reason: string;
  /** Present only for OK, MOVED and RAW. Never present for STALE. */
  readonly lines: string[] | null;
  readonly removed: number[];
  readonly fileSha: string | null;
  readonly rangeSha: string | null;
  readonly text: string;
}

function readFile(repoDir: string, path: string): { lines: string[]; sha: string } | null {
  try {
    const buf = readFileSync(`${repoDir}/${path}`);
    return { lines: splitLines(buf.toString("utf8")), sha: sha256(buf) };
  } catch {
    return null;
  }
}

function render(r: Omit<FetchResult, "text">): FetchResult {
  const head = `${r.status} ${r.id} ${r.path}:${r.start}-${r.end}${r.fileSha !== null ? ` file=${r.fileSha.slice(0, 12)}` : ""}${r.rangeSha !== null ? ` range=${r.rangeSha}` : ""}`;
  const body = r.lines === null ? `(no text served) ${r.reason}` : [r.reason !== "" ? `note: ${r.reason}` : "", r.removed.length > 0 ? `guard: lines replaced at ${r.removed.map((o) => r.start + o).join(",")}` : "", "```", ...r.lines.map((l, i) => `${r.start + i}| ${l}`), "```"].filter((x) => x !== "").join("\n");
  return { ...r, text: `${head}\n${body}\n` };
}

function stale(id: string, path: string, start: number, end: number, reason: string): FetchResult {
  return render({ status: "STALE", id, path, start, end, reason, lines: null, removed: [], fileSha: null, rangeSha: null });
}

/** Where in `file` does a range with these line hashes and this text hash now start? Nearest to `near`; null if nowhere. */
function relocate(file: string[], hashes: string[], rangeSha: string, near: number): number | null {
  const n = hashes.length;
  if (n === 0 || file.length < n) return null;
  const fh = file.map(lineHash);
  let best: number | null = null;
  for (let i = 0; i + n <= fh.length; i++) {
    if (fh[i] !== hashes[0]) continue;
    let ok = true;
    for (let j = 1; j < n; j++) if (fh[i + j] !== hashes[j]) { ok = false; break; }
    if (ok && short(file.slice(i, i + n).join("\n")) === rangeSha && (best === null || Math.abs(i + 1 - near) < Math.abs(best - near))) best = i + 1;
  }
  return best;
}

export function fetchEvidence(ix: HfyIndex, spec: string, packId?: number): FetchResult {
  const m = /^(.+?):(\d+)-(\d+)$/.exec(spec);
  if (m !== null) {
    const path = m[1] as string;
    const start = Number(m[2]);
    const f = readFile(ix.repoDir, path);
    if (f === null) return stale(spec, path, start, Number(m[3]), "file does not exist");
    const end = Math.min(Number(m[3]), f.lines.length);
    if (start < 1 || start > f.lines.length || end < start) return stale(spec, path, start, Number(m[3]), `range is outside the file (${f.lines.length} lines)`);
    const raw = f.lines.slice(start - 1, end);
    const g = guardLines(raw);
    return render({ status: "RAW", id: spec, path, start, end, reason: "", lines: g.lines, removed: g.removed, fileSha: f.sha, rangeSha: short(raw.join("\n")) });
  }
  const id = spec.toUpperCase();
  const pid = packId ?? (ix.db.prepare("SELECT max(id) AS id FROM packs").get() as { id: number | null }).id;
  if (pid === null) return stale(spec, "", 0, 0, "no pack has been built");
  const ev = ix.db.prepare('SELECT path, start, "end" AS "end", file_sha, range_sha, line_hashes FROM evidence WHERE pack_id = ? AND eid = ?').get(pid, id) as
    | { path: string; start: number; end: number; file_sha: string; range_sha: string; line_hashes: string }
    | undefined;
  if (ev === undefined) return stale(id, "", 0, 0, `pack ${pid} has no evidence ${id}`);
  const hashes = ev.line_hashes.split(",");
  const serve = (status: FetchStatus, path: string, f: { lines: string[]; sha: string }, start: number, reason: string): FetchResult => {
    const end = start + hashes.length - 1;
    const raw = f.lines.slice(start - 1, end);
    const g = guardLines(raw);
    return render({ status, id, path, start, end, reason, lines: g.lines, removed: g.removed, fileSha: f.sha, rangeSha: short(raw.join("\n")) });
  };
  let f = readFile(ix.repoDir, ev.path);
  if (f !== null) {
    if (ev.end <= f.lines.length && short(f.lines.slice(ev.start - 1, ev.end).join("\n")) === ev.range_sha) {
      return serve("OK", ev.path, f, ev.start, f.sha === ev.file_sha ? "" : "file changed elsewhere; this range is unchanged");
    }
    const at = relocate(f.lines, hashes, ev.range_sha, ev.start);
    if (at !== null) return serve("MOVED", ev.path, f, at, `text unchanged, moved from line ${ev.start} to ${at}`);
    return stale(id, ev.path, ev.start, ev.end, "the text of this range changed or was deleted");
  }
  // file is gone: bring the index up to date, then look for a file with the same content hash (a rename)
  ix.update();
  const same = ix.db.prepare("SELECT path FROM files WHERE sha = ?").all(ev.file_sha) as { path: string }[];
  for (const s of same) {
    f = readFile(ix.repoDir, s.path);
    if (f === null) continue;
    const at = relocate(f.lines, hashes, ev.range_sha, ev.start);
    if (at !== null) return serve("MOVED", s.path, f, at, `file renamed from ${ev.path}`);
  }
  // the range text may live on in a file whose other content changed: not searched (that would be a repository scan); say so
  return stale(id, ev.path, ev.start, ev.end, "the file no longer exists at this path and no file with the same content was found");
}
