// For every "name(" in every code file: does src/lexer.ts call it code or text? JSON lines for oracle.py. Also reports slow files. node oracle-dump.mjs <src dir> <repo>
import { readFileSync, lstatSync } from "node:fs"; import { pathToFileURL } from "node:url";
const [src, repo] = process.argv.slice(2), i = (f) => import(pathToFileURL(`${src}/${f}`).href);
const { lex, languageOf } = await i("lexer.ts"), { listCandidateFiles, isIndexable, MAX_FILE_BYTES } = await i("files.ts"); const { isUtf8 } = await import("node:buffer");
let slow = ["", 0], total = 0, bytes = 0;
for (const p of listCandidateFiles(repo).filter((x) => isIndexable(x) && languageOf(x) !== null)) {
  let b; try { if (!lstatSync(`${repo}/${p}`).isFile()) continue; b = readFileSync(`${repo}/${p}`); } catch { continue; }
  if (b.length > MAX_FILE_BYTES || !isUtf8(b) || b.includes(0)) continue;
  const t = b.toString("utf8"), t0 = performance.now(), { code } = lex(p, t), ms = performance.now() - t0; total += ms; bytes += b.length; if (ms > slow[1]) slow = [p, ms];
  const at = []; let u = 0, o = 0;
  for (const m of t.matchAll(/[A-Za-z_][A-Za-z0-9_]*(?=\()/g)) { o += Buffer.byteLength(t.slice(u, m.index)); u = m.index; at.push([o, m[0], code[m.index] === t[m.index] ? 1 : 0]); }
  console.log(JSON.stringify([p, languageOf(p), at]));
}
console.error(`${repo.split("/").pop()}: ${(bytes / 1e6).toFixed(1)} MB in ${total.toFixed(0)} ms, slowest ${slow[0]} ${slow[1].toFixed(0)} ms`);
