// Plan 3.5: stale pointers. 100 packs, then edit inside cited ranges, insert lines above, delete files, rename files, and ask for the same evidence ids again.
//   node --no-warnings bench/stale35.ts --repo /path --out file.json
import { cpSync, readFileSync, renameSync, rmSync, writeFileSync, mkdirSync } from "node:fs";
import { HfyIndex } from "../src/index.ts";
import { buildPack } from "../src/pack.ts";
import { fetchEvidence } from "../src/fetch.ts";
import { sha256, splitLines } from "../src/hash.ts";

const arg = (n: string, d: string): string => { const i = process.argv.indexOf(`--${n}`); return i >= 0 ? (process.argv[i + 1] as string) : d; };
const src = arg("repo", "/home/user/repos/mizan");
const dir = "/home/user/work/stale/repo";
rmSync("/home/user/work/stale", { recursive: true, force: true });
mkdirSync("/home/user/work/stale", { recursive: true });
cpSync(src, dir, { recursive: true });
const ix = new HfyIndex(dir, "/home/user/work/stale/idx.db");
ix.update();

// 100 queries: 50 identifiers and 50 phrases drawn from the index itself
let seed = 99;
const rnd = (): number => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
const nSym = (ix.db.prepare("SELECT count(*) c FROM symbols").get() as { c: number }).c;
const symAt = ix.db.prepare("SELECT name FROM symbols LIMIT 1 OFFSET ?");
const queries: string[] = [];
while (queries.length < 50) { const n = (symAt.get(Math.floor(rnd() * nSym)) as { name: string }).name; if (n.length >= 6) queries.push(n); }
const nCh = ix.totalChunks();
const chAt = ix.db.prepare('SELECT f.path p, c.start s, c."end" e FROM chunks c JOIN files f ON f.id=c.file_id LIMIT 1 OFFSET ?');
while (queries.length < 100) {
  const c = chAt.get(Math.floor(rnd() * nCh)) as { p: string; s: number; e: number };
  const lines = splitLines(readFileSync(`${dir}/${c.p}`, "utf8")).slice(c.s - 1, c.e).map((l) => l.replace(/^\s*(?:#+|\/\/+|\*+)\s*/, "").trim()).filter((l) => l.split(/\s+/).length >= 5 && /^[A-Za-z]/.test(l));
  if (lines.length === 0) continue;
  const w = (lines[Math.floor(rnd() * lines.length)] as string).replace(/[^A-Za-z0-9_ ]+/g, " ").split(/\s+/).filter(Boolean);
  queries.push(w.slice(0, 5).join(" "));
}
interface Ptr { pack: number; id: string; path: string; start: number; end: number; oldRaw: string[]; oldFileSha: string; rangeSha: string }
const ptrs: Ptr[] = [];
for (const q of queries) {
  const p = buildPack(ix, q, { budget: 4000, grep: false });
  for (const it of p.items) {
    const raw = splitLines(readFileSync(`${dir}/${it.path}`, "utf8")).slice(it.start - 1, it.end);
    ptrs.push({ pack: p.packId!, id: it.id, path: it.path, start: it.start, end: it.end, oldRaw: raw, oldFileSha: it.fileSha, rangeSha: it.rangeSha });
  }
}
// choose edit targets: distinct files that have pointers
const byFile = new Map<string, Ptr[]>();
for (const p of ptrs) (byFile.get(p.path) ?? byFile.set(p.path, []).get(p.path)!).push(p);
const fileList = [...byFile.keys()].sort();
const take = (n: number, off: number): string[] => Array.from({ length: n }, (_, i) => fileList[(off + Math.floor((i * fileList.length) / n)) % fileList.length] as string);
const used = new Set<string>();
const choose = (n: number, off: number): string[] => { const out: string[] = []; for (const f of take(n * 3, off)) if (!used.has(f) && out.length < n) { used.add(f); out.push(f); } return out; };
const editIn = choose(25, 1), insertAbove = choose(25, 2), deleted = choose(10, 3), renamed = choose(10, 4);
const editedLine = new Map<string, number>(); // 1-based; the direct truth: a pointer that covers this line was changed, even if a copy of its text lives elsewhere in the file
for (const f of editIn) {
  const ps = byFile.get(f)!;
  const p = ps[0]!;
  const lines = splitLines(readFileSync(`${dir}/${f}`, "utf8"));
  const at = p.start - 1 + Math.floor((p.end - p.start) / 2);
  editedLine.set(f, at + 1);
  lines[at] = lines[at] + " /* edited-by-test */";
  writeFileSync(`${dir}/${f}`, lines.join("\n") + "\n");
}
for (const f of insertAbove) writeFileSync(`${dir}/${f}`, "# inserted line 1\n# inserted line 2\n# inserted line 3\n" + readFileSync(`${dir}/${f}`, "utf8"));
for (const f of deleted) rmSync(`${dir}/${f}`);
for (const f of renamed) renameSync(`${dir}/${f}`, `${dir}/${f}.moved.${f.split(".").pop()}`);
// ground truth, computed from the OLD text and the NEW files, independent of fetch's own logic
const newFiles = (path: string): string[] | null => { try { return splitLines(readFileSync(`${dir}/${path}`, "utf8")); } catch { return null; } };
const contains = (hay: string[], needle: string[]): boolean => { outer: for (let i = 0; i + needle.length <= hay.length; i++) { for (let j = 0; j < needle.length; j++) if (hay[i + j] !== needle[j]) continue outer; return true; } return false; };
ix.update();
// independent of the index: which file contents exist on disk now (a deleted file whose exact content still lives in another file is a relocation, not a loss)
import { execFileSync } from "node:child_process";
const shaOnDisk = new Map<string, string>();
for (const f of execFileSync("git", ["ls-files", "-co", "--exclude-standard"], { cwd: dir, maxBuffer: 1 << 28 }).toString().split("\n").filter(Boolean)) { try { shaOnDisk.set(sha256(readFileSync(`${dir}/${f}`)), f); } catch { /* ignore */ } }
let changedN = 0, changedFlagged = 0, staleServed = 0, unchangedN = 0, falseStale = 0, fileHashFalse = 0, movedOk = 0, movedN = 0;
const bad: string[] = [];
const perClass: Record<string, { n: number; flagged: number }> = {};
for (const p of ptrs) {
  const nf = newFiles(p.path) ?? (renamed.includes(p.path) ? newFiles(`${p.path}.moved.${p.path.split(".").pop()}`) : null);
  let textPresent = nf !== null && contains(nf, p.oldRaw);
  if (!textPresent && nf === null && shaOnDisk.has(p.oldFileSha)) textPresent = contains(newFiles(shaOnDisk.get(p.oldFileSha)!) ?? [], p.oldRaw);
  const el = editedLine.get(p.path);
  if (el !== undefined && p.start <= el && el <= p.end) textPresent = false;
  const sameSpot = nf !== null && nf.slice(p.start - 1, p.end).join("\n") === p.oldRaw.join("\n");
  const cls = editIn.includes(p.path) ? "edit inside" : insertAbove.includes(p.path) ? "insert above" : deleted.includes(p.path) ? "deleted" : renamed.includes(p.path) ? "renamed" : "untouched";
  let fileHashChanged = true;
  try { fileHashChanged = sha256(readFileSync(`${dir}/${p.path}`)) !== p.oldFileSha; } catch { /* missing at the cited path: a path+file-hash pointer would be flagged */ }
  const r = fetchEvidence(ix, p.id, p.pack);
  const entry = (perClass[cls] ??= { n: 0, flagged: 0 });
  entry.n++;
  if (r.status === "STALE") entry.flagged++;
  if (!textPresent) {
    changedN++;
    if (r.status === "STALE" && r.lines === null) changedFlagged++; else { staleServed++; bad.push(`${p.id}@${p.pack} ${p.path} served ${r.status}`); }
  } else {
    unchangedN++;
    if (fileHashChanged) fileHashFalse++;
    if (r.status === "STALE") { falseStale++; bad.push(`FALSE-STALE ${p.id}@${p.pack} ${p.path} (${cls})`); }
    else {
      if (!sameSpot) movedN++;
      if (r.rangeSha !== p.rangeSha) { staleServed++; bad.push(`WRONG TEXT ${p.id}@${p.pack}`); } else if (!sameSpot) movedOk++;
    }
  }
}
const out = { pointers: ptrs.length, packs: queries.length, edits: { editIn: editIn.length, insertAbove: insertAbove.length, deleted: deleted.length, renamed: renamed.length }, changedTextPointers: changedN, changedFlagged, staleTextServed: staleServed, unchangedTextPointers: unchangedN, falseStale, falseStaleRate: falseStale / Math.max(1, unchangedN), movedPointers: movedN, movedServedCorrectly: movedOk, fileHashWouldFalselyFlag: fileHashFalse, fileHashFalseRate: fileHashFalse / Math.max(1, unchangedN), perClass, bad: bad.slice(0, 20) };
console.log(JSON.stringify(out, null, 1));
writeFileSync(arg("out", "/home/user/work/out/stale35.json"), JSON.stringify(out, null, 1));
