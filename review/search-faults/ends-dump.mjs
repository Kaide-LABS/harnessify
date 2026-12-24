// The tool's symbol table as JSON lines, every language: path, language, name, line, end. Input of ends-ts.py. node ends-dump.mjs <src dir> <repo>
import { readFileSync, lstatSync } from "node:fs"; import { pathToFileURL } from "node:url";
const [src, repo] = process.argv.slice(2), i = (f) => import(pathToFileURL(`${src}/${f}`).href);
const { chunkFile } = await i("chunker.ts"), { listCandidateFiles, isIndexable } = await i("files.ts"), { languageOf } = await import(new URL("../../src/lexer.ts", import.meta.url).href);
for (const p of listCandidateFiles(repo).filter((x) => isIndexable(x) && languageOf(x))) { let t; try { if (!lstatSync(`${repo}/${p}`).isFile()) continue; t = readFileSync(`${repo}/${p}`, "utf8"); } catch { continue; } if (t.length > 400000 || t.includes("\0")) continue;
  const o = []; for (const c of chunkFile(p, t)) { if (c.symbol && c.kind === "symbol") o.push([c.symbol, c.startLine, c.symbolEnd ?? c.endLine]); for (const n of c.inner ?? []) o.push([n.symbol, n.line, n.end ?? c.endLine]); } if (o.length) console.log(JSON.stringify([p, languageOf(p), o])); }
