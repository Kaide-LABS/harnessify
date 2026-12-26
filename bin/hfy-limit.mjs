#!/usr/bin/env node
// The command `hfy-limit`. An old Node has to get as far as the sentence below, so nothing newer stands here: all else is loaded after the check.
var found = process.versions.node;
var version = found.split(".").map(Number);
if (version[0] < 22 || (version[0] === 22 && version[1] < 18) || (version[0] === 23 && version[1] < 5)) {
  process.stderr.write("Harnessify needs Node 22.18 or newer (not 23.0 to 23.4), and this is Node " + found + "; see https://nodejs.org.\n");
  process.exitCode = 2;
} else {
  import("./hook.mjs").then(function () {
    return import("../src/limit/cli.ts");
  });
}
