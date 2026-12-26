// The question, the stored names and the guessed words as terms of the index.   node terms.mjs <checkout> <work>
import { readFileSync, writeFileSync, readdirSync } from "node:fs"; import { join } from "node:path"; import { pathToFileURL } from "node:url";
const [co, W] = process.argv.slice(2); const src = (f) => import(pathToFileURL(join(co, "src", f)).href);
const { tokenize, nameKey } = await src("tokenize.ts"); const { queryTerms } = await src("query-terms.ts"); const out = {};
for (const f of readdirSync(join(W, "dump")).filter((x) => x.endsWith(".q.json"))) for (const q of JSON.parse(readFileSync(join(W, "dump", f), "utf8"))) {
  const t = queryTerms(q.q); out[q.id] = { q: [...new Set([...t.words.flatMap((w) => tokenize(w)), ...tokenize(t.identifiers.join(" "))])],
    runs: q.runs.map((r) => r.none ? null : { names: r.names.map((n) => ({ key: nameKey(n.split(/[.:#/]+/).pop()).replaceAll("$", "").replace(/\W/g, ""), t: tokenize(n) })), words: r.words.map((w) => ({ key: nameKey(w), t: tokenize(w) })) }) };
}
writeFileSync(join(W, "dump", "terms.json"), JSON.stringify(out));
