import { test } from "node:test";
import assert from "node:assert/strict";
import { newFailures, parseFailedTests, rerunCommand } from "./failed-tests.ts";

const TAP = `TAP version 13
# Subtest: suite A
    # Subtest: passes
    ok 1 - passes
    # Subtest: fails one
    not ok 2 - fails one
      ---
      duration_ms: 1.2
      type: 'test'
      failureType: 'testCodeFailure'
      ...
    1..2
not ok 1 - suite A
  ---
  type: 'suite'
  failureType: 'subtestsFailed'
  error: '1 subtest failed'
  ...
# Subtest: top fail
not ok 2 - top fail
  ---
  failureType: 'testCodeFailure'
  ...
ok 3 - top ok
# tests 4
# pass 2
# fail 2
`;

test("SS3: TAP output gives the failing test names, leaves out a suite that failed only through its subtests, and reads the count", () => {
  assert.deepEqual(parseFailedTests(TAP), { names: ["fails one", "top fail"], count: 2 });
});

test("SS3: spec reporter output is read too", () => {
  const spec = "✔ ok one (0.5ms)\n✖ breaks (1.2ms)\n✖ also breaks (0.1ms)\nℹ tests 3\nℹ fail 2\n\n✖ failing tests:\n\n✖ breaks (1.2ms)\n";
  assert.deepEqual(parseFailedTests(spec), { names: ["breaks", "also breaks"], count: 2 });
});

test("SS3: a file that did not load, or output with no failure lines, gives no names (cannot compare)", () => {
  assert.equal(parseFailedTests("not ok 1 - /repo/src/a.test.ts\n# fail 1\n").names, null);
  assert.equal(parseFailedTests("Error: spawn failed\n").names, null);
  assert.equal(parseFailedTests("").count, null);
});

test("names are single-line and bounded", () => {
  const long = "x".repeat(500);
  const parsed = parseFailedTests(`not ok 1 - ${long}\n  ---\n  ...\n`);
  assert.equal(parsed.names?.[0]?.length, 200);
  assert.deepEqual(parseFailedTests("not ok 1 - a\u0007b\n").names, ["a b"]);
});

test("SS2: node --test and npm test over a node --test script can be narrowed to the failed names; anything else cannot", () => {
  const direct = rerunCommand(["node", "--test", "--test-concurrency=4", "src/**/*.test.ts"], ["fails one", "a.b (c)"], null);
  assert.deepEqual(direct.argv, ["node", "--test", "--test-name-pattern=^fails one$", "--test-name-pattern=^a\\.b \\(c\\)$", "--test-concurrency=4", "src/**/*.test.ts"]);
  const npm = rerunCommand(["npm", "test"], ["x"], "node --test --test-concurrency=4 \"src/**/*.test.ts\"");
  assert.deepEqual(npm.argv, ["npm", "test", "--", "--test-name-pattern=^x$"]);
  const notNode = rerunCommand(["npm", "test"], ["x"], "jest");
  assert.equal(notNode.argv, null);
  assert.match(notNode.note ?? "", /not `node --test`/);
  assert.equal(rerunCommand(["pytest"], ["x"], null).argv, null);
  assert.equal(rerunCommand(["node", "--test"], [], null).argv, null);
  assert.equal(rerunCommand(["node", "script.js"], ["x"], null).argv, null);
});

test("SS3: only failures missing from the baseline are new", () => {
  assert.deepEqual(newFailures(["a", "b"], ["a"]), ["b"]);
  assert.deepEqual(newFailures(["a"], ["a", "b"]), []);
});
