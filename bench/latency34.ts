// Plan 3.4: query latency vs repo size. 200 generated queries per repo (100 identifier, 100 phrase), index warm in this one process.
//   node --no-warnings bench/latency34.ts --repos name=dir,... --out file.json
import { readFileSync, writeFileSync } from "node:fs";
import { HfyIndex } from "../src/index.ts";
import { buildPack } from "../src/pack.ts";
import { searchIndex } from "../src/search.ts";
import { slope } from "./build32.ts";

const arg = (n: string, d: string): string => { const i = process.argv.indexOf(`--${n}`); return i >= 0 ? (process.argv[i + 1] as string) : d; };
const repos = arg("repos", "").split(",").filter(Boolean).map((s) => s.split("=") as [string, string]);
const mulberry = (a: number) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pctile = (xs: number[], p: number): number => { const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))]!; };

function genQueries(ix: HfyIndex, dir: string): { kind: string; q: string }[] {
  const rnd = mulberry(12345);
  const nSym = (ix.db.prepare("SELECT count(*) c FROM symbols").get() as { c: number }).c;
  const out: { kind: string; q: string }[] = [];
  const symAt = ix.db.prepare("SELECT name FROM symbols LIMIT 1 OFFSET ?");
  while (out.length < 100) {
    const n = (symAt.get(Math.floor(rnd() * nSym)) as { name: string }).name;
    if (n.length >= 5) out.push({ kind: "identifier", q: n });
  }
  const nCh = ix.totalChunks();
  const chunkAt = ix.db.prepare('SELECT f.path AS path, c.start AS start, c."end" AS e FROM chunks c JOIN files f ON f.id = c.file_id LIMIT 1 OFFSET ?');
  let guard = 0;
  while (out.length < 200 && guard++ < 5000) {
    const c = chunkAt.get(Math.floor(rnd() * nCh)) as { path: string; start: number; e: number };
    let lines: string[];
    try { lines = readFileSync(`${dir}/${c.path}`, "utf8").split("\n").slice(c.start - 1, c.e); } catch { continue; }
    const cand = lines.map((l) => l.replace(/^\s*(?:\/\/+|#+|\*+|\/\*+|"""|\/\/\/)\s*/, "").trim()).filter((l) => l.split(/\s+/).length >= 5 && /^[A-Za-z]/.test(l));
    if (cand.length === 0) continue;
    const words = (cand[Math.floor(rnd() * cand.length)] as string).replace(/[^A-Za-z0-9_ ]+/g, " ").split(/\s+/).filter(Boolean);
    const len = 4 + Math.floor(rnd() * 3);
    const at = Math.floor(rnd() * Math.max(1, words.length - len));
    out.push({ kind: "phrase", q: words.slice(at, at + len).join(" ") });
  }
  return out;
}

const result: Record<string, any> = {};
for (const [name, dir] of repos) {
  const ix = new HfyIndex(dir, `/home/user/work/db/build-${name}.db`);
  const qs = genQueries(ix, dir);
  const variants: Record<string, (q: string) => void> = {
    "search (index only, no grep)": (q) => searchIndex(ix, q, { k: 40, grep: false }),
    "pack (live lines + guard, no grep)": (q) => buildPack(ix, q, { budget: 8000, grep: false, save: false }),
    "pack + git grep channel": (q) => buildPack(ix, q, { budget: 8000, grep: true, save: false }),
  };
  result[name] = { chunks: ix.totalChunks(), files: ix.totalFiles(), lines: (ix.db.prepare("SELECT sum(lines) l FROM files").get() as { l: number }).l, nQueries: qs.length, variants: {} as Record<string, any> };
  for (const [vn, fn] of Object.entries(variants)) {
    for (const w of qs.slice(0, 20)) fn(w.q); // warm-up
    const ts: number[] = [];
    const byKind: Record<string, number[]> = { identifier: [], phrase: [] };
    for (const w of qs) { const t0 = performance.now(); fn(w.q); const t = performance.now() - t0; ts.push(t); byKind[w.kind]!.push(t); }
    result[name].variants[vn] = { p50: pctile(ts, 50), p95: pctile(ts, 95), p99: pctile(ts, 99), max: Math.max(...ts), p50identifier: pctile(byKind.identifier!, 50), p50phrase: pctile(byKind.phrase!, 50) };
    console.log(name, vn, JSON.stringify(result[name].variants[vn]));
  }
  ix.close();
}
const names = Object.keys(result);
if (names.length >= 3) {
  result._slopes = {};
  for (const vn of Object.keys(result[names[0]!].variants)) result._slopes[vn] = slope(names.map((n) => result[n].chunks), names.map((n) => result[n].variants[vn].p50));
  console.log("slopes (p50 vs chunk count)", JSON.stringify(result._slopes));
}
writeFileSync(arg("out", "/home/user/work/out/latency34.json"), JSON.stringify(result, null, 1));
