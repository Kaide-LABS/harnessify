// Lines that lie in an indexed file but in no indexed text: preamble lines after 40 and chunk text after 24,000 chars. usage: preamble_loss.ts <dir>...
import { readFileSync } from "node:fs";
import { chunkFile } from "../../src/chunker.ts";
import { isIndexable, listCandidateFiles } from "../../src/files.ts";
for (const d of process.argv.slice(2)) { let lines = 0, lost = 0, files = 0, lostFiles = 0, cut = 0; const ex: string[] = [];
  for (const f of listCandidateFiles(d).filter(isIndexable)) { let t: string; try { t = readFileSync(`${d}/${f}`, "utf8"); } catch { continue; } if (t.length > 400_000 || t.includes("\0")) continue; files++; lines += t.split("\n").length; let l = 0;
    for (const c of chunkFile(f, t)) { if (c.kind === "preamble" && c.endLine > 40) l += c.endLine - 40; if (c.text.length > 24000) cut++; }
    if (l > 0) { lost += l; lostFiles++; ex.push(`${f} (${l})`); } }
  console.log(d, { files, lines, unindexedPreambleLines: lost, filesAffected: lostFiles, chunksOver24kChars: cut, biggest: ex.sort((a, b) => Number(/\((\d+)/.exec(b)![1]) - Number(/\((\d+)/.exec(a)![1])).slice(0, 4) }); }
