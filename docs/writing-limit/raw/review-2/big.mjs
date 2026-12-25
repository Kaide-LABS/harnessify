// Time and memory in a very large repository (made beforehand).  node big.mjs FOLDER
import { desk, put, code, line } from "./kit.mjs";
import { rmSync } from "node:fs";
import { join } from "node:path";
const d = desk(null, {}, process.argv[2]);
for (const c of [["start", "--task", "t", "--units", "600"], null, ["status"], ["status"], ["check"], ["close"], ["measure", "--base", "HEAD"]]) { if (!c) { for (let i = 0; i < 50; i++) put(d.dir, { [`d${i}/e0/f0.ts`]: code(10, `n${i}`) }); continue; } const r = d.run(...c); console.log(c[0], r.ms, "ms", line(r).slice(0, 110)); }
