// Puts turns.txt through the real path (session file, history, count) and compares with the labels. node --no-warnings count80.mjs [FOLDER of another copy]
import { readFileSync } from "node:fs";
import { join } from "node:path";
const root = process.argv[2] ?? new URL("../../../../", import.meta.url).pathname;
const { Desk } = await import(join(root, "src/adapt/collect/testkit.ts"));
const { countTurns, rateOf } = await import(join(root, "src/adapt/collect/count.ts"));
const all = readFileSync(new URL("./turns.txt", import.meta.url), "utf8").split("\n").filter((l) => /^[yn] \|/.test(l)).map((l) => l.split(" | "));
const d = new Desk();
for (const [, before, now] of all) d.session().prompt(before).answer().prompt(now); // each its own session; no second answer, so that only the first turn counts
d.ok("on", "history");
const c = countTurns(d.events());
const got = new Map(c.cases.map((x) => [`${x.before}|${x.text}`, x]));
const n = {};
const wrong = [];
for (const [l, b, t] of all) { const x = got.get(`${b}|${t}`); const k = `${l === "y" ? "correction" : "none"} -> ${x?.verdict}`; n[k] = (n[k] ?? 0) + 1; if (x === undefined || (x.verdict === "yes") !== (l === "y")) wrong.push(`  ${l} ${x?.verdict} (${x?.why}): ${t}`); }
const r = rateOf(c.turns);
const yes = all.filter((a) => a[0] === "y").length;
console.log(`${all.length} turns, ${yes} corrections by label = ${(100 * yes / all.length).toFixed(0)} per 100. The program says ${r.rate?.toFixed(0)} per 100 (${r.yes} yes, ${r.no} no, ${r.unclear} unclear; low ${r.low.toFixed(0)}, high ${r.high.toFixed(0)}).`);
console.log(n);
const clear = (n["correction -> yes"] ?? 0) + (n["correction -> no"] ?? 0) + (n["none -> yes"] ?? 0) + (n["none -> no"] ?? 0);
console.log(`Agreement where both are clear: ${((100 * ((n["correction -> yes"] ?? 0) + (n["none -> no"] ?? 0))) / clear).toFixed(0)} of 100 (${clear} turns).`);
console.log(wrong.join("\n"));
