// Pieces cut and named anew (experiment): what stands outside functions (heads of files, constants, settings) is cut at blank lines into blocks of at most 14 lines,
// imports apart; every piece carries the names it lies in (class, function, file). Uses the product's tokenizer.   node export2.mjs <checkout> <work> <project>
import { createWriteStream } from "node:fs"; import { join } from "node:path"; import { pathToFileURL } from "node:url";
const [co, W, repo] = process.argv.slice(2); const src = (f) => import(pathToFileURL(join(co, "src", f)).href);
const { HfyIndex } = await src("index.ts"); const { isTestFile } = await src("search.ts"); const { tokenize, references } = await src("tokenize.ts"); const { isCodeFile } = await src("chunker.ts");
const ix = new HfyIndex(join(W, "repos", repo), join(W, "idx", `${repo}.db`));
const IMPORT = /^\s*(import\b|from\s+\S+\s+import|use\s|using\s|require\b|package\b|#include|alias\s|extern crate|mod \w+;|namespace\b|export \* from|\}\s*from\s|"[\w./-]+"$)|^\s*(\/\/|\*|\/\*|#(?!\[)).{0,120}(copyright|licen[sc]e|warranties)/i;
const files = ix.db.prepare("SELECT id, path FROM files ORDER BY path").all(); const out = createWriteStream(join(W, "dump", `${repo}.v2.jsonl`)); let id = 0;
for (const f of files) {
  const lines = (ix.reader.read(f.path) ?? Buffer.from("")).toString("utf8").split(/\r?\n/); const code = isCodeFile(f.path), test = isTestFile(f.path);
  const syms = ix.db.prepare('SELECT name, start, "end" AS e FROM symbols WHERE file_id=? ORDER BY start').all(f.id);
  const put = (s, e, y, k) => { const x = lines.slice(s - 1, e).join("\n"); if (x.trim() === "") return;
    const ctx = [...new Set(syms.filter((z) => z.start < s && z.e >= e && z.name !== y).map((z) => z.name))];
    out.write(JSON.stringify({ id: id++, p: f.path, s, e, y, k, c: code ? 1 : 0, t: test ? 1 : 0, x, w: tokenize(x).join(" "), wy: y ? tokenize(y).join(" ") : "", wc: tokenize(ctx.join(" ")).join(" "), wp: tokenize(f.path).join(" "), ctx, r: [...new Set(references(x, y))] }) + "\n"); };
  for (const c of ix.db.prepare('SELECT start, "end" AS e, symbol, kind FROM chunks WHERE file_id=? ORDER BY start, id').all(f.id)) {
    const inFn = syms.some((z) => z.start < c.start && z.e >= c.e && z.e - z.start < 400 && !/^[A-Z]/.test(z.name));
    if (!code || c.symbol !== null || (inFn && c.kind !== "preamble")) { put(c.start, c.e, c.symbol, c.kind); continue; }
    let from = c.start, imp = null; const flush = (to) => { if (to >= from) put(from, to, null, imp ? "imports" : "block"); from = to + 1; };
    for (let n = c.start; n <= c.e; n++) { const l = lines[n - 1] ?? ""; const i = l.trim() === "" ? imp : IMPORT.test(l);
      if (imp !== null && i !== imp && n > from) { flush(n - 1); }
      imp = i; if (n - from + 1 >= 14 || (l.trim() === "" && n - from + 1 >= 6)) { flush(n); imp = null; } }
    flush(c.e);
  }
}
out.end(); ix.close(); console.log(repo, id);
