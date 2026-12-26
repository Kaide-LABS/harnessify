// Time and size of the plan's index in SQLite FTS5 (as the product has it) and of the five views for a question.   node fts.mjs <work> <project...>
import { DatabaseSync } from "node:sqlite"; import { readFileSync, statSync, rmSync } from "node:fs"; import { join } from "node:path";
const [W, ...repos] = process.argv.slice(2); const T = JSON.parse(readFileSync(join(W, "dump/terms.json"), "utf8"));
for (const r of repos) {
  const rows = readFileSync(join(W, "dump", `${r}.v2.jsonl`), "utf8").trim().split("\n").map((l) => JSON.parse(l)); const f = join(W, `fts-${r}.db`); rmSync(f, { force: true }); const db = new DatabaseSync(f);
  db.exec("PRAGMA journal_mode=OFF; CREATE VIRTUAL TABLE fts USING fts5(body, sym, path, ctx, content='', tokenize='unicode61 remove_diacritics 0'); CREATE TABLE c(id INTEGER PRIMARY KEY, p TEXT, s INT, e INT)");
  let t = performance.now(); db.exec("BEGIN"); const a = db.prepare("INSERT INTO fts(rowid,body,sym,path,ctx) VALUES(?,?,?,?,?)"), b = db.prepare("INSERT INTO c VALUES(?,?,?,?)"); for (const x of rows) { a.run(x.id + 1, x.w, x.wy, x.wp, x.wc); b.run(x.id + 1, x.p, x.s, x.e); } db.exec("COMMIT"); const build = performance.now() - t;
  const chars = rows.reduce((n, x) => n + x.x.length, 0), fn = rows.filter((x) => x.c && !x.t && x.y && x.e - x.s >= 2);
  const st = db.prepare("SELECT rowid FROM fts WHERE fts MATCH ? ORDER BY bm25(fts,1,3,1,1) LIMIT 1500"); const ms = [];
  for (const q of JSON.parse(readFileSync(join(W, "dump", `${r}.q.json`), "utf8"))) { const x = T[q.id]; const run = x.runs.find((y) => y); if (!run) continue; const u = (l) => [...new Set(l.flatMap((y) => y.t))]; const G = u(run.words), N = u(run.names);
    t = performance.now(); for (const v of [x.q, G, N, [...new Set([...x.q, ...G, ...N])]]) if (v.length) st.all(v.map((y) => `"${y}"`).join(" OR ")); for (const w of [...new Set([...x.q, ...G])]) st.all(`"${w}"`); ms.push(performance.now() - t); }
  ms.sort((x, y) => x - y); console.log(r, "files", new Set(rows.map((x) => x.p)).size, "pieces", rows.length, "| write", (build / 1000).toFixed(1), "s,", (statSync(f).size / 1e6).toFixed(0), "MB | five views, ms: median", ms[ms.length >> 1].toFixed(0), "slowest", ms.at(-1).toFixed(0), "| characters", chars, "| functions of 3 lines or more, no tests", fn.length, "their characters", fn.reduce((n, x) => n + x.x.length, 0)); db.close(); rmSync(f);
}
