// node ms.mjs <checkout> <work> <idxtag> repo... : time of ordering + first search, one process, warm after first
import { readFileSync } from "node:fs"; import { pathToFileURL } from "node:url"; import { join } from "node:path";
const [co, W, tag, ...repos] = process.argv.slice(2); const s = (f) => import(pathToFileURL(join(co, f)).href);
const { HfyIndex } = await s("src/index.ts"); const { searchIndex } = await s("src/search.ts"); const { pieces } = await s("src/scout/layer.ts");
const J = (f) => readFileSync(join(W, "raw", f), "utf8").trim().split("\n").map((l) => JSON.parse(l)); const m = (a) => a.sort((x, y) => x - y)[a.length >> 1]?.toFixed(0);
const rows = [...J("runs.jsonl").filter((r) => r.v === "new").map((r) => [r.repo, r.id, r.answers[0]]), ...J("new-1.jsonl").map((r) => [r.repo, r.id, r.calls[0]?.text ?? ""])];
const qs = new Map(["q1", "q2"].flatMap((f) => JSON.parse(readFileSync(join(W, f + ".json"))).queries).map((q) => [q.id, q.query]));
for (const repo of repos) { const ix = new HfyIndex(join(W, "repos", repo), join(W, "idx", tag, repo + ".db")); const a = [], b = []; for (let k = 0; k < 2; k++) for (const [r, id, t] of rows) if (r === repo && /"names"/.test(t)) { const v = JSON.parse(t.slice(t.indexOf("{"), t.lastIndexOf("}") + 1)); let t0 = performance.now(); const f = searchIndex(ix, qs.get(id)); let t1 = performance.now(); pieces(ix, qs.get(id), v.names, v.words ?? [], f); const t2 = performance.now(); if (k) (a.push(t1 - t0), b.push(t2 - t1)); }
  console.log(tag, repo, ix.totalFiles(), "first search", m(a), "ms; list median", m(b), "max", Math.max(...b).toFixed(0)); ix.close(); }
