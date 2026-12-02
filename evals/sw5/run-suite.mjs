// The test command the harness gives OSA for a fixture repository: exactly `node --test` in the current folder, run with the same Node binary.
// It drops NODE_TEST_CONTEXT, which the node:test runner sets when the harness itself runs under `node --test`: with it set, a child
// `node --test` reports to a parent that is not listening instead of printing its results and exiting with their status.

import { spawnSync } from "node:child_process";

const env = { ...process.env };
delete env.NODE_TEST_CONTEXT;
const run = spawnSync(process.execPath, ["--test"], { cwd: process.cwd(), env, stdio: "inherit" });
if (run.error !== undefined) {
  console.error(run.error.message);
  process.exit(1);
}
process.exit(run.status ?? 1);
