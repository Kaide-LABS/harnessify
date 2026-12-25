// How large single commits and whole branches' worth of work were in this repository's own history (written mostly with agents). One commit stands for one request: a guess.
import { execFileSync } from "node:child_process"; import { measure } from "../../../../src/limit/measure.ts"; import { readChanges } from "../../../../src/limit/tree.ts";
const git = (...a) => execFileSync("git", a, { encoding: "utf8" }).trim(); const all = git("rev-list", "--no-merges", "--min-parents=1", process.argv[2] ?? "origin/feat/writing-limit-5").split("\n");
const day = new Map(); const n = []; for (const c of all) { const v = measure(readChanges(".", `${c}^`, c)).counted; n.push(v); }
const s = [...n].sort((a, b) => a - b); const share = (k) => `${n.filter((v) => v > k).length} (${((100 * n.filter((v) => v > k).length) / n.length).toFixed(0)} %)`;
console.log("commits", n.length, "without product code", n.filter((v) => v <= 0).length, "middle", s[s.length >> 1]); for (const k of [300, 683, 1000, 1500, 2000, 3000, 6000]) console.log(`above ${k}: ${share(k)}`);
