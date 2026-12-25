// Code files that the index takes. node paths.mjs <src dir> <repo>
import { lstatSync } from "node:fs"; import { pathToFileURL } from "node:url"; const [src, repo] = process.argv.slice(2), i = (f) => import(pathToFileURL(`${src}/${f}`).href);
const { listCandidateFiles, isIndexable, MAX_FILE_BYTES } = await i("files.ts"), { languageOf } = await i("lexer.ts");
for (const p of listCandidateFiles(repo)) try { const s = lstatSync(`${repo}/${p}`); if (isIndexable(p) && languageOf(p) && s.isFile() && s.size <= MAX_FILE_BYTES) console.log(p); } catch {}
