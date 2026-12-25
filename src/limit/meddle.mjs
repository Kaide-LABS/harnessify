// Loaded before the command in tests. KILL_AT: ends the process at that step of those that change a file, as a forced kill would; with KILL_AFTER right after the
// step, not before it. AHEAD: lets so many milliseconds seem to have passed.
import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";

const now = Date.now;
Date.now = () => now() + Number(process.env.AHEAD ?? 0);

let left = Number(process.env.KILL_AT ?? 0);
let inside = false;
for (const name of ["writeFileSync", "appendFileSync", "renameSync", "rmSync", "mkdirSync", "openSync"]) {
  const real = fs[name];
  fs[name] = (...args) => {
    // Node uses some of these to carry out others: that is one step.
    if (inside || (name === "openSync" && !String(args[1]).startsWith("w"))) return real(...args);
    inside = true;
    try {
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
