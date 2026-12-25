// Checks that figures quoted in docs/writing-limit/SPEC.md are the ones the scripts print. Plain Node, no model.
// usage: node docs/writing-limit/raw/check.mjs   (exit code 1 if a figure is missing from the spec or from the script output)
import { readFileSync } from "node:fs";
import { budgetOf, capOf, refuseLine, endLine } from "./rule.mjs";
const here = new URL("./", import.meta.url);
const read = (f) => readFileSync(new URL(f, here), "utf8");
const spec = readFileSync(new URL("../SPEC.md", here), "utf8"), calc = read("calc.txt"), odds = read("odds.txt"), u2 = read("units2.txt");
let bad = 0;
const need = (where, name, text, ...tokens) => { for (const t of tokens) if (!text.includes(t)) { bad += 1; console.log(`MISSING in ${where}: ${name}: ${t}`); } };
const both = (name, out, outName, pairs) => { for (const [inOut, inSpec] of pairs) { need(outName, name, out, inOut); need("SPEC.md", name, spec, inSpec ?? inOut); } };

both("prices", calc, "calc.txt", [["32 dollars per million", "$32 per million"], ["$0.016"], ["$0.0013"], ["$0.0026"], ["$0.0186"], ["$0.049"], ["$0.113"], ["$0.209"], ["$0.192"]]);
both("direct saving", calc, "calc.txt", [["0.47%"], ["1.10%"], ["1.57%"], ["1.76%"], ["4.11%"], ["5.88%"], ["1.13%"], ["2.63%"], ["3.75%"], ["3.52%"], ["8.22%"], ["11.75%"], ["79.4%", "79.4 percent"], ["21.3%", "21.3 percent"], ["42.6%", "42.6 and 66.7 percent"], ["33.3%", "33.3 percent"], ["t6 0.75%, t5 1.18%, pooled 0.32%", "0.75 percent on t6, 1.18 percent on t5 and 0.32 percent on mixed work"], ["1.05%", "1.05"], ["2.45%", "2.45"], ["3.50%", "3.50"], ["6.13%", "6.13"], ["8.75%", "8.75"]]);
both("plan repay", calc, "calc.txt", [["| 15% | 817 | 4,150 |", "| 15% | 817 units | 4,150 units |"], ["| 50% | 245 | 1,245 |", "| 50% | 245 units | 1,245 units |"]]);
both("break-even", calc, "calc.txt", [["36.6%", "36.6 percent"], ["44.3%", "44.3 percent"], ["saves $0.076", "$0.076"], ["saves $0.092", "$0.092"], ["loses $0.132", "$0.132"], ["loses $0.116", "$0.116"], ["net $0.034", "$0.034"], ["net $0.050", "$0.050"], ["81.2%"], ["63.3%"], ["51.9%"], ["44.0%"], ["30.1%"], ["$0.60"], ["later sessions needed to repay one send-back that removes 3,000 units: 4.9", "4.9 full reads"]]);
both("test price", calc, "calc.txt", [["| 64 | $70.40 | $105.60 | $211.20 | $35.20 | $52.80 | $105.60 |", "| Opus-class (claude-opus-5-5 or 5-6) | $70 | $106 | $211 |"], ["$26.40 / $39.60 / $79.20", "$26 to $79"], ["5% effect: 283; 10% effect: 71; 15% effect: 32", "about 32 pairs, 10 percent about 71, and 5 percent about 283"]]);
both("odds, five arms", odds, "odds.txt", [["| 30% | 6% | 50% | 7% | 12% |"], ["| 100% | 5% | 0% | 18% | 23% |"], ["| 100% | 71% | 13% | 84% | 95% |"], ["| 100% | 70% | 13% | 18% | 76% |"], ["| 100% | 99% | 74% | 69% | 100% |"], ["| 31% | 99% | 100% | 100% | 100% |"]]);
both("odds, quality and refusals", odds, "odds.txt", [["| 6 x 2 | 85% | 50% | 16% | 3% | 0% |", "truly equal passes 85 percent"], ["| 98% | 84% | 57% | 29% | 11% | 1% | 0% |", "98 percent of the time when the true rate is 10 percent, 57 percent at 20, 11 percent at 30, and 1 percent at 38"]]);
both("units", u2, "units2.txt", [["| 35 | 6 |"], ["| 25 | 6 |"], ["| 11 | 7 |"], ["| 17 | 10 |"], ["| 22 | 7 |"], ["| original | 49 | 9 |", "original 49 units"], ["| body in a string, run with eval | 70 | 1 |", "body in a string 70"], ["| if / else over five lines | 23 |", "is 23 units"], ["| one conditional expression | 14 |", "is 14"], ["| only re-wrapped | 0 | 0 |", "| Only re-wrapped | 0 | 0 |"], ["| 1 | 7 |"], ["| 6 | 22 |"], ["Pure ASCII: 16", "16 pure-ASCII files"], ["20000 of 20000", "20,000 random ASCII strings"]]);

// the budget table of section 4.2, recomputed
const n = (x) => x.toLocaleString("en-US");
for (const [e, kind] of [[100, "fix"], [299, "fix"], [600, "feature"], [1000, "feature"], [1499, "feature"], [1500, "feature"], [2000, "feature"], [3000, "feature"], [6000, "feature"], [9000, "feature"], [5000, "fix"], [12000, "new"]]) {
  const cap = capOf(e, kind), b = budgetOf(cap), l = refuseLine(b), end = endLine(cap, b);
  need("SPEC.md", "budget table", spec, `| ${n(e)} | ${kind} | ${n(cap)} | ${n(b)} | ${n(l)} | ${n(end)} | ${(b / e).toFixed(2)} | ${(l / e).toFixed(2)} |`);
}
// worked numbers used in messages and requirements
const eq = (name, got, want) => { if (got !== want) { bad += 1; console.log(`WRONG ${name}: ${got}, the spec says ${want}`); } };
eq("plan 4,000 budget", budgetOf(4000), 2000); eq("plan 4,000 refuse line", refuseLine(2000), 2600); eq("plan 4,000 end line", endLine(4000, 2000), 3900);
eq("replan 4,500 budget", budgetOf(4500), 2250); eq("replan 4,500 line", refuseLine(2250), 2925);
eq("raise to 5,000 budget", budgetOf(5000), 2500); eq("raise to 5,000 line", refuseLine(2500), 3250);
eq("default estimate 700 budget", budgetOf(700), 525);
eq("comment example", 4100 + Math.max(0, 700 - Math.round(0.15 * 4100)) + 115, 4300);
eq("largest cap whose end line is the cap, to the nearest 10", Math.round([...Array(12001).keys()].filter((c) => c >= 300 && endLine(c, budgetOf(c)) === c).pop() / 10) * 10, 3750);
const refs = []; let have = 0; for (let t = 1; t <= 60; t++) { const rate = have < 8 ? 5 : 10; if (t % rate === 0) { refs.push(t); have += 1; } }
eq("reference runs in the first 60 tasks", refs.join(","), "5,10,15,20,25,30,35,40,50,60");
console.log(bad === 0 ? "All checked figures agree." : `${bad} problem(s).`);
process.exit(bad === 0 ? 0 : 1);
