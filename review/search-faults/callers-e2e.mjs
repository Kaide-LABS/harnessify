// "what calls X()?" against the independent list of truth.py. Works on both versions of the code. node callers-e2e.mjs <src dir> <repo> <db> <truth.jsonl> <names>
import { readFileSync } from "node:fs"; import { pathToFileURL } from "node:url";
const [src, repo, db, tf, N] = process.argv.slice(2), i = (f) => import(pathToFileURL(`${src}/${f}`).href);
const { HfyIndex } = await i("index.ts"), { isTestFile } = await i("search.ts"), { buildPack } = await i("pack.ts"), { nameKey } = await i("tokenize.ts");
const ix = new HfyIndex(repo, db); ix.update();
const sites = new Map(), skip = new Set(); for (const l of readFileSync(tf, "utf8").split("\n")) if (l) { const r = JSON.parse(l); if (r.length === 1) { skip.add(r[0]); continue; } if (isTestFile(r[0])) continue; const k = nameKey(r[2]).replaceAll("$", ""); if (!sites.has(k)) sites.set(k, new Set()); sites.get(k).add(`${r[0]}:${r[1]}`); }
const known = new Set(ix.db.prepare("SELECT path FROM files").all().map((r) => r.path));
const syms = ix.db.prepare("SELECT name, lname FROM symbols GROUP BY lname ORDER BY lname").all().filter((s) => s.name.length > 3 && /^\w+$/.test(s.name) && sites.has(s.lname)); const step = Math.max(1, syms.length / Number(N));
let asked = 0, truth = 0, got = 0, extra = 0, falseNone = [], badCount = [], notAsked = 0, eg = [], shownWrong = 0;
for (let a = 0; a < syms.length; a += step) { const { name, lname } = syms[Math.floor(a)]; const want = [...sites.get(lname)].filter((s) => known.has(s.slice(0, s.lastIndexOf(":")))); if (want.length === 0) continue;
  const p = buildPack(ix, `what calls ${name}()?`, { save: false }), s = p.search; asked++; truth += want.length;
  if (s.callers) { const c = s.callers[0]; if (!c) { notAsked++; continue; } const all = new Set([...c.calls, ...c.own].map((x) => `${x.path}:${x.line}`)); const miss = want.filter((w) => !all.has(w)); got += want.length - miss.length; if (miss.length && eg.length < 8) eg.push(`${name}: ${miss[0]}`);
    const more = c.calls.filter((x) => !sites.get(lname).has(`${x.path}:${x.line}`) && !skip.has(x.path)); extra += more.length; if (more.length && badCount.length < 6) badCount.push(`${name}: ${more[0].path}:${more[0].line}`);
    if (c.calls.length + c.own.length === 0) falseNone.push(`${name} (${want[0]})`);
    const m = /^calls of \S+: (\d+) found, (?:(\d+) shown|(all shown|shown))/m.exec(p.text); if (m) { const n = c.calls.filter((x) => p.items.some((q) => q.path === x.path && q.start <= x.line && x.line <= q.end)).length; if (Number(m[1]) !== c.calls.length || (m[2] ? Number(m[2]) !== n : n !== c.calls.length)) shownWrong++; } }
  else { const d = s.intent === "callers" ? s.hits.slice(0, s.direct) : []; const f = want.filter((w) => { const j = w.lastIndexOf(":"), q = w.slice(0, j), l = Number(w.slice(j + 1)); return d.some((h) => h.path === q && h.start <= l && l <= h.end); }).length; got += f; if (s.uncalled?.length) falseNone.push(name); } }
console.log(`${repo.split("/").pop().padEnd(11)} names ${asked}, call sites ${truth}, found or counted ${got} (${(100 * got / truth).toFixed(1)}%), listed but not a call by the parser ${extra}, wrong shown/found numbers ${shownWrong}, "none found" though there is one: ${falseNone.length}`);
if (process.env.V) { console.log("  false none:", falseNone.slice(0, 6).join("; ")); console.log("  missed:", eg.join("; ")); console.log("  extra:", badCount.join("; ")); }
