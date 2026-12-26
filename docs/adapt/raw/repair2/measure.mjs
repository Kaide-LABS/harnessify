// The figures of the second repair, through the real path (session file, history, filter, store). Nothing here is real.
// node --no-warnings docs/adapt/raw/repair2/measure.mjs [-v]     To measure older code: copy this folder into a checkout of it and run it there.
// harmless.txt was written before the filter was changed; blind.json by a helper who had not seen the filter. Nothing was changed for its secrets; one rule (a word with a digit or "_" is not a small word) was changed after seeing its harmless prompts.
import { readFileSync } from "node:fs";
import { Desk } from "../../../../src/adapt/collect/testkit.ts";

/** The stored text of each prompt; null if none of its words were kept. */
function run(prompts) {
  const d = new Desk();
  const s = d.session();
  for (const p of prompts) s.prompt(p).answer();
  d.ok("on", "history");
  const got = d.events().filter((r) => r.kind === "prompt.submitted");
  if (got.length !== prompts.length) throw new Error(`${got.length} of ${prompts.length} prompts arrived`);
  return got.map((r) => r.text);
}
const read = (name) => readFileSync(new URL(name, import.meta.url), "utf8");
const verbose = process.argv.includes("-v");

// the cases of the table in the report: [what, prompt, what must not be left]
const CASES = [
  ["e-mail with accents, one sign each", "write to zoë@example.com today".normalize("NFC"), "zo"],
  ["e-mail with accents, letter and accent", "write to josé.álvarez@example.org today".normalize("NFD"), "jos"],
  ["e-mail, accent in the domain", "mail mara@büro.example today", "mara"],
  ["a listed small word", "the password is actually Otter4463", "Otter4463"],
  ["changed to", "the password was changed to Otter4464", "Otter4464"],
  ["German", "das Passwort ist übrigens Otter4465", "Otter4465"],
  ["a word that was on no list", "the password is zorgly Otter4466", "Otter4466"],
  ["now", "the password is now Otter4467", "Otter4467"],
  ["a plain word as password", "the password is actually sunflower", "sunflower"],
  ["a long sentence before it", "the password for the staging server on the second rack is Otter4459", "Otter4459"],
];
const texts = run(CASES.map((c) => c[1]));
console.log("cases:");
CASES.forEach(([what, said, secret], i) => console.log(`  ${texts[i] !== null && texts[i].normalize("NFD").includes(secret.normalize("NFD")) ? "STAYS" : "gone "}  ${what}: ${JSON.stringify(texts[i])}`));

const blind = (() => {
  try {
    return JSON.parse(read("blind.json").replaceAll("~~", "")); // "~~" cuts the made-up keys, so that no scanner takes them for real
  } catch {
    return null;
  }
})();
if (blind !== null) {
  const out = run(blind.secrets.map(([p]) => p));
  const through = blind.secrets.filter(([, s], i) => out[i] !== null && out[i].includes(s));
  console.log(`blind set: ${through.length} of ${blind.secrets.length} secrets are in the store word for word.`);
  if (verbose) for (const [p] of through) console.log(`    THROUGH ${p}`);
}
for (const [name, list] of [["harmless.txt", read("harmless.txt").split(/\r?\n/).filter((l) => l !== "")], ...(blind === null ? [] : [["blind set", blind.harmless]])]) {
  const out = run(list);
  const hurt = list.map((t, i) => [t, out[i]]).filter(([t, o]) => o !== t);
  console.log(`${name}: ${hurt.length} of ${list.length} harmless prompts were changed, ${hurt.filter(([, o]) => o === null).length} of them lost all their words.`);
  if (verbose) for (const [t, o] of hurt) console.log(`    CHANGED ${t}  =>  ${o}`);
}
