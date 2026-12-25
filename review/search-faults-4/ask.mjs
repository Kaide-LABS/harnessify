// Small folders: what does each version say?   node ask.mjs <src dir> [filter]
// Each case: title, files, name, truth ("used" = the one place, or another, uses the name; "def" = control, nothing uses it)
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs"; import { dirname, join } from "node:path"; import { tmpdir } from "node:os"; import { pathToFileURL } from "node:url";
import { CASES } from "./ask-cases.mjs";
const src = process.argv[2], f = process.argv[3], i = (x) => import(pathToFileURL(`${src}/${x}`).href);
const { HfyIndex } = await i("index.ts"), { buildPack } = await i("pack.ts");
const T = mkdtempSync(join(tmpdir(), "ask-")); let n = 0, bad = 0, all = 0;
for (const [title, files, name, truth] of CASES) {
  if (f && !title.includes(f)) continue;
  const d = join(T, `r${n}`); for (const [p, t] of Object.entries(files)) { mkdirSync(dirname(join(d, p)), { recursive: true }); writeFileSync(join(d, p), t); }
  const ix = new HfyIndex(d, join(T, `${n++}.db`)); ix.update(); const t = buildPack(ix, `what calls ${name}()?`, { save: false }).text; ix.close();
  const head = t.split("\nwords of")[0].split("\n").slice(3).join(" // "), none = /none found|no call of \S+ was found/.test(head); all++;
  const wrong = none && truth === "used"; bad += wrong; console.log(`${wrong ? "FALSE " : none ? "none  " : "weaker"} ${truth} ${title}${wrong || f ? `\n        ${head.slice(0, 330)}` : ""}`);
}
console.log(`${all} cases, ${bad} false "none found"`); rmSync(T, { recursive: true });
