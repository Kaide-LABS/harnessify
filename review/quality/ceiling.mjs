// Upper bounds for two ideas, no model. node ceiling.mjs <src> <questions> <db dir> <names.json|-> name=dir ...
// (a) the question again with one or two code names added by hand (names file kept outside the repository for a sealed set)
// (b) a second query built from names in the first pack: by a fixed rule, and with the best possible choice of one name (picked with the key: a bound, not a method)
import { readFileSync } from "node:fs"; import { pathToFileURL } from "node:url";
const [src, qf, db, nf, ...rs] = process.argv.slice(2), i = (f) => import(pathToFileURL(`${src}/${f}`).href), roots = Object.fromEntries(rs.map((s) => s.split("=")));
const { HfyIndex } = await i("index.ts"), { buildPack } = await i("pack.ts"), { nameKey } = await i("tokenize.ts"); const names = nf === "-" ? {} : JSON.parse(readFileSync(nf, "utf8"));
const file = {}, L = (r, p) => (file[r + p] ??= readFileSync(`${roots[r]}/${p}`, "utf8").split(/\r?\n/)), ixs = {};
const measure = (q, items) => { const S = new Set(); for (const r of items) for (let l = r.start; l <= r.end; l++) S.add(`${r.path}\0${l}`); let good = 0, all = 0; for (const k of S) { const [p, l] = k.split("\0"), c = ((L(q.repo, p)[l - 1] ?? "").length + 1) / 4; all += c; if (q.expect.some((e) => e.path === p && +l >= e.startLine - 10 && +l <= e.endLine + 10)) good += c; }
  return { f: q.expect.filter((e) => { let n = 0; for (let l = e.startLine; l <= e.endLine; l++) n += S.has(`${e.path}\0${l}`); return 2 * n >= e.endLine - e.startLine + 1; }).length, n: q.expect.length, good, all }; };
const T = {}, per = {}; const add = (k, id, m) => { const t = (T[k] ??= { f: 0, n: 0, good: 0, all: 0, q: 0 }); for (const x of ["f", "n", "good", "all"]) t[x] += m[x]; t.q++; (per[id] ??= []).push(`${m.f}`); };
for (const q of JSON.parse(readFileSync(qf, "utf8")).queries) { if (!q.expect?.length || !roots[q.repo] || q.kind === "spec-artifact") continue;
  const ix = (ixs[q.repo] ??= (() => { const x = new HfyIndex(roots[q.repo], `${db}/${q.repo}.db`); x.update(); return x; })()), ask = (t) => buildPack(ix, t, { save: false }).items;
  const one = buildPack(ix, q.query, { save: false }), base = one.items; add("0 first pack", q.id, measure(q, base));
  const add2 = names[q.id] ?? [], again = add2.length ? ask(`${q.query} ${add2.join(" ")}`) : base, only = add2.length ? add2.flatMap((n) => ask(`what does ${n} do?`)) : base;
  if (nf !== "-") { add("a1 question + names, second pack alone", q.id, measure(q, again)); add("a2 first pack and second pack together", q.id, measure(q, [...base, ...again])); add("a3 definitions of the names only", q.id, measure(q, only)); add("a4 a1 and a3 together", q.id, measure(q, [...again, ...only])); }
  // names in the first pack that the repository defines 1-3 times and the question does not hold; weight = number of ranges that hold it x rarity
  const seen = new Map(), had = new Set((q.query.match(/[\p{L}_$][\p{L}\p{N}_$]*/gu) ?? []).map(nameKey)); const N = ix.totalChunks(), defs = ix.db.prepare("SELECT count(*) c, min(name) n FROM symbols WHERE lname=?");
  for (const it of base) for (const k of new Set((it.lines.join("\n").match(/[A-Za-z_$][\w$]*/g) ?? []).map(nameKey))) if (k.length > 3 && !had.has(k)) seen.set(k, (seen.get(k) ?? 0) + 1);
  const cand = [...seen].map(([k, c]) => { const d = defs.get(k); return d.c >= 1 && d.c <= 3 ? { n: d.n, w: c * Math.log(N / (1 + ix.dfOf(`refs : "${k}"`).seen)) } : null; }).filter(Boolean).sort((a, b) => b.w - a.w || (a.n < b.n ? -1 : 1));
  if (one.search.intent !== "behaviour" || !cand.length) { for (const k of ["b1 rule: 1 name, both packs", "b2 rule: 2 names, both packs", "b3 rule: 3 names, both packs", "b4 best single name chosen with the key, both packs"]) add(k, q.id, measure(q, base)); continue; }
  for (const n of [1, 2, 3]) add(`b${n} rule: ${n} name${n > 1 ? "s" : ""}, both packs`, q.id, measure(q, [...base, ...ask(`${q.query} ${cand.slice(0, n).map((c) => c.n).join(" ")}`)]));
  let best = measure(q, base); for (const c of cand.slice(0, 80)) for (const t of [`${q.query} ${c.n}`, `what does ${c.n} do?`]) { const m = measure(q, [...base, ...ask(t)]); if (m.f > best.f || (m.f === best.f && m.good / m.all > best.good / best.all)) best = m; } add("b4 best single name chosen with the key, both packs", q.id, best); }
for (const k of Object.keys(T).sort()) { const t = T[k]; console.log(`${k.padEnd(52)} recall ${(100 * t.f / t.n).toFixed(1)} (${t.f}/${t.n})  precision ${(100 * t.good / t.all).toFixed(1)}  tokens/question ${Math.round(t.all / t.q)}`); }
if (process.env.PER) for (const [id, v] of Object.entries(per)) console.log(id, v.join(" "));
