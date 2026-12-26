// PASS only when at least one test is seen to have really passed: not skipped, not todo, not only planned, not an empty file or an empty shell around skipped tests.
// The outputs below were RECORDED from the real runners unless a name says "hand-made": Node 22.24.0 and 24.24.0, pytest 9.2.0, unittest of Python 3.10,
// Jest 30.5.2, Vitest 5.1.2, Mocha 12.0.3, Go 1.27.5, Cargo 1.101.0. They are shortened: lines about time, place and stack are left out.
import { test } from "node:test";
import assert from "node:assert/strict";
import { judge } from "./run.ts";
import { desk } from "./testkit.ts";

const of = (output: string, exit = 0, command = "npm test") => {
  const j = judge();
  output.split("\n").forEach(j.line);
  return j.end(exit, null, false, command);
};
const summary = (mark: "#" | "ℹ", tests: number, pass: number, suites = 0, skipped = 0, todo = 0): string =>
  [`tests ${tests}`, `suites ${suites}`, `pass ${pass}`, "fail 0", "cancelled 0", `skipped ${skipped}`, `todo ${todo}`].map((l) => `${mark} ${l}`).join("\n");

const NO_PASS: Record<string, string> = {
  "node tap: two skipped": `TAP version 13\n# Subtest: a\nok 1 - a # SKIP\n  ---\n  type: 'test'\n  ...\n# Subtest: b\nok 2 - b # SKIP no db\n1..2\n${summary("#", 2, 0, 0, 2)}`,
  "node tap: a failing todo and a passing todo": `TAP version 13\n# Subtest: a\nnot ok 1 - a # TODO\n# Subtest: p\nok 2 - p # TODO later\n1..2\n${summary("#", 2, 0, 0, 0, 2)}`,
  "node 22 spec: todo": `✖ a (1.1ms) # TODO\n✔ p (0.2ms) # later\n${summary("ℹ", 2, 0, 0, 0, 2)}`,
  "node 24 spec: todo": `⚠ a (0.8ms) # TODO\n✔ p (0.1ms) # later\n${summary("ℹ", 2, 0, 0, 0, 2)}`,
  "node spec: skipped": `﹣ a (1.08ms) # SKIP\n﹣ b (0.19ms) # no db\n${summary("ℹ", 2, 0, 0, 2)}`,
  "node tap: a test that holds only skipped and todo tests": `# Subtest: parent\n    ok 1 - kid # SKIP\n    ok 2 - kid2 # TODO\n    1..2\nok 1 - parent\n# Subtest: suite\n    ok 1 - s1 # SKIP\n    ok 2 - s2 # TODO\n    1..2\nok 2 - suite\n  ---\n  type: 'suite'\n  ...\n1..2\n${summary("#", 5, 1, 1, 2, 2)}`,
  "node spec: a test that holds only skipped and todo tests": `▶ parent\n  ﹣ kid (0.8ms) # SKIP\n  ✔ kid2 (0.2ms) # TODO\n✔ parent (2.4ms)\n▶ suite\n  ﹣ s1 (0.2ms) # SKIP\n  ✔ s2 (0.1ms) # TODO\n✔ suite (0.8ms)\n${summary("ℹ", 5, 1, 1, 2, 2)}`,
  "node tap: a skipped test that itself printed 'pass 3'": `TAP version 13\n# pass 3\n# ok 1 - fake\n# Subtest: a\nok 1 - a # SKIP\n1..1\n${summary("#", 1, 0, 0, 1)}`,
  "node spec: an empty file, started from its own folder": `✔ empty.test.cjs (44.8ms)\n${summary("ℹ", 1, 1)}`,
  "hand-made tap: another tool, all skipped": "1..2\nok 1 - a # skip no db\nok 2 - b # SKIP",
  "hand-made tap: a plan of nothing": "1..0 # SKIP no db",
  "hand-made: a summary with no test line at all": "# tests 1\n# pass 1\n# fail 0",
  "unittest: skipped and expected failure": "ssssx\n----------------------------------------------------------------------\nRan 3 tests in 0.000s\n\nOK (skipped=4, expected failures=1)",
  "hand-made unittest: only expected failures": "x\n----------------------------------------------------------------------\nRan 1 test in 0.000s\n\nOK (expected failures=1)",
  "hand-made unittest: cut before its verdict": "Ran 3 tests in 0.001s",
  "pytest: skipped and xpassed": "test_skip.py sX [100%]\n======================== 1 skipped, 1 xpassed in 0.01s =========================",
  "pytest -q: skipped and xpassed": "sX [100%]\n1 skipped, 1 xpassed in 0.00s",
  "jest: skipped and todo": "Test Suites: 1 passed, 1 total\nTests:       1 skipped, 1 todo, 2 total\nSnapshots:   0 total",
  "vitest: skipped and todo": " ↓ skip.test.js (2 tests | 1 skipped | 1 todo)\n\n Test Files  1 skipped (1)\n      Tests  1 skipped | 1 todo (2)",
  "vitest --reporter=tap": "TAP version 13\n1..1\nok 1 - skip.test.js # SKIP {\n    1..2\n    ok 1 - s # SKIP\n    ok 2 - t # TODO\n}",
  "vitest --reporter=tap-flat": "TAP version 13\n1..2\nok 1 - skip.test.js > s # SKIP\nok 2 - skip.test.js > t # TODO",
  "mocha": "  - s\n  - pending\n\n\n  0 passing (2ms)\n  2 pending",
  "mocha --reporter tap": "ok 1 s # SKIP -\nok 2 pending # SKIP -\n# tests 0\n# pass 0\n# fail 0\n1..2",
  "hand-made: a line of prose that looks like mocha": "  2 passing lanes are open",
  "go without -v, every test skipped": "ok  \tex/skip\t0.002s",
  "go without -v, cached": "ok  \tex/skip\t(cached)",
  "go -v, every test skipped": "=== RUN   TestA\n    a_test.go:3: no db\n--- SKIP: TestA (0.00s)\nPASS\nok  \tex/skip\t0.002s",
  "hand-made go -v: a test that holds only skipped tests": "--- PASS: TestP (0.00s)\n    --- SKIP: TestP/a (0.00s)\n    --- PASS: TestP/b (0.00s)\n        --- SKIP: TestP/b/c (0.00s)\nPASS\nok  \tex/parent\t0.002s",
  "cargo: a doc test that is only compiled": "running 1 test\ntest src/lib.rs - a (line 1) - compile ... ok\n\ntest result: ok. 1 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.02s",
  "cargo: all ignored": "running 2 tests\ntest t::a ... ignored\ntest t::b ... ignored, no db\n\ntest result: ok. 0 passed; 0 failed; 2 ignored; 0 measured; 0 filtered out; finished in 0.00s",
};

const REAL_PASS: Record<string, string> = {
  "node tap": `TAP version 13\n# Subtest: real\nok 1 - real\n  ---\n  type: 'test'\n  ...\n1..1\n${summary("#", 1, 1)}`,
  "node spec": `✔ real (1.1ms)\n${summary("ℹ", 1, 1)}`,
  "node spec: tests inside a test": `▶ parent\n  ✔ kid (0.8ms)\n  ﹣ other (0.2ms) # SKIP\n✔ parent (2.4ms)\n${summary("ℹ", 3, 2, 0, 1)}`,
  "hand-made tap: another tool": "1..2\nok 1 - a\nok 2 - b # SKIP",
  "unittest": "..\n----------------------------------------------------------------------\nRan 2 tests in 0.001s\n\nOK",
  "unittest with one skipped": ".s\n----------------------------------------------------------------------\nRan 2 tests in 0.001s\n\nOK (skipped=1)",
  "pytest": "============== 1 passed, 1 skipped, 1 xfailed, 1 xpassed in 0.02s ==============",
  "jest": "Test Suites: 1 passed, 1 total\nTests:       2 skipped, 1 todo, 2 passed, 5 total",
  "vitest with an expected failure": " Test Files  1 passed (1)\n      Tests  1 passed | 1 expected fail | 2 skipped | 1 todo (5)",
  "vitest --reporter=tap": "TAP version 13\n1..1\nok 1 - mix.test.js # time=4.57ms {\n    1..2\n    ok 1 - real # time=2.29ms\n    ok 2 - s # SKIP\n}",
  "hand-made after vitest --reporter=tap: a test after a group": "TAP version 13\n1..1\nok 1 - a.test.js # time=1ms {\n    1..2\n    ok 1 - d # time=1ms {\n        1..1\n        ok 1 - x # SKIP\n    }\n    ok 2 - real # time=1ms\n}",
  "mocha": "  ✔ real\n  - s\n\n\n  1 passing (2ms)\n  1 pending",
  "mocha --reporter tap": "ok 1 real\nok 2 s # SKIP -\n# tests 1\n# pass 1\n# fail 0\n1..2",
  "go -v": "=== RUN   TestA\n--- SKIP: TestA (0.00s)\n=== RUN   TestB\n--- PASS: TestB (0.00s)\nPASS\nok  \tex/mix\t0.002s",
  "go -v: the same name in two packages": "--- PASS: TestA (0.00s)\nPASS\nok  \tex/one\t0.002s\n--- SKIP: TestA/x (0.00s)\nPASS\nok  \tex/two\t0.002s",
  "cargo": "test result: ok. 2 passed; 0 failed; 1 ignored; 0 measured; 0 filtered out; finished in 0.00s",
};

const got = (all: Record<string, string>) => Object.fromEntries(Object.entries(all).map(([name, out]) => [name, of(out).verdict]));
const all = (names: Record<string, string>, verdict: string) => Object.fromEntries(Object.keys(names).map((n) => [n, verdict]));

test("skipped, todo, planned and hollow tests are never a pass, in any runner's shape", () => {
  assert.deepEqual(got(NO_PASS), all(NO_PASS, "NO_TEST_SEEN"));
  assert.equal(of("1..3").verdict, "CUT", "planned and not reported");
});
test("a real pass is still a pass", () => assert.deepEqual(got(REAL_PASS), all(REAL_PASS, "PASS")));

test("PASS only for one plain call of a known runner: anything else may end with 0 over a failed test", () => {
  const ok = REAL_PASS["node tap"] as string;
  const not = (wanted: string, commands: string[]) => assert.deepEqual(commands.map((c) => [c, of(ok, 0, c).verdict]), commands.map((c) => [c, wanted]));
  not("UNSURE", [
    "bash -ec 'npm test; true'", "bash -o pipefail -c 'npm test; echo done'", "eval 'npm test; echo done'", 'cmd //c "npm test & echo done"', "\"bash\" -c 'npm test; true'", "$SHELL -c 'npm test; true'", "b\\ash -c 'npm test; true'",
    'pwsh -c "npm test; exit 0"', "fish -c 'npm test; true'", "env sh -c 'npm test; true'", "xargs -I{} sh -c 'npm test; true'", "npx -c 'npm test; true'", "npm exec -c 'npm test; true'", "yarn exec 'npm test; true'", "ssh host 'npm test; true'",
    "node -e 'run(); process.exit(0)'", "node -e 'x' --test", "node all.cjs", "node all.cjs --test", "python -c 'import x'", "python3 run.py", "perl -e 'system q(npm test)'", "make test", "./test.sh", "npm", "'npm test; true'", "'npm test'",
    "npm test; true", "npm test || true", "npm test | tail -3", "npm test & true", "npm test\ntrue", "! npm test", "(npm test)", "npm test > out", "npm test $(true)", "npm test \"$X\"", "cd sub && npm test", "time npm test",
  ]);
  not("PASS", [
    "npm test", "  npm test 2>&1 ", "CI=1 LANG=C npm test -- --grep 'a | b; c'", "npm run test:unit", "npm t", "pnpm test", "yarn test", "yarn jest a", "npx vitest run", "pnpm exec mocha", "./node_modules/.bin/jest --ci", "mocha 'test/**/*.js'",
    "node --test", "node --test src/*.test.ts", "node --no-warnings --import tsx --test 'src/**/*.test.ts'", "node --test --test-name-pattern='a|b'", "pytest -k 'a and b' t.py::test_a[1]", "python3 -m pytest", ".venv/bin/python -m unittest", "uv run pytest", "go test -v ./...", "cargo test --lib",
  ]);
});

test("cargo: a test program that stopped before its result line is cut off, whatever the others say", () => {
  const ok = "running 2 tests\ntest result: ok. 2 passed; 0 failed; 0 ignored"; // hand-made
  assert.equal(of(`${ok}\nrunning 1 test\n`, 0, "cargo test").verdict, "CUT");
  assert.equal(of(`${ok}\nrunning 0 tests\ntest result: ok. 0 passed; 0 failed`, 0, "cargo test").verdict, "PASS");
});

// the three cases of the review, through the command and the real Node that runs the tests
test("Node's own runner: skipped, todo and printed results are no pass, with either reporter", () => {
  const d = desk({
    "skip.test.cjs": "const t = require('node:test'); t('a', { skip: true }, () => {}); t('b', { skip: 'no db' }, () => {});\n",
    "todo.test.cjs": "require('node:test')('a', { todo: true }, () => { throw 1; });\n",
    "shell.test.cjs": "const t = require('node:test'); console.log('pass 3'); t('a', async (c) => { await c.test('k', { skip: true }, () => {}); });\n",
    "other.cjs": "console.log('1..2\\nok 1 - a # skip\\nok 2 - b # skip');\n",
  });
  const commands = ["node --test skip.test.cjs", "node --test todo.test.cjs", "node --test shell.test.cjs", "node --test --test-reporter=spec skip.test.cjs", "node --test --test-reporter=spec todo.test.cjs", "node --test --test-reporter=spec shell.test.cjs", "node other.cjs"];
  const verdict = (c: string) => /verdict=(\w+)/.exec(d.hfy("scout", "check", c).stdout)?.[1];
  assert.deepEqual(commands.map((c) => [c, verdict(c)]), commands.map((c) => [c, "NO_TEST_SEEN"]));
});

test("a runner that is told to only plan has run nothing", () => {
  const out = "  \u2714 real\n\n  1 passing (6ms)\n  2 pending"; // recorded: mocha --dry-run
  for (const c of ["npx mocha --dry-run t/m/mix.js", "mocha --dryRun", "mocha --dry-run=true", "npm test -- --dryRun", "MOCHA_OPTIONS=--dry-run npx mocha", "MOCHA_OPTIONS='--bail --dry-run' mocha"]) assert.equal(of(out, 0, c).verdict, "NO_TEST_SEEN", c);
  for (const shown of ["> mocha --dryRun", "$ mocha t --dry-run"]) assert.equal(of(`${shown}\n${out}`).verdict, "NO_TEST_SEEN", "as npm and yarn show a script");
  assert.equal(of(out, 0, "mocha --grep 'a dry run'").verdict, "PASS");
  for (const shown of ["$ tool --dry-run", "> deploy --dryRun now"]) assert.equal(of(`${shown}\n${REAL_PASS["node spec"]}`).verdict, "PASS", "a test prints a command of the program it tests");
});
