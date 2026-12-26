// Loaded into the programs of a check (NODE_OPTIONS). Node's test runner reports success for a test file that calls process.exit(0) with tests still to come, and
// prints nothing about it. Here such a file leaves a mark in the state folder. Every other program, also one that a test starts, is left as it is.
const mark = process.env.HFY_LEFT_EARLY;
if (mark && process.env.NODE_TEST_CONTEXT) {
  delete process.env.HFY_LEFT_EARLY; // what a test starts may leave as it likes
  let done = false;
  require("node:test").after(() => { done = true; });
  const exit = process.exit;
  process.exit = (code) => {
    if (!done) require("node:fs").writeFileSync(mark, "");
    return exit.call(process, code);
  };
  require("node:module").syncBuiltinESMExports();
}
