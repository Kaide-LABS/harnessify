// For every required range that the default 8k pack does not hold: why. Prints ids, range numbers and numbers only (safe for a sealed set).
//   node --no-warnings misses.mjs <src> <questions> <db dir> name=dir ...
import { readFileSync } from "node:fs"; import { pathToFileURL } from "node:url";
const [src, qf, db, ...rs] = process.argv.slice(2), i = (f) => import(pathToFileURL(`${src}/${f}`).href), roots = Object.fromEntries(rs.map((s) => s.split("=")));
const { HfyIndex } = await i("index.ts"), { buildPack } = await i("pack.ts"), { searchIndex, asksCallers } = await i("search.ts"), { tokenize } = await i("tokenize.ts"), { queryTerms } = await i("query-terms.ts");
const foundW = [], missW = [], ixs = {}, tally = {}, byQ = {}; const add = (o, k) => (o[k] = (o[k] ?? 0) + 1);
for (const q of JSON.parse(readFileSync(qf, "utf8")).queries) { if (!q.expect?.length || !roots[q.repo]) continue;
  const ix = (ixs[q.repo] ??= (() => { const x = new HfyIndex(roots[q.repo], `${db}/${q.repo}.db`); x.update(); return x; })());
  const held = (e, items) => { let n = 0; for (let l = e.startLine; l <= e.endLine; l++) if (items.some((r) => r.path === e.path && r.start <= l && l <= r.end)) n++; return n / (e.endLine - e.startLine + 1); };
  const s = searchIndex(ix, q.query, { k: 5000 }), p = buildPack(ix, q.query, { save: false }), fill = buildPack(ix, q.query, { save: false, fill: true, search: s });
  const top = s.hits[0]?.score, words = new Set(queryTerms(q.query).words.flatMap((w) => tokenize(w)));
  q.expect.forEach((e, n) => { const inPack = held(e, p.items) >= .5;
    const chunks = ix.db.prepare('SELECT c.id, c.start, c."end" AS "end" FROM chunks c JOIN files f ON f.id=c.file_id WHERE f.path=?').all(e.path).map((c) => ({ ...c, h: held(e, [{ path: e.path, start: c.start, end: c.end }]) })).sort((a, b) => b.h - a.h), best = chunks[0];
    const rank = s.hits.findIndex((h) => h.chunkId === best?.id), hit = s.hits[rank]; const text = readFileSync(`${roots[q.repo]}/${e.path}`, "utf8").split("\n").slice(best.start - 1, best.end).join("\n"), shared = [...words].filter((w) => new Set(tokenize(text)).has(w)).length;
    (inPack ? foundW : missW).push(shared / words.size); if (inPack) return;
    const wrongKind = q.kind === "callers" && s.intent !== "callers" || q.kind === "exact-name" && s.intent !== "name";
    const why = wrongKind ? "wrong kind of question" : best.h < .5 ? "wrong chunk (no single chunk holds half)" : held(e, fill.items) >= .5 ? "cut by the stop rule (in the pack if 8k is filled)" : rank < 0 ? "never a candidate" : "candidate, ranked too low even for a full 8k pack";
    const sub = `${why}${why.startsWith("wrong") ? "" : shared / words.size < .34 ? " | few shared words" : " | shares a third or more of the words"}`; add(tally, sub); (byQ[q.id] ??= []).push(`#${n + 1} ${why.split(" (")[0]}, rank ${rank < 0 ? "-" : rank + 1}, score ${hit ? (100 * hit.score / top).toFixed(0) + "%" : "-"}, words ${shared}/${words.size}`); }); }
for (const [k, v] of Object.entries(byQ)) console.log(k, "\n   " + v.join("\n   ")); console.log(Object.entries(tally).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${v}  ${k}`).join("\n"));
const mean = (v) => (100 * v.reduce((a, b) => a + b, 0) / v.length).toFixed(0) + "%", few = (v) => `${v.filter((x) => x < 1 / 3).length}/${v.length}`; console.log(`share of the question's words found in the chunk that holds the range: found ranges ${mean(foundW)} (under a third: ${few(foundW)}), missed ${mean(missW)} (under a third: ${few(missW)})`);
