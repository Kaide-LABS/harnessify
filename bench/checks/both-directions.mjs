// What the caller sentence says, in both directions, against the parsers' list of calls (truth.*, Ruby with receiverless calls added).
//   called names (a call outside tests, any form): how many are told "none found"            -> must be 0
//   names defined in the repository with no call anywhere in the parsers' list: how many are told "none found", and how many get a doubtful answer
// node both-directions.mjs <src dir> <repo> <db> <truth.jsonl> [json out]
import { readFileSync, writeFileSync } from "node:fs"; import { pathToFileURL } from "node:url";
const [src, repo, db, tf, out] = process.argv.slice(2), i = (f) => import(pathToFileURL(`${src}/${f}`).href);
const { HfyIndex } = await i("index.ts"), { isTestFile, LiveFiles } = await i("search.ts"), { nameKey } = await i("tokenize.ts"), { findCallers, describeCallers } = await i("callers.ts"), { languageOf } = await i("lexer.ts");
const ix = new HfyIndex(repo, db); ix.update(); const key = (n) => nameKey(n).replaceAll("$", "");
const called = new Map(), any = new Set(), unparsed = new Set();
for (const l of readFileSync(tf, "utf8").split("\n")) if (l) { const r = JSON.parse(l); if (r.length === 1) { unparsed.add(r[0]); continue; } if (!/^\w{2,}$/.test(r[2])) continue; const k = key(r[2]); any.add(k); if (isTestFile(r[0])) continue; if (!called.has(k)) called.set(k, { name: r[2], kinds: new Set(), at: `${r[0]}:${r[1]}` }); called.get(k).kinds.add(r[3]); }
const known = new Set(ix.db.prepare("SELECT path FROM files").all().map((r) => r.path));
const live = new LiveFiles(ix), say = (name, k) => { const t = describeCallers(findCallers(ix, (p) => live.get(p), name, k, isTestFile), 0).split("\ndefinition of")[0]; return [/: none found/.test(t) ? (/calls inside a definition of/.test(t) ? "own" : "none") : /: no certain call/.test(t) ? "doubt" : /not known/.test(t) ? "unknown" : "calls", t.length, t]; };
const BR = new Set(["call", "macro", "attr", "jsx"]), C = { none: 0, own: 0, doubt: 0, calls: 0, unknown: 0 }, B = { ...C }, D = { ...C }, eg = [], len = [], lang = {}; let dEg = [];
for (const [k, n] of called) { if (!known.has(n.at.replace(/:\d+$/, ""))) continue; const [s, l] = say(n.name, k), br = [...n.kinds].some((x) => BR.has(x)); (br ? B : C)[s]++; len.push(l); if (s === "none") eg.push(`${n.name} ${n.at} ${[...n.kinds]}`); }
for (const { name, path } of ix.db.prepare("SELECT s.name AS name, min(f.path) AS path FROM symbols s JOIN files f ON f.id=s.file_id GROUP BY s.lname").all()) { const k = key(name), g = languageOf(path); if (g === null || any.has(k) || !/^\w{2,}$/.test(name) || isTestFile(path)) continue; const [s, l, t] = say(name, k); D[s]++; (lang[g] ??= { none: 0, own: 0, doubt: 0, calls: 0, unknown: 0 })[s]++; len.push(l); if (s === "doubt") dEg.push(`${name} ${path} :: ${t}`); if (out) lang[g][s + "N"] = [...(lang[g][s + "N"] ?? []), name]; }
len.sort((a, b) => a - b); const show = (o) => Object.entries(o).filter(([k, v]) => v && !k.endsWith("N")).map(([k, v]) => `${k} ${v}`).join(", ");
console.log(`${repo.split("/").pop()}: called with brackets: ${show(B)} | called only without: ${show(C)} | defined, never called: ${show(D)} | sentence p50/p95/max ${len[len.length >> 1]}/${len[Math.floor(len.length * .95)]}/${len.at(-1)} | unparsed ${unparsed.size}${eg.length ? "\n    false none, e.g. " + eg.filter((_, j) => j % Math.ceil(eg.length / 6) === 0).join(" | ") : ""}`);
if (out) writeFileSync(out, JSON.stringify({ lang, falseNone: eg, doubts: dEg }, null, 1)); process.exit(0);
