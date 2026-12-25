// "what calls X()?" for names that are called, against truth.* . node false-none.mjs <src dir> <repo> <db> <truth.jsonl> <seconds> [all|rare]
// Reads the TEXT of the answer. A place counts as listed if its line is in the answer or in the structured doubts. rare: names with one or two call sites outside tests first, where one misreading is enough.
import { readFileSync } from "node:fs"; import { pathToFileURL } from "node:url"; import { createHash } from "node:crypto";
const [src, repo, db, tf, secs, mode = "all"] = process.argv.slice(2), i = (f) => import(pathToFileURL(`${src}/${f}`).href);
const { HfyIndex } = await i("index.ts"), { isTestFile } = await i("search.ts"), { buildPack } = await i("pack.ts"), { nameKey } = await i("tokenize.ts");
const ix = new HfyIndex(repo, db); ix.update(); const known = new Set(ix.db.prepare("SELECT path FROM files").all().map((r) => r.path));
const by = new Map(); let unparsed = 0;
for (const l of readFileSync(tf, "utf8").split("\n")) if (l) { const r = JSON.parse(l); if (r.length === 1) { unparsed++; continue; } if (!known.has(r[0]) || isTestFile(r[0]) || !/^\w{2,}$/.test(r[2])) continue; const k = nameKey(r[2]).replaceAll("$", ""); if (!by.has(k)) by.set(k, { name: r[2], sites: new Map() }); const m = by.get(k).sites, s = `${r[0]}:${r[1]}`; if (!m.has(s) || r[3] === "call") m.set(s, r[3]); }
const h = (s) => createHash("md5").update(s).digest("hex"); let names = [...by.values()].filter((n) => mode === "all" || [...n.sites.values()].length <= 2).sort((a, b) => (h(a.name) < h(b.name) ? -1 : 1));
const C = {}, bump = (k, f, n = 1) => { (C[k] ??= { sites: 0, found: 0, listed: 0, value: 0, silent: 0 })[f] += n; };
const fn = [], fnOther = [], silent = [], notAsked = []; let asked = 0, len = [], slow = 0, doubtsLen = []; const end = performance.now() + Number(secs) * 1000;
for (const n of names) { if (performance.now() > end) break; const t0 = performance.now(), p = buildPack(ix, `what calls ${n.name}()?`, { save: false }), s = p.search; slow = Math.max(slow, performance.now() - t0); asked++;
  const note = p.text.split("\nwords of the question")[0].split("\n").slice(3).join("\n"); const c = s.callers?.[0]; if (!c) { notAsked.push(n.name); continue; } len.push(note.length); if (c.doubts) doubtsLen.push(c.doubts.length);
  const at = (l) => new Set((l ?? []).map((x) => `${x.path}:${x.line}`)), calls = at([...c.calls, ...c.own, ...c.testCalls]), doubt = at(c.doubts), other = at([...c.values, ...c.imports, ...c.unclear, ...(c.definitions ?? [])]);
  const none = /^calls of \S+: none found/m.test(note), kinds = [...n.sites.values()], withBracket = [...n.sites].filter(([, k]) => k === "call" || k === "macro" || k === "attr");
  for (const [s2, k] of n.sites) { bump(k, "sites"); if (calls.has(s2)) bump(k, "found"); else if (doubt.has(s2)) bump(k, "listed"); else if (other.has(s2)) bump(k, "value"); else { bump(k, "silent"); if (k === "call" && silent.length < 400) silent.push(`${n.name} ${s2}`); } }
  const hidden = withBracket.filter(([s2]) => !calls.has(s2)), hiddenOther = [...n.sites].filter(([s2]) => !calls.has(s2)); // calls inside its own definition are named in the answer
  if (none && hiddenOther.length) (hidden.length ? fn : fnOther).push(`${n.name} ${hidden[0]?.[0] ?? hiddenOther[0].join(" ")}`); }
len.sort((a, b) => a - b); doubtsLen.sort((a, b) => a - b);
const out = { repo: repo.split("/").pop(), names: names.length, asked, notAsked: notAsked.length, unparsed, falseNone: fn.length, falseNoneNoBracket: fnOther.length, kinds: C, note: { p50: len[len.length >> 1], p95: len[Math.floor(len.length * .95)], max: len.at(-1) }, doubts: { p50: doubtsLen[doubtsLen.length >> 1], p95: doubtsLen[Math.floor(doubtsLen.length * .95)] }, slowestMs: Math.round(slow), eg: fn.slice(0, 25), egNoBracket: fnOther.slice(0, 8), egSilent: silent.filter((_, j) => j % Math.ceil(silent.length / 12) === 0) };
console.log(JSON.stringify(out)); ix.close(); process.exit(0);
