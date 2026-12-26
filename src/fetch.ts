// Fetch: `E1a2b3c4d` or `path:10-40` in, exact current lines out. A pointer carries the hash of its range TEXT (and cheap per-line hashes to find it again).
// OK     the range text still hashes to the recorded value, at the same lines.
// MOVED  the same text now sits at other lines (or in another file with the same content hash): served at the new place, with the new range.
// STALE  the text is gone or changed, or the file must not be served (outside the repository, not a regular file, ignored by git). Nothing from the old text is served, because it is not stored; the caller must search again.

import { guardLines } from "./guard.ts";
import { lineHash, occurrences, sha256, short, splitLines } from "./hash.ts";
import { gitVerdict, looksSecret, surelyListed } from "./files.ts";
import type { HfyIndex } from "./index.ts";
import { decode } from "./safe-read.ts";
import { lstatSync, realpathSync } from "node:fs";
import { basename, dirname, join, relative, sep } from "node:path";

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

const IGNORED = "git ignores this file (it may hold secrets), so it is neither indexed nor served";
const SECRET = "the name of this file looks like a secret, so it is neither indexed nor served";

/** Does the name asked for, or the name of the file behind it, look like a secret? No byte is read. `folders`: where folders really are, kept by the caller for one pass over many files. */
export function secretPath(repoDir: string, path: string, folders?: Map<string, string>): boolean {
  if (looksSecret(path) || (process.platform === "win32" && path.includes(":"))) return true; // on Windows ".env::$DATA" is ".env" too
  try {
    const native = (p: string): string => realpathSync.native(p); // native: also a short name of Windows becomes the real one
    const folder = (p: string): string => folders?.get(p) ?? (folders?.set(p, native(p)), folders?.get(p) ?? native(p));
    const file = `${repoDir}/${path}`;
    // a plain file with its own name lies in its folder; only a link or a short name has to be looked up itself
    const plain = folders !== undefined && !path.includes("~") && !lstatSync(file).isSymbolicLink();
    return looksSecret(relative(folder(repoDir), plain ? join(folder(dirname(file)), basename(file)) : native(file)));
  } catch {
    return false; // no such file: there is nothing to serve
  }
}

const allowed = new WeakMap<HfyIndex, ReadonlySet<string>>();
/** Runs `f`, which reads these files. Git is asked once whether it ignores one of them, now, and not once for each. */
export function allowing<T>(ix: HfyIndex, paths: readonly string[], f: () => T): T {
  const real = [...new Set(paths)].flatMap((p) => ix.reader.realPath(p)?.split(sep).join("/") ?? []);
  if (real.length > 1) allowed.set(ix, surelyListed(ix.repoDir, [...new Set(real)]));
  try {
    return f();
  } finally {
    allowed.delete(ix);
  }
}

/** Null if there is no readable file; the reason if there is one that must not be served. `warning`: why nothing says whether the file is private, or "". */
function readFile(ix: HfyIndex, path: string): { lines: string[]; sha: string; warning: string } | string | null {
  if (ix.strict && secretPath(ix.repoDir, path)) return SECRET;
  const real = ix.reader.realPath(path);
  if (real === null) return null;
  const name = real.split(sep).join("/");
  const { ignored, warning } = allowed.get(ix)?.has(name) === true ? { ignored: false, warning: "" } : gitVerdict(ix.repoDir, name);
  if (ignored) return warning === "" ? IGNORED : `this file looks like it holds secrets, and ${warning}`;
  const buf = ix.reader.read(path);
  return buf === null ? null : { lines: splitLines(decode(buf)), sha: sha256(buf), warning };
}

function render(r: Omit<FetchResult, "text">): FetchResult {
  const head = `${r.status} ${r.id} ${r.path}:${r.start}-${r.end}${r.fileSha !== null ? ` file=${r.fileSha.slice(0, 12)}` : ""}${r.rangeSha !== null ? ` range=${r.rangeSha}` : ""}`;
  const body = r.lines === null ? `(no text served) ${r.reason}` : [r.reason !== "" ? `note: ${r.reason}` : "", r.removed.length > 0 ? `guard: lines replaced at ${r.removed.map((o) => r.start + o).join(",")}` : "", "```", ...r.lines.map((l, i) => `${r.start + i}| ${l}`), "```"].filter((x) => x !== "").join("\n");
  return { ...r, text: `${head}\n${body}\n` };
}

function stale(id: string, path: string, start: number, end: number, reason: string): FetchResult {
  return render({ status: "STALE", id, path, start, end, reason, lines: null, removed: [], fileSha: null, rangeSha: null });
}

/**
 * Where the cited range now starts, or null. `copies` is how often its text occurred in the file when it was cited, `ordinal` which of them was cited.
 * If there are fewer copies now, one of them was edited, and nothing tells which: the pointer is stale, never "moved to the other copy".
 */
function relocate(file: string[], hashes: string[], rangeSha: string, near: number, copies: number, ordinal: number): number | null {
  const at = occurrences(file.map(lineHash), hashes).filter((s) => short(file.slice(s - 1, s - 1 + hashes.length).join("\n")) === rangeSha);
  if (at.length < copies || at.length === 0) return null;
  if (at.length === copies && ordinal >= 0) return at[ordinal] as number;
  return at.reduce((a, b) => (Math.abs(b - near) < Math.abs(a - near) ? b : a));
}

export interface EvidenceRow { path: string; start: number; end: number; file_sha: string; range_sha: string; line_hashes: string; copies: number; ordinal: number; twins: string }

/** `E1a2b3c4d` names one piece of evidence in any pack. `E3` (the third range of a pack) needs the pack number. */
function lookup(ix: HfyIndex, id: string, packId: number | undefined): EvidenceRow | string {
  const cols = 'path, start, "end" AS "end", file_sha, range_sha, line_hashes, copies, ordinal, twins';
  if (/^E\d{1,4}$/.test(id)) {
    if (packId === undefined) return `${id} is a position, not an id: use the id printed in the pack, or add --pack N`;
    const all = ix.db.prepare(`SELECT ${cols} FROM evidence WHERE pack_id = ? ORDER BY path, start`).all(packId) as unknown as EvidenceRow[];
    return all[Number(id.slice(1)) - 1] ?? `pack ${packId} has no evidence ${id}`;
  }
  const eid = `E${id.slice(1).toLowerCase()}`;
  const rows = (packId === undefined ? ix.db.prepare(`SELECT ${cols} FROM evidence WHERE eid = ? ORDER BY pack_id DESC`).all(eid) : ix.db.prepare(`SELECT ${cols} FROM evidence WHERE eid = ? AND pack_id = ?`).all(eid, packId)) as unknown as EvidenceRow[];
  const r = rows[0];
  if (r === undefined) return `no pack has evidence ${id}`;
  if (rows.some((x) => x.path !== r.path || x.start !== r.start || x.range_sha !== r.range_sha)) return `${id} is ambiguous: add --pack N`;
  return r;
}

export function fetchEvidence(ix: HfyIndex, spec: string, packId?: number): FetchResult {
  const m = /^(.+?):(\d+)-(\d+)$/.exec(spec);
  if (m !== null) {
    const path = m[1] as string;
    const start = Number(m[2]);
    const f = readFile(ix, path);
    if (typeof f === "string") return stale(spec, path, start, Number(m[3]), f);
    if (f === null) return stale(spec, path, start, Number(m[3]), "no readable file at this path inside the repository");
    const end = Math.min(Number(m[3]), f.lines.length);
    if (start < 1 || start > f.lines.length || end < start) return stale(spec, path, start, Number(m[3]), `range is outside the file (${f.lines.length} lines)`);
    const raw = f.lines.slice(start - 1, end);
    const g = guardLines(raw);
    return render({ status: "RAW", id: spec, path, start, end, reason: f.warning, lines: g.lines, removed: g.removed, fileSha: f.sha, rangeSha: short(raw.join("\n")) });
  }
  const id = spec.toUpperCase();
  const ev = lookup(ix, id, packId);
  if (typeof ev === "string") return stale(id, "", 0, 0, ev);
  return serveEvidence(ix, id, ev);
}

/** The lines that a stored pointer means now. Also for pointers that are kept outside the index (src/scout/layer.ts). */
export function serveEvidence(ix: HfyIndex, id: string, ev: EvidenceRow): FetchResult {
  const hashes = ev.line_hashes.split(",");
  const serve = (status: FetchStatus, path: string, f: { lines: string[]; sha: string; warning: string }, start: number, why: string): FetchResult => {
    const reason = [why, f.warning].filter((x) => x !== "").join("; ");
    const end = start + hashes.length - 1;
    const raw = f.lines.slice(start - 1, end);
    const g = guardLines(raw);
    return render({ status, id, path, start, end, reason, lines: g.lines, removed: g.removed, fileSha: f.sha, rangeSha: short(raw.join("\n")) });
  };
  let f = readFile(ix, ev.path);
  if (typeof f === "string") return stale(id, ev.path, ev.start, ev.end, f);
  if (f !== null) {
    if (ev.end <= f.lines.length && short(f.lines.slice(ev.start - 1, ev.end).join("\n")) === ev.range_sha) {
      return serve("OK", ev.path, f, ev.start, f.sha === ev.file_sha ? "" : "file changed elsewhere; this range is unchanged");
    }
    const at = relocate(f.lines, hashes, ev.range_sha, ev.start, ev.copies, ev.ordinal);
    if (at !== null) return serve("MOVED", ev.path, f, at, `text unchanged, moved from line ${ev.start} to ${at}`);
    return stale(id, ev.path, ev.start, ev.end, "the text of this range changed or was deleted");
  }
  // file is gone: bring the index up to date, then look for a file with the same content hash (a rename)
  ix.update();
  const twins = new Set(JSON.parse(ev.twins) as string[]); // files that were the same when the text was cited: one of them is a copy, not the cited file under a new name
  const same = (ix.db.prepare("SELECT path FROM files WHERE sha = ? ORDER BY path").all(ev.file_sha) as { path: string }[]).sort((a, b) => Number(twins.has(a.path)) - Number(twins.has(b.path)));
  for (const s of same) {
    f = readFile(ix, s.path);
    if (f === null || typeof f === "string") continue;
    const at = relocate(f.lines, hashes, ev.range_sha, ev.start, ev.copies, ev.ordinal);
    if (at !== null) return serve("MOVED", s.path, f, at, twins.has(s.path) ? `${ev.path} was deleted; this is an identical copy that already existed when the text was cited` : `${ev.path} is gone; this file, which was not there when the text was cited, has the same content`);
  }
  // the range text may live on in a file whose other content changed: not searched (that would be a repository scan); say so
  return stale(id, ev.path, ev.start, ev.end, "the file no longer exists at this path and no file with the same content was found");
}
