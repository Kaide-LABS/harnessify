// Loaded into the programs of a check (NODE_OPTIONS). Node reports success for a test file that leaves by itself with results still unsent, and prints nothing about
// it. So a test process puts a mark into a folder when it starts, and renames it to "….ended" only when it ends in order: Node had nothing more to do, or ended it
// itself (--test-force-exit). A pass needs marks, and all of them ended. Every other program is left as it is.
const folder = process.env.HFY_LEFT_EARLY;
if (folder && require("node:worker_threads").isMainThread) {
  const { renameSync, writeFileSync } = require("node:fs");
  const mark = `${folder}/${process.pid}-${process.hrtime.bigint()}`;
  const quietly = (work) => {
    try {
      work();
    } catch {
      // the check has ended, or the project's own rules (--permission) keep this process from writing: then there is no mark, and so no pass
    }
  };
  const start = () => quietly(() => writeFileSync(mark, ""));
  const file = Boolean(process.env.NODE_TEST_CONTEXT); // a test file that `node --test` started
  // `node a.test.js` without --test is a test process too, known by the runner that it has loaded
  const tests = () => file || process.moduleLoadList.includes("NativeModule internal/test_runner/harness");
  if (file) {
    delete process.env.HFY_LEFT_EARLY; // what a test starts may leave as it likes
    start();
  }
  let left = false;
  let ended = false;
  process.on("exit", () => {
    ended = true;
    if (left || !tests()) return;
    if (!file) start();
    quietly(() => renameSync(mark, `${mark}.ended`));
  });
  const exit = process.exit;
  process.exit = (...code) => {
    // the line under this function's own is its caller; a function that Node calls for the file (a timer, a hook) has another one there
    const byNode = /^\s+at Test\.run \(node:internal\/test_runner\//.test((new Error().stack ?? "").split("\n")[2] ?? "");
    if (!ended && !byNode) {
      left = true;
      if (tests()) start();
    }
    return exit.call(process, ...code);
  };
  require("node:module").syncBuiltinESMExports();
}
