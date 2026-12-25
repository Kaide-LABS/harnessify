// Time of each caller question, written before and after it is asked, so that one that hangs is seen.   node slowest.mjs <src> <repo> <db> <names.json>
import { readFileSync, writeSync } from "node:fs"; import { pathToFileURL } from "node:url";
const [src, repo, db, names] = process.argv.slice(2), i = (f) => import(pathToFileURL(`${src}/${f}`).href), { HfyIndex } = await i("index.ts"), { buildPack } = await i("pack.ts");
let t = performance.now(); const ix = new HfyIndex(repo, db); ix.update(); writeSync(1, `index ${Math.round(performance.now() - t)} ms\n`);
for (const n of JSON.parse(readFileSync(names, "utf8"))) { t = performance.now(); writeSync(1, `${n} `); buildPack(ix, `what calls ${n}()?`, { save: false }); writeSync(1, `${Math.round(performance.now() - t)} ms\n`); }
