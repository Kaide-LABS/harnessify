// Names that are only ever called WITHOUT brackets (Ruby "foo x", Kotlin and Swift "foo { }"): what does the answer claim, and does it show a real call? Works on all three versions.
// node no-brackets.mjs <src dir> <repo> <db> <truth.jsonl> <names>
import { readFileSync } from "node:fs"; import { pathToFileURL } from "node:url"; import { createHash } from "node:crypto";
const [src, repo, db, tf, N] = process.argv.slice(2), i = (f) => import(pathToFileURL(`${src}/${f}`).href);
const { HfyIndex } = await i("index.ts"), { buildPack } = await i("pack.ts"); const ix = new HfyIndex(repo, db); ix.update(); const test = (p) => /(^|\/)(tests?|spec|features|__tests__)\/|[._-](test|spec)\.|Test\.\w+$|Test[A-Z]\w*\.kt$/i.test(p);
const by = new Map(); for (const l of readFileSync(tf, "utf8").split("\n")) if (l) { const [p, line, n, k] = JSON.parse(l); if (!n || test(p)) continue; if (!by.has(n)) by.set(n, []); by.get(n).push([p, line, k]); }
const h = (s) => createHash("md5").update(s).digest("hex"), names = [...by].filter(([n, s]) => n.length > 3 && s.every((x) => ["lambda", "command", "bare"].includes(x[2]))).sort((a, b) => (h(a[0]) < h(b[0]) ? -1 : 1)).slice(0, Number(N));
let none = 0, noneAndShown = 0, shown = 0, other = 0; const eg = [];
for (const [n, sites] of names) { const p = buildPack(ix, `what calls ${n}()?`, { save: false }), head = p.text.split("\n## ")[0], says = /none found|no call of \S+ was found/.test(head), sh = sites.some(([f, l]) => p.items.some((x) => x.path === f && x.start <= l && l <= x.end)); shown += sh; if (says) { none++; if (sh) noneAndShown++; else if (eg.length < 4) eg.push(`${n} ${sites[0][0]}:${sites[0][1]}`); } }
console.log(`${repo.split("/").pop().padEnd(13)} names ${names.length}: the answer says there is no call ${none} (a real call is shown all the same ${noneAndShown}); a real call is shown ${shown}   ${eg.join(" | ")}`); process.exit(0);
