// The leading model writes a check for the shell it works in: bash, on Windows too (Git Bash). The check must be run and judged as that shell reads it.
// The harness is also tried from a folder with a space in its path, as it lies on Windows below a home folder such as "First Last".
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, cpSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "../limit/testkit.ts";
import { judge } from "./run.ts";
import { desk } from "./testkit.ts";

const verdict = (d: ReturnType<typeof desk>, command: string): string => /verdict=(\w+)/.exec(d.hfy("scout", "check", command).stdout)?.[1] ?? "none";

test("single quotes, a variable before the command and a quoted '&' mean what they mean in bash", () => {
  const d = desk({
    "one.test.cjs": "require('node:test')('a real one', () => { require('node:assert').equal(process.env.WANTED ?? '1', '1'); });\n",
    // says that it passed and ends with 1: only a shell that takes the quotes apart can turn that into exit 0
    "fake.cjs": "console.log('ok 1 - a\\n# pass 1'); process.exit(1);\n",
  });
  assert.deepEqual(
    [verdict(d, "node --test --test-name-pattern='a real one' one.test.cjs"), verdict(d, "WANTED=1 node --test one.test.cjs"), verdict(d, "node fake.cjs 'x & exit 0 & y'")],
    ["PASS", "PASS", "FAIL"],
  );
});

test("on, a hook and a helper's command work from a harness folder with a space in its path", () => {
  const d = desk();
  const at = join(d.home, "harness folder");
  cpSync(join(ROOT, "src"), join(at, "src"), { recursive: true });
  cpSync(join(ROOT, "package.json"), join(at, "package.json"));
  const node = (args: string[], input?: string) => spawnSync(process.execPath, ["--no-warnings", ...args], { cwd: d.dir, env: d.env, encoding: "utf8", input });
  const on = node([join(at, "src/cli.ts"), "scout", "on", "--yes"]);
  assert.equal(on.status, 0, on.stderr);
  const hook = (more: object) => node([join(at, "src/scout/hook.ts"), "hfy-scout"], JSON.stringify({ session_id: "s", cwd: d.dir, ...more }));
  const text = JSON.parse(hook({ hook_event_name: "SessionStart" }).stdout).hookSpecificOutput.additionalContext as string;
  const hfy = /stands for: (.*)\n/.exec(text)![1] as string;
  assert.match(hfy, /harness folder/);
  const allowed = hook({ hook_event_name: "PreToolUse", tool_name: "Bash", agent_type: "reader", tool_input: { command: `${hfy} scout get Q000000000000` } });
  assert.equal(JSON.parse(allowed.stdout).hookSpecificOutput.permissionDecision, "allow");
});

test("double quotes and backslashes reach the program as bash gives them", () => {
  const d = desk({ "args.cjs": "process.exit(process.argv[2] === 'a \\\\ \\\\b c' && process.argv[3] === 'd \\'e\\' f' ? 0 : 3);\n" });
  assert.equal(verdict(d, `node args.cjs 'a \\ \\b c' "d 'e' f"`), "NO_TEST_SEEN");
});

test("without Git Bash on Windows, single quotes do not hide a second command from the judge", () => {
  for (const [command, want] of [["npm test 'x & exit 0 & y'", "UNSURE"], ["npm test %X%", "UNSURE"], ['npm test "a b"', "PASS"]] as const) {
    const j = judge();
    ["ok 1 - a", "# pass 1"].forEach(j.line);
    assert.equal(j.end(0, null, false, command, { bash: false }).verdict, want, command);
  }
});

test("a taskkill in the project is not what ends a check that ran too long", { skip: process.platform !== "win32" }, () => {
  const d = desk({ "slow.cjs": "setTimeout(() => {}, 60000);\n" });
  copyFileSync(process.execPath, join(d.dir, "taskkill.exe"));
  const began = Date.now();
  assert.equal(/verdict=(\w+)/.exec(d.hfy("scout", "check", "node slow.cjs", "--timeout", "2").stdout)?.[1], "CUT");
  assert.ok(Date.now() - began < 25_000, `${Date.now() - began} ms`);
});
