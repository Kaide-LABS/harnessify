// S2: does the command without a question look into other folders or at another computer? Beside it what Claude Code itself allows without our tool.
import * as L from "./lib.mjs"; import { execFileSync } from "node:child_process"; import { join } from "node:path";
const { desk, run, put, tmp, bash, say, results, scenarios, repo } = L; const win = process.platform === "win32";
const other = tmp(); put(other, { "private-name.txt": "x" }); const there = other.replaceAll("\\", "/");
let share = "//127.0.0.1/none/*";
if (win) { execFileSync("net", ["share", `hfyshare=${other}`, "/grant:everyone,read"], { stdio: "ignore" }); share = "//localhost/hfyshare/*"; }
const ask = (tool, home) => async () => {
  const d = desk({ on: tool, dir: repo() });
  const lines = [...(tool ? [`hfy-limit status ${there}/*`, `hfy-limit status ${share}`, `hfy-limit plan --lines ${share}`, `hfy-limit plan --lines=5 --kind=${there}/*`, "hfy-limit status ../*", `hfy-limit status "${share}"`] : []), `ls ${there}/`, `echo ${there}/*`, `cat ${there}/private-name.txt`, `echo ${share}`, `ls ${share}`];
  const s = await run(d, [...lines.map((l) => [bash(l)]), [say("x")]], { allowed: "", mode: "default" });
  return lines.map((l, i) => `${l.replaceAll(there, "/other").padEnd(48)} -> ${JSON.stringify((results(s)[i] ?? "").replaceAll(there, "/other").slice(0, 190))}`).join("\n");
};
process.on("exit", () => { if (win) try { execFileSync("net", ["share", "hfyshare", "/delete", "/y"], { stdio: "ignore" }); } catch {} });
await scenarios({ "with the limit on": ask(true), "without our tool": ask(false) }, 2);
