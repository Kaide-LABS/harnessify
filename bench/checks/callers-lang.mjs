// From the second review (review/search-faults/callers-e2e.mjs), changed to count by language of the calling file, and to count what the answer lists as "not counted as calls".
// "what calls X()?" against the independent list of truth.py. node callers-lang.mjs <src dir> <repo> <db> <truth.jsonl> <names>. Prints JSON: language -> counts
import { readFileSync } from "node:fs"; import { pathToFileURL } from "node:url";
const [src, repo, db, tf, N] = process.argv.slice(2), i = (f) => import(pathToFileURL(`${src}/${f}`).href);
const { HfyIndex } = await i("index.ts"), { isTestFile } = await i("search.ts"), { buildPack } = await i("pack.ts"), { nameKey } = await i("tokenize.ts");
const ix = new HfyIndex(repo, db); ix.update();
const LANG = { ts: "JavaScript/TypeScript", tsx: "JavaScript/TypeScript", js: "JavaScript/TypeScript", jsx: "JavaScript/TypeScript", mjs: "JavaScript/TypeScript", cjs: "JavaScript/TypeScript", mts: "JavaScript/TypeScript", py: "Python", go: "Go", rs: "Rust", java: "Java", kt: "Kotlin", kts: "Kotlin", scala: "Scala", swift: "Swift", cs: "C#", php: "PHP", rb: "Ruby", c: "C/C++", h: "C/C++", cc: "C/C++", cpp: "C/C++", hpp: "C/C++" };
const langOf = (site) => LANG[/\.(\w+):\d+$/.exec(site)[1].toLowerCase()] ?? "other";
const sites = new Map(); for (const l of readFileSync(tf, "utf8").split("\n")) if (l) { const r = JSON.parse(l); if (r.length === 1 || isTestFile(r[0])) continue; const k = nameKey(r[2]).replaceAll("$", ""); if (!sites.has(k)) sites.set(k, new Set()); sites.get(k).add(`${r[0]}:${r[1]}`); }
const known = new Set(ix.db.prepare("SELECT path FROM files").all().map((r) => r.path));
// the names are drawn from those that are called, not from the symbol table, so that two versions are asked the same questions
const names = [...sites.entries()].filter(([k, s]) => k.length > 3 && /^\w+$/.test(k) && [...s].some((x) => known.has(x.slice(0, x.lastIndexOf(":"))))).map(([k]) => k).sort();
const defined = new Map(); for (const r of ix.db.prepare("SELECT name, lname FROM symbols ORDER BY lname, name").all()) if (!defined.has(r.lname)) defined.set(r.lname, r.name);
const asked = process.env.NAMES ? JSON.parse(readFileSync(process.env.NAMES, "utf8")) : (() => { const d = names.filter((n) => defined.has(n)).map((n) => defined.get(n)); const step = Math.max(1, d.length / Number(N)); const out = []; for (let a = 0; a < d.length; a += step) out.push(d[Math.floor(a)]); return out; })();
if (process.env.PRINT_NAMES) { console.log(JSON.stringify(asked)); process.exit(); }
const T = {}, falseNone = [], missed = []; const t = (l) => (T[l] ??= { sites: 0, found: 0, listed: 0 }); let chars = 0, asks = 0;
for (const name of asked) {
  const want = [...(sites.get(nameKey(name).replaceAll("$", "")) ?? [])].filter((s) => known.has(s.slice(0, s.lastIndexOf(":")))); if (want.length === 0) continue; asks++;
  const p = buildPack(ix, `what calls ${name}()?`, { save: false }); const c = p.search.callers?.[0];
  const at = (l) => new Set((l ?? []).map((x) => `${x.path}:${x.line}`)); const all = at(c ? [...c.calls, ...c.own] : []), doubts = at(c?.doubts); const line = p.notes[0] ?? ""; chars += line.length;
  for (const w of want) { const l = t(langOf(w)); l.sites++; if (all.has(w)) l.found++; else if (doubts.has(w)) { l.listed++; missed.push(`${name} ${w} listed`); } else missed.push(`${name} ${w}`); }
  if (/none found/.test(line) && !c?.own.length) falseNone.push(`${name} (${want[0]})`);
}
console.log(JSON.stringify({ repo: repo.split("/").pop(), asks, noteChars: Math.round(chars / asks), falseNone, T, missed: missed.slice(0, 12) }));
