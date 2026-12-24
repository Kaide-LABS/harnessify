// Dumps hfy hits, channel ranks and packs for the labelled queries as JSON. No scoring here: score.py does that.
//   node --no-warnings review/stage1a/dump.ts <snapsDir> <queriesDir> <dbDir> <out.json> [k=60]
import { readFileSync, writeFileSync } from "node:fs";
import { HfyIndex } from "../../src/index.ts";
import { searchIndex } from "../../src/search.ts";
import { buildPack } from "../../src/pack.ts";
const [snaps, qdir, dbDir, out, kArg] = process.argv.slice(2) as string[];
const k = Number(kArg ?? 60);
const qs = ["queries.json", "queries-heldout.json"].flatMap((f) => JSON.parse(readFileSync(`${qdir}/${f}`, "utf8")).queries.map((q: any) => ({ ...q, set: f === "queries.json" ? "dev" : "heldout" }))).filter((q: any) => q.repo !== "hostel");
const ixs: Record<string, HfyIndex> = {};
const res: any[] = [];
const chunks: Record<string, any[]> = {};
for (const q of qs) {
  if (!ixs[q.repo]) { const ix = new HfyIndex(`${snaps}/${q.repo}`, `${dbDir}/rv-${q.repo}.db`); ix.update(); ixs[q.repo] = ix; chunks[q.repo] = ix.db.prepare('SELECT c.id, f.path, c.start, c."end" AS "end", c.symbol, c.kind FROM chunks c JOIN files f ON f.id=c.file_id').all() as any[]; }
  const ix = ixs[q.repo]!;
  const r: any = { id: q.id, set: q.set, repo: q.repo, kind: q.kind, query: q.query, expect: q.expect, packs: {} };
  for (const grep of [true, false]) {
    const g = grep ? "grep" : "nogrep";
    const s = searchIndex(ix, q.query, { k, grep });
    r[`hits_${g}`] = s.hits.map((h) => ({ path: h.path, start: h.start, end: h.end, score: h.fused, ranks: h.ranks }));
    r[`deep_${g}`] = searchIndex(ix, q.query, { k: 1000, grep }).hits.map((h) => ({ path: h.path, start: h.start, end: h.end, score: h.fused }));
    r[`hits40_${g}`] = searchIndex(ix, q.query, { k: 40, grep }).hits.map((h) => ({ path: h.path, start: h.start, end: h.end, symbol: h.symbol, score: h.fused, ranks: h.ranks })); // buildPack passes no k, so it sees 40
    r.packs[g] = {};
    for (const b of [2000, 4000, 8000, 16000]) {
      const p = buildPack(ix, q.query, { budget: b, grep, save: false });
      r.packs[g][b] = { used: p.usedTokens, rendered: p.text.length, weak: p.weak, terms: s.terms, items: p.items.map((i) => ({ path: i.path, start: i.start, end: i.end, tokens: i.tokens })), text: b === 8000 && grep ? p.text : undefined };
    }
  }
  res.push(r);
}
writeFileSync(out, JSON.stringify({ queries: res, chunks }));
