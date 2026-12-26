// From the final review, changed only to use the end of an inner function where the version under test has one.
// Writes the tool's symbol table as JSON lines: path, name, start, end. node ends.mjs <src> <repo>
import { readFileSync } from "node:fs"; import { pathToFileURL } from "node:url";
const [src, repo] = process.argv.slice(2), i = (f) => import(pathToFileURL(`${src}/${f}`).href);
const { chunkFile } = await i("chunker.ts"), { listCandidateFiles } = await i("files.ts");
for (const p of listCandidateFiles(repo).filter((x) => /\.(py|go)$/.test(x))) { let t; try { t = readFileSync(`${repo}/${p}`, "utf8"); } catch { continue; } if (t.length > 400000) continue; for (const c of chunkFile(p, t)) { if (c.symbol && c.kind === "symbol") console.log(JSON.stringify([p, c.symbol, c.startLine, c.symbolEnd ?? c.endLine])); for (const n of c.inner ?? []) console.log(JSON.stringify([p, n.symbol, n.line, n.end ?? c.endLine])); } }
