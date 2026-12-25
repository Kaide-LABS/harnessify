// Loaded before the command in tests. KILL_AT: ends the process at that step of those that change a file, as a forced kill would; with KILL_AFTER right after the
// step, not before it. AHEAD: lets so many milliseconds seem to have passed.
// FULL_AT: from that step on the disk is full, so that nothing can be written and only removing works.
import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";

const now = Date.now;
Date.now = () => now() + Number(process.env.AHEAD ?? 0);

let left = Number(process.env.KILL_AT ?? 0);
let full = Number(process.env.FULL_AT ?? Infinity);
let inside = false;
for (const name of ["writeFileSync", "appendFileSync", "renameSync", "rmSync", "mkdirSync", "openSync"]) {
  const real = fs[name];
  fs[name] = (...args) => {
    // Node uses some of these to carry out others: that is one step.
    if (inside || (name === "openSync" && !String(args[1]).startsWith("w"))) return real(...args);
    inside = true;
    try {
      if (--full <= 0 && name !== "rmSync" && name !== "renameSync") throw Object.assign(new Error(`ENOSPC: no space left on device, ${name}`), { code: "ENOSPC" });
      const last = --left === 0;
      if (last && process.env.KILL_AFTER === undefined) process.kill(process.pid, "SIGKILL");
      const out = real(...args);
      if (last) process.kill(process.pid, "SIGKILL");
      return out;
    } finally {
      inside = false;
    }
  };
}
syncBuiltinESMExports();
