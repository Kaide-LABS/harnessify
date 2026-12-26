// How much the filter hides of ordinary prompts, before and after the one rule. Everything is made up.
// git show e14a802:src/adapt/collect/filter.ts > /tmp/before/filter.ts      then: node --no-warnings docs/adapt/raw/join/compare.mjs /tmp/before/filter.ts [-v]
// `ordinary.txt` holds nothing to hide; `named.txt` holds the listed name "acme" once in each line, bare or glued into a word.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
const read = (name) => readFileSync(new URL(name, import.meta.url), "utf8").split(/\r?\n/).filter((l) => l !== "");
const before = (await import(pathToFileURL(resolve(process.argv[2])).href)).filter;
const after = (await import("../../../../src/adapt/collect/filter.ts")).filter;
const blind = JSON.parse(readFileSync(new URL("../repair2/blind.json", import.meta.url), "utf8").replaceAll("~~", "")).harmless;
const SETS = [["ordinary prompts, 16 languages", read("ordinary.txt"), ["acme", "Ed"]], ["harmless.txt of the second repair", read("../repair2/harmless.txt"), ["acme"]], ["harmless prompts of the blind set", blind, ["acme"]], ["prompts with a listed name", read("named.txt"), ["acme"]], ["ordinary prompts, with the first name Mark on the list", read("ordinary.txt"), ["Mark"]]];
for (const [what, prompts, names] of SETS)
  for (const [when, filter] of [["before", before], ["after ", after]]) {
    const n = { changed: 0, refused: 0, half: 0, taken: 0, left: 0 };
    const all = prompts.reduce((a, p) => a + p.normalize("NFD").length, 0);
    for (const p of prompts) {
      let f = null;
      try {
        f = filter(p, names);
      } catch {
        n.refused++;
        continue;
      }
      if (f.count > 0) n.changed++;
      if (f.taken * 2 > p.length) n.half++;
      n.taken += f.taken;
      if (/acme/i.test(f.text)) n.left++;
      if (process.argv.includes("-v") && f.count > 0) console.log(`    ${when} ${f.text}`);
    }
    console.log(`${what}: ${when} ${n.changed} of ${prompts.length} changed, ${(100 * n.taken / all).toFixed(1)}% of the letters hidden, ${n.half} lose all their words, ${n.refused} refused${/listed/.test(what) ? `, ${n.left} still show the name` : ""}`);
  }
