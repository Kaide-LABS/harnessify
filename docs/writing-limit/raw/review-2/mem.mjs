// Peak memory while a task starts in a folder whose exclude file never ends.
import { desk } from "./kit.mjs"; import { rmSync, symlinkSync, readFileSync, readdirSync } from "node:fs"; import { join } from "node:path"; import { spawn } from "node:child_process";
const d = desk(); rmSync(join(d.dir, ".git/info/exclude")); symlinkSync("/dev/zero", join(d.dir, ".git/info/exclude"));
const p = spawn(process.execPath, ["--no-warnings", join(process.env.TOOL, "src/limit/cli.ts"), "start", "--task", "t", "--repo", d.dir], { env: d.env, stdio: "ignore" }); let most = 0;
const t = setInterval(() => { try { most = Math.max(most, Number(/VmHWM:\s+(\d+)/.exec(readFileSync(`/proc/${p.pid}/status`, "utf8"))?.[1] ?? 0)); } catch {} }, 100);
p.on("close", (s, g) => { clearInterval(t); console.log(`exit ${s ?? g}, most memory ${(most / 1e6).toFixed(1)} GB`); });
