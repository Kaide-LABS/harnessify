// From the final review (branch review/index-v2-quality, review/quality/calls.mjs), changed only to also read results of this version, which lists what it does not show.
// How many real call sites does the caller lookup lose? For every function in the symbol table with 1-2 definitions, asks "what calls NAME()?" and compares the
// answer with a plain scan of non-test code files (comments and strings removed by a small state machine). node calls.mjs <src> <repo> <db> <sample>
import { pathToFileURL } from "node:url"; import { readFileSync } from "node:fs";
const [src, repo, db, N] = process.argv.slice(2), i = (f) => import(pathToFileURL(`${src}/${f}`).href);
const { HfyIndex } = await i("index.ts"), { searchIndex, isTestFile, LiveFiles } = await i("search.ts"), { isCodeFile } = await i("chunker.ts"), { nameKey } = await i("tokenize.ts");
const ix = new HfyIndex(repo, db); ix.update(); const lf = new LiveFiles(ix);
function strip(t, py) { // comments and string contents -> spaces, newlines kept
  let o = "", k = 0; const n = t.length;
  while (k < n) { const c = t[k], c2 = t.slice(k, k + 2), c3 = t.slice(k, k + 3); let e;
    if (py ? c === "#" : c2 === "//") { e = t.indexOf("\n", k); if (e < 0) e = n; }
    else if (!py && c2 === "/*") { e = t.indexOf("*/", k + 2); e = e < 0 ? n : e + 2; }
    else if (py && (c3 === '"""' || c3 === "'''")) { e = t.indexOf(c3, k + 3); e = e < 0 ? n : e + 3; }
    else if (c === '"' || c === "'" || (c === "`" && !py)) { e = k + 1; while (e < n && t[e] !== c && (c === "`" || t[e] !== "\n")) e += t[e] === "\\" && c !== "`" ? 2 : 1; e++; }
    if (e === undefined) { o += c; k++; } else { o += t.slice(k, e).replace(/[^\n]/g, " "); k = e; } }
  return o.split("\n"); }
const files = ix.db.prepare("SELECT path FROM files ORDER BY path").all().map((r) => r.path).filter((p) => isCodeFile(p) && !isTestFile(p));
const sites = new Map(); let lost = 0, code = 0; const lostFiles = {};
for (const p of files) { const t = readFileSync(`${repo}/${p}`, "utf8"); const L = strip(t, p.endsWith(".py")), tool = lf.get(p)?.code ?? [];
  L.forEach((l, x) => { if (l.trim()) { code++; if (!(tool[x] ?? "").trim()) { lost++; lostFiles[p] = (lostFiles[p] ?? 0) + 1; } }
    for (const m of l.matchAll(/([A-Za-z_][\w]*)\(/g)) { if (/\b(?:def|func|function\*?|class)\s+(?:\([^)]*\)\s*)?$/.test(l.slice(0, m.index))) continue; const k = nameKey(m[1]); if (!sites.has(k)) sites.set(k, []); sites.get(k).push([p, x + 1]); } }); }
console.log(`code lines ${code}, blanked by the tool as if comment or doc string ${lost}`, JSON.stringify(Object.entries(lostFiles).sort((a, b) => b[1] - a[1]).slice(0, 4)));
const syms = ix.db.prepare("SELECT name, count(*) n FROM symbols s JOIN files f ON f.id=s.file_id GROUP BY lname HAVING n <= 2 ORDER BY lname").all().filter((r) => sites.has(nameKey(r.name)) && !/^(test|Test)/.test(r.name) && r.name.length > 3 && /^\w+$/.test(r.name));
const step = Math.max(1, Math.floor(syms.length / Number(N))); const at = ix.db.prepare('SELECT c.symbol FROM chunks c JOIN files f ON f.id=c.file_id WHERE f.path=? AND c.start<=? AND c."end">=?'), W = {}, eg = []; let asked = 0, tot = 0, found = 0, none = 0, stated = 0, notCallers = 0, wrongName = []; 
for (let a = 0; a < syms.length; a += step) { const name = syms[a].name, truth = sites.get(nameKey(name)); const s = searchIndex(ix, `what calls ${name}()?`, {}); const d = s.intent === "callers" ? s.hits.slice(0, s.direct) : [];
  asked++; tot += truth.length; const f = truth.filter(([p, l]) => d.some((h) => h.path === p && h.start <= l && l <= h.end)).length; found += f;
  const own = new Set((s.callers ?? []).flatMap((c) => c.own.map((p) => `${p.path}:${p.line}`))); const total = ix.dfOf(`refs : "${nameKey(name)}"`, 401).seen; for (const [p, l] of truth) if (!d.some((h) => h.path === p && h.start <= l && l <= h.end)) { if (own.has(`${p}:${l}`)) stated++; const c = at.get(p, l, l); const line = (lf.get(p)?.code ?? [])[l - 1] ?? ""; const why = c?.symbol && nameKey(c.symbol) === nameKey(name) ? "inside the function's own chunk" : !line.includes(name) && !line.trim() ? "line taken for a comment" : total > 400 ? "over 400 references" : /\b(?:JSON|Math|Object|Array|Number|String|Promise|Reflect|Symbol|Date|console)\.$/.test(line.split(name)[0]) ? "method of the language" : "other"; W[why] = (W[why] ?? 0) + 1; if ((why === "other" || why.startsWith("line")) && eg.length < 30) eg.push(`${name} ${p}:${l}`); }
  if (s.uncalled?.length || s.callers?.some((c) => c.calls.length + c.own.length === 0)) { none++; if (wrongName.length < 5) wrongName.push(name); } else if (s.intent !== "callers") notCallers++; }
console.log(`names asked ${asked}; call sites ${tot}, returned ${found} (${(100 * found / tot).toFixed(1)}%); not returned but counted in the answer as inside the function itself: ${stated}; tool said "no call was found" though there is one: ${none}`, wrongName.join(' '), `; not treated as a caller question: ${notCallers}`);
console.log("lost because:", JSON.stringify(W), "examples:", eg.join("; "));
