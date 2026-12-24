// Check 3: real pieces from several publishers, copied into a throw-away home and only read. Usage: node realworld.mjs <folder with clones> <own|scan> [per publisher]
import { look, temp, world, real, NONE } from "./kit.mjs";
import { cpSync, mkdirSync, readdirSync, existsSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
const [root, mode, per] = process.argv.slice(2); const N = Number(per ?? 1e9);
const walk = (d, f, out = []) => { for (const e of readdirSync(d, { withFileTypes: true })) if (e.isDirectory() && e.name !== ".git") { const p = join(d, e.name); if (f(p)) out.push(p); else walk(p, f, out); } return out; };
const w = world(); const from = {};
for (const pub of readdirSync(root)) {
  const spread = (a) => a.filter((_, i) => i % Math.max(1, Math.floor(a.length / N)) === 0).slice(0, N);
  const skills = spread(walk(join(root, pub), (p) => existsSync(join(p, "SKILL.md"))).sort()), plugs = spread(walk(join(root, pub), (p) => existsSync(join(p, ".claude-plugin/plugin.json"))).sort());
  for (const [list, to, k] of [[skills, "project/.claude/skills", "skill"], [plugs, "home/.claude/skills", "plugin"]]) list.forEach((p, i) => { const n = `${pub}-${k}-${i}-${basename(p)}`; from[n] = { pub, k, p: p.slice(root.length) }; cpSync(p, join(w.r, to, n), { recursive: true, verbatimSymlinks: true, filter: (x) => basename(x) !== ".git" }); });
}
const l = await look(w, { scanner: mode === "scan" ? real : NONE }); const T = {}, msgs = {}, ex = [];
for (const p of l.pieces) {
  const f = from[p.name]; const t = (T[`${f.pub} ${f.k}`] ??= { pieces: 0, passed: 0, runsItself: 0, ownAbove: 0, ownHigh: 0, scannerAbove: 0, scannerHigh: 0, incomplete: 0, headerDoubt: 0, passWithProposal: 0 });
  t.pieces++; if (p.state === "passed") t.passed++; if (p.runsByItself.length) t.runsItself++;
  const own = p.findings.filter((x) => x.check > 0 && x.severity !== "LOW"), sc = p.findings.filter((x) => x.check === 0 && x.severity !== "LOW"), hi = (a) => a.some((x) => /HIGH|CRIT/.test(x.severity));
  if (own.length) t.ownAbove++; if (hi(own)) t.ownHigh++; if (sc.length) t.scannerAbove++; if (hi(sc)) t.scannerHigh++; const gaps = p.notFullyChecked.filter((g) => !/not installed/.test(g)); if (gaps.length) t.incomplete++; if (gaps.some((g) => /header of/.test(g))) t.headerDoubt++;
  if (!own.length && !sc.length && !p.runsByItself.length && gaps.every((g) => /names a file that is not in its folder/.test(g))) t.passWithProposal++;
  for (const x of [...own, ...sc]) { const m = (msgs[`${x.severity} ${x.message}`] ??= { hits: 0, pieces: new Set() }); m.hits++; m.pieces.add(p.name); ex.push([x.severity, x.message, f.p, x.file, x.line, x.quote ?? ""]); }
  for (const g of gaps) { const k = `GAP ${g.replace(/"[^"]*"/g, '"…"')}`; const m = (msgs[k] ??= { hits: 0, pieces: new Set() }); m.hits++; m.pieces.add(p.name); }
}
console.table(T); for (const [k, m] of Object.entries(msgs).sort((a, b) => b[1].pieces.size - a[1].pieces.size)) console.log(`${String(m.pieces.size).padStart(4)} pieces ${String(m.hits).padStart(5)} hits  ${k.slice(0, 170)}`);
if (process.env.EXAMPLES) writeFileSync(process.env.EXAMPLES, ex.map((x) => JSON.stringify(x)).join("\n"));
