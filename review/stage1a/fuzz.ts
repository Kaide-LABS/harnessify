// Incremental index vs clean rebuild after random edits, deletes, renames, copies. usage: fuzz.ts <srcRepo> <workDir> <seed> <rounds>
import { cpSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { HfyIndex } from "../../src/index.ts";
import { searchIndex } from "../../src/search.ts";
import { buildPack } from "../../src/pack.ts";
import { isIndexable, listCandidateFiles } from "../../src/files.ts";
const [src, work, seedS, roundsS] = process.argv.slice(2) as string[];
let a = Number(seedS); const rnd = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const dir = `${work}/repo`; rmSync(work, { recursive: true, force: true }); mkdirSync(work, { recursive: true }); cpSync(src, dir, { recursive: true });
const QS = ["config loader", "where is the total computed", "error handling retry", "run_backtest", "render template request", "parse date", "test client session", "screen verdict ratio", "createApplication", "middleware next"];
const ix = new HfyIndex(dir, `${work}/inc.db`); ix.update();
const tables = (x: HfyIndex) => JSON.stringify([x.db.prepare('SELECT f.path, f.sha, f.lines, c.start, c."end" AS e, c.symbol, c.kind FROM chunks c JOIN files f ON f.id=c.file_id ORDER BY 1,4,5').all(), x.db.prepare('SELECT s.name, s.lname, f.path, s.start, s."end" AS e, c.start AS cs FROM symbols s JOIN files f ON f.id=s.file_id JOIN chunks c ON c.id=s.chunk_id ORDER BY 3,4,1').all(), x.db.prepare("SELECT count(*) c FROM fts").get()]);
const res: any = { rounds: 0, tableDiff: 0, scoreDiff: 0, setDiff: 0, orderDiff: 0, packDiff: 0, queries: 0, example: null };
for (let r = 0; r < Number(roundsS); r++) {
  for (let i = 0; i < 12; i++) {
    const files = listCandidateFiles(dir).filter(isIndexable); const f = files[Math.floor(rnd() * files.length)]!; const p = `${dir}/${f}`; const op = rnd();
    try {
      const t = readFileSync(p, "utf8").split("\n");
      if (op < 0.35) { t.splice(Math.floor(rnd() * t.length), Math.floor(rnd() * 20), `def fuzz_${r}_${i}():`, `    return "config total ${r}"`); writeFileSync(p, t.join("\n")); }
      else if (op < 0.5) rmSync(p);
      else if (op < 0.7) renameSync(p, `${dirname(p)}/r${r}_${i}_${f.split("/").pop()}`);
      else if (op < 0.8) cpSync(p, `${dirname(p)}/c${r}_${i}_${f.split("/").pop()}`);
      else if (op < 0.9) writeFileSync(p, "");
      else writeFileSync(p, t.join("\r\n"));
    } catch { /* gone */ }
  }
  ix.update();
  const fresh = new HfyIndex(dir, `${work}/fresh-${r}.db`); fresh.update(); res.rounds++;
  if (tables(ix) !== tables(fresh)) res.tableDiff++;
  for (const q of QS) {
    res.queries++;
    const f = (x: HfyIndex) => x.db.prepare("SELECT f.path||':'||c.start AS k, bm25(fts,1.0,5,3) AS s FROM fts JOIN chunks c ON c.id=fts.rowid JOIN files f ON f.id=c.file_id WHERE fts MATCH ? ORDER BY k").all('"config" OR "total" OR "error" OR "' + (q.split(" ").pop() as string).toLowerCase().replace(/[^a-z]/g, "") + '"') as { k: string; s: number }[];
    const A = f(ix), B = f(fresh); if (A.length !== B.length || A.some((x, i) => x.k !== B[i]!.k || Math.abs(x.s - B[i]!.s) > 1e-9)) res.scoreDiff++;
    const h = (x: HfyIndex) => searchIndex(x, q, { grep: false }).hits.map((y) => `${y.path}:${y.start}`); const ha = h(ix), hb = h(fresh);
    if ([...ha].sort().join() !== [...hb].sort().join()) { res.setDiff++; res.example ??= { q, onlyInc: ha.filter((z) => !hb.includes(z)), onlyFresh: hb.filter((z) => !ha.includes(z)) }; } else if (ha.join() !== hb.join()) res.orderDiff++;
    const pk = (x: HfyIndex) => buildPack(x, q, { grep: false, save: false }).text; if (pk(ix) !== pk(fresh)) res.packDiff++;
  }
  fresh.close(); for (const e of ["", "-wal", "-shm"]) rmSync(`${work}/fresh-${r}.db${e}`, { force: true });
}
console.log(JSON.stringify(res));
