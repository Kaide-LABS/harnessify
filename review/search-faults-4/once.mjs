// Asks about every name that stands exactly once in the code of a project (counted here, not by the tool). Which are told "none found"? Prints name, place.
// The project is first copied to a folder with only its text files that the tool indexes, so that packed and ignored files do not hide the answer.
// node once.mjs <src dir> <repo> <work dir> <most names>
import { cpSync, lstatSync, mkdirSync, readFileSync, rmSync } from "node:fs"; import { dirname, join } from "node:path"; import { execFileSync } from "node:child_process"; import { pathToFileURL } from "node:url";
const [src, repo, work, N] = process.argv.slice(2), i = (x) => import(pathToFileURL(`${src}/${x}`).href), name = repo.split("/").pop(), d = join(work, name);
const { HfyIndex } = await i("index.ts"), { isIndexable, looksSecret } = await i("files.ts"), { isTestFile, LiveFiles } = await i("search.ts"), { nameKey } = await i("tokenize.ts"), { findCallers, describeCallers } = await i("callers.ts"), { languageOf } = await i("lexer.ts");
rmSync(d, { recursive: true, force: true }); mkdirSync(d, { recursive: true });
const seen = new Map();
for (const p of execFileSync("git", ["ls-files", "-z"], { cwd: repo, maxBuffer: 1 << 28 }).toString().split("\0")) {
  if (p === "" || !isIndexable(p) || looksSecret(p)) continue; if (!lstatSync(join(repo, p), { throwIfNoEntry: false })?.isFile()) continue; let t; try { t = readFileSync(join(repo, p)); } catch { continue; } if (t.length > 400_000 || t.includes(0)) continue;
  mkdirSync(dirname(join(d, p)), { recursive: true }); cpSync(join(repo, p), join(d, p));
  const code = languageOf(p) !== null; for (const m of t.toString("utf8").matchAll(/[A-Za-z_]\w*/g)) { const k = m[0].replaceAll("_", "").toLowerCase(); const o = seen.get(k); if (o) o.n++; else seen.set(k, { n: 1, w: m[0], p, code }); }
}
const once = [...seen.values()].filter((o) => o.n === 1 && o.code && o.w.length > 2 && !isTestFile(o.p)); const step = Math.max(1, once.length / Number(N));
const ix = new HfyIndex(d, join(work, `${name}.db`)); ix.update(); const live = new LiveFiles(ix); let asked = 0, none = 0;
for (let a = 0; a < once.length; a += step) { const o = once[Math.floor(a)]; asked++; const c = findCallers(ix, (p) => live.get(p), o.w, nameKey(o.w).replaceAll("$", ""), isTestFile); if (c.only !== null) { none++; console.log(JSON.stringify([o.w, c.only.path, c.only.line])); } }
console.error(`${name}: ${once.length} names stand once in code, ${asked} asked, ${none} told "none found"`); ix.close();
