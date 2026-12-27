// `--check` and `--lean` with a stand-in for Claude Code, on every system. What the real one does with these options is in claude.test.ts.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import type { ChildProcess } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { delimiter, join } from "node:path";
import { ROOT, git, put, tmp } from "../limit/testkit.ts";
import { TAIL, found, programOf, runCheck, strange, tailOf } from "./check.ts";
import { again, forAgain, paidAgain, valueOf, withText } from "./core.ts";
import { LEAN, leanOption } from "./lean.ts";

const WINDOWS = process.platform === "win32";
const FAKE = join(ROOT, "src/job/fixtures/claude.mjs");
/** The folder with the stand-in. On Windows only a real program is started as `claude`, so a small one is made with the compiler that is a part of Windows. */
const BIN = (() => {
  const bin = tmp();
  if (!WINDOWS) {
    writeFileSync(join(bin, "claude"), `#!/bin/sh\nexec "${process.execPath}" "${FAKE}" "$@"\n`, { mode: 0o755 });
    return bin;
  }
  const quoted = (s: string): string => `@"${s}"`;
  writeFileSync(join(bin, "c.cs"), `using System; using System.Diagnostics; using System.Linq;
class C { static int Main(string[] a) {
  var s = new ProcessStartInfo(${quoted(process.execPath)}, string.Join(" ", new[] { ${quoted(FAKE)} }.Concat(a).Select(x => "\\"" + x + "\\""))) { UseShellExecute = false };
  var p = Process.Start(s); p.WaitForExit(); return p.ExitCode; } }`);
  execFileSync(join(process.env.SystemRoot ?? "C:\\Windows", "Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe"), ["/nologo", `/out:${join(bin, "claude.exe")}`, join(bin, "c.cs")], { stdio: "pipe" });
  return bin;
})();

interface Step { write?: Record<string, string>; status?: number; result?: object; usage?: object; record?: false; silent?: true; anew?: true; hang?: true }
/** The check of these tests: right once state.txt says "right"; it counts its own runs. */
const CHECK = `console.log("run"); require("fs").appendFileSync("../runs", "x"); const right = require("fs").readFileSync("state.txt", "utf8") === "right"; if (!right) { console.error("state is not right"); process.exit(3); }`;
const RIGHT = { "state.txt": "right" };

async function job(steps: Step[], args: string[], more: { env?: NodeJS.ProcessEnv; files?: Record<string, string>; during?: (p: ChildProcess, base: string) => void } = {}) {
  const base = tmp();
  const dir = join(base, "a project");
  put(dir, { "request.md": "Make it right.\n", "state.txt": "wrong", "check.js": CHECK, ...more.files });
  git(dir, "init", "-q", "-b", "main");
  writeFileSync(join(base, "plan.json"), JSON.stringify(steps));
  mkdirSync(join(base, "home"));
  const env: NodeJS.ProcessEnv = { ...process.env, PATH: [BIN, process.env.PATH].join(delimiter), HOME: join(base, "home"), USERPROFILE: join(base, "home"), XDG_STATE_HOME: join(base, "state"), CLAUDE_CONFIG_DIR: join(base, "claude"), FAKE_BASE: base, ...more.env };
  for (const k of ["NODE_TEST_CONTEXT", "CLAUDE_CODE_EFFORT_LEVEL", "NoDefaultCurrentDirectoryInExePath"]) if (more.env?.[k] === undefined) delete env[k];
  const p = spawn(process.execPath, ["--no-warnings", join(ROOT, "src/job/cli.ts"), "run", "request.md", ...args], { cwd: dir, env, stdio: ["ignore", "pipe", "pipe"] });
  more.during?.(p, base);
  let [stdout, stderr] = ["", ""];
  p.stdout.on("data", (b) => (stdout += b));
  p.stderr.on("data", (b) => (stderr += b));
  const status = await new Promise<number | null>((done) => p.on("close", done));
  const read = (name: string): any[] => (existsSync(join(base, name)) ? readFileSync(join(base, name), "utf8").trimEnd().split("\n").map((l) => JSON.parse(l)) : []);
  const runs = existsSync(join(base, "runs")) ? readFileSync(join(base, "runs"), "utf8").length : 0;
  return { status, stdout, stderr, base, dir, runs, calls: read("calls.jsonl") as { args: string[]; text: string; flag: string | null }[], history: read("state/hfy-job/history.jsonl"), last: stdout.trimEnd().split("\n").at(-1) as string };
}
const START = ["-p", "--output-format", "json"];
const WITH = ["--check", "node check.js"];

test("green after the first part: one call at low effort with the untouched request, and the check ran before and after", async () => {
  const r = await job([{ write: RIGHT }], [...WITH, "--", "--model", "m x"]);
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(r.calls.map((c) => c.args), [[...START, "--effort", "low", "--model", "m x"]]);
  assert.equal(r.calls[0]?.text, withText("Make it right."));
  assert.equal(r.runs, 2);
  assert.match(r.stderr, /the check fails already before the job \(exit code 3\)\. It is used all the same\./);
  assert.equal(r.last, "hfy-job: 100 output tokens (thinking 20), 1,000 written to the cache, 1 request, effort low. 0.10 dollars at list price. Check passed at low.");
  assert.equal(r.history[0].check, "passed at low");
});

test("red, then green: the same conversation is continued once at medium with the end of the check, and the line counts both parts once", async () => {
  const r = await job([{}, { write: RIGHT }], [...WITH, "--", "--model", "m"]);
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(r.calls.map((c) => c.args), [[...START, "--effort", "low", "--model", "m"], [...START, "--resume", "s", "--effort", "medium", "--model", "m"]]);
  assert.equal(r.calls[1]?.text, again("node check.js", "exit code 3", "run\nstate is not right"));
  assert.equal(r.runs, 3);
  assert.match(r.stderr, /continued once at medium\. Until here: 100 output tokens .* 0\.10 dollars/);
  assert.equal(r.last, "hfy-job: 200 output tokens (thinking 40), 2,000 written to the cache, 2 requests, effort mixed. 0.20 dollars at list price. Check passed at medium.");
  assert.deepEqual([r.history.length, r.history[0].check, r.history[0].output], [1, "passed at medium", 200]);
  assert.match(r.stdout, /^said 1\nsaid 2\n/);
});

test("still red: no third call, an error code, and the files stay as they are", async () => {
  const r = await job([{ write: { "made.txt": "kept" } }, {}, { write: RIGHT }], WITH);
  assert.equal(r.status, 1);
  assert.equal(r.calls.length, 2);
  assert.match(r.last, /The check still fails \(exit code 3\)\.$/);
  assert.match(r.stderr, /the end of what the check printed:\nrun\nstate is not right/);
  assert.equal(r.history[0].check, "failed");
  assert.equal(readFileSync(join(r.dir, "made.txt"), "utf8"), "kept");
});

test("without --check nothing changes: no option is added, no check runs, and the history has no new word", async () => {
  const r = await job([{}], ["--", "--model", "m"]);
  assert.equal(r.status, 0);
  assert.deepEqual(r.calls.map((c) => c.args), [[...START, "--model", "m"]]);
  assert.equal(r.runs, 0);
  assert.ok(!("check" in r.history[0]) && !/[Cc]heck/.test(r.last + r.stderr));
});

test("the person's own effort wins in both parts, as an option in either form or as Claude Code's own variable, and is the one that is named", async () => {
  for (const [options, env] of [[["--effort", "high"], {}], [["--effort=high"], { CLAUDE_CODE_EFFORT_LEVEL: "high" }], [[], { CLAUDE_CODE_EFFORT_LEVEL: "high" }]] as [string[], NodeJS.ProcessEnv][]) {
    const r = await job([{}, { write: RIGHT }], [...WITH, "--", ...options], { env });
    assert.deepEqual(r.calls.map((c) => c.args), [[...START, ...options], [...START, "--resume", "s", ...options]]);
    assert.match(r.last, /effort high\..* Check passed at high\.$/);
    assert.doesNotMatch(r.stderr, /at medium/);
  }
});

test("--lean gives the list to both parts, also without --check, and writes no file", async () => {
  const off = `--disallowedTools=${LEAN.join(",")}`;
  const r = await job([{}, { write: RIGHT }], ["--lean", ...WITH, "--", "--allowedTools", "Bash", "Edit"]);
  assert.deepEqual(r.calls.map((c) => c.args), [[...START, "--effort", "low", off, "--allowedTools", "Bash", "Edit"], [...START, "--resume", "s", "--effort", "medium", off, "--allowedTools", "Bash", "Edit"]]);
  const alone = await job([{}], ["--lean"]);
  assert.deepEqual(alone.calls.map((c) => c.args), [[...START, off]]);
  assert.ok(!existsSync(join(alone.dir, ".claude")) && !existsSync(join(alone.base, "claude/settings.json")));
  assert.deepEqual(leanOption(["--allowedTools", "Bash,NotebookEdit"]), [`--disallowedTools=${LEAN.filter((t) => t !== "NotebookEdit").join(",")}`], "a tool that the person names stays");
});

test("a check whose program is not there is refused before Claude Code is started", async () => {
  for (const check of ["hfy-no-such-program --all", "./no-such.sh", '"no such program" x']) {
    const r = await job([{}], ["--check", check]);
    assert.deepEqual([r.status, r.stdout, r.calls.length, r.history.length], [2, "", 0, 0], check);
    assert.match(r.stderr, /the program of the check was not found: .*\nClaude Code was not started\./);
  }
  assert.ok(found("node x.js") && found("cd sub && x") && found("echo a|x") && found(WINDOWS ? "%X% y" : "$X y"));
  if (!WINDOWS) assert.ok(found("CI=1 node x") && !found("CI=1 hfy-no-such-program"));
});

test("a program that only the check itself does not find is a red check and no refusal", { skip: WINDOWS }, async () => {
  const r = await job([{ write: RIGHT }], ["--check", "node check.js || hfy-no-such-program"]);
  assert.match(r.stderr, /fails already before the job \(exit code 127\)/);
  assert.equal(r.status, 0);
});

test("wrong command lines and options that do not go with a check start nothing", async () => {
  for (const [args, said] of [
    [["--check"], /^usage/], [["--check", " "], /^usage/], [["--check", "npm", "test"], /^usage/], [["--check-minutes", "5"], /^usage/], [["--effort", "low"], /^usage/],
    ...["0", "-1", "x", "2000"].map((n) => [[...WITH, "--check-minutes", n], /^usage/]),
    [[...WITH, "--", "--no-session-persistence"], /can not be continued/], [[...WITH, "--", "--worktree"], /Claude would work in another/], [[...WITH, "--", "-w", "x"], /Claude would work in another/],
  ] as [string[], RegExp][]) {
    const r = await job([{}], args);
    assert.deepEqual([r.status, r.calls.length, r.runs], [2, 0, 0], args.join(" "));
    assert.match(r.stderr, said);
  }
});

test("a check that does not end is ended with all it started, and counts as red", async () => {
  const hang = `if (require("fs").existsSync("quick")) process.exit(0); require("child_process").spawn(process.execPath, ["-e", "setTimeout(() => require('fs').writeFileSync('../alive', ''), 9000)"], { stdio: "inherit" }); setInterval(() => {}, 1000);`;
  const began = Date.now();
  const r = await job([{ write: { quick: "" } }], ["--check", "node hang.js", "--check-minutes", "0.05"], { files: { "hang.js": hang } });
  assert.match(r.stderr, /fails already before the job \(not finished after 0\.05 minutes\)/);
  assert.equal(r.status, 0);
  await new Promise((ok) => setTimeout(ok, Math.max(0, 14_000 - (Date.now() - began))));
  assert.ok(!existsSync(join(r.base, "alive")), "what the check had started runs on");
});

test("a program that the check leaves running does not hold the job", async () => {
  const leave = `require("child_process").spawn(process.execPath, ["-e", "setTimeout(() => {}, 60000)"], { stdio: "inherit", cwd: require("os").tmpdir() }).unref(); process.exit(0);`;
  const began = Date.now();
  const r = await job([{}], ["--check", "node leave.js"], { files: { "leave.js": leave } });
  assert.equal(r.status, 0, r.stderr);
  assert.ok(Date.now() - began < 40_000);
});

test("a first part that did not end well is checked and not continued, and stays an error", async () => {
  for (const [step, passed] of [[{ status: 1, result: { subtype: "error_max_budget_usd", is_error: true } }, false], [{ write: RIGHT, status: 1, result: { subtype: "error_max_turns", is_error: true } }, true]] as [Step, boolean][]) {
    const r = await job([step, { write: RIGHT }], WITH);
    assert.deepEqual([r.status, r.calls.length, r.history[0].check], [1, 1, passed ? "passed at low" : "failed"]);
    if (!passed) assert.match(r.stderr, /not continued: the job did not end well/);
  }
  const lost = await job([{ record: false }, { write: RIGHT }], WITH);
  assert.equal(lost.calls.length, 1);
  assert.match(lost.stderr, /not continued: Claude Code kept no record of it/);
});

test("the person's cap holds for both parts together", async () => {
  const cap = async (options: string[]) => job([{}, { write: RIGHT }], [...WITH, "--", ...options]);
  assert.deepEqual((await cap(["--max-budget-usd", "0.25", "--model", "m"])).calls[1]?.args, [...START, "--resume", "s", "--effort", "medium", "--max-budget-usd=0.1500", "--model", "m"]);
  const none = await cap(["--max-budget-usd=0.1"]);
  assert.equal(none.calls.length, 1);
  assert.match(none.stderr, /nothing is left of --max-budget-usd/);
});

test("the continuation takes up our conversation and no other that the options name", () => {
  assert.deepEqual(forAgain(["-c", "--continue", "--resume", "old", "--resume=old", "-r", "--model", "m", "-rold", "--fork-session", "--session-id", "x", "--session-id=x", "--from-pr", "3", "--max-budget-usd", "1", "--verbose"]), ["--model", "m", "--verbose"]);
  assert.equal(valueOf(["--max-budget-usd", "1", "--max-budget-usd=2"], "--max-budget-usd"), "2");
  assert.equal(valueOf(["--model", "m"], "--max-budget-usd"), null);
});

test("a second part that breaks off is an error although the check may pass, and its figures are not known", async () => {
  const r = await job([{}, { silent: true, status: 1, write: RIGHT }], WITH);
  assert.equal(r.status, 1);
  assert.match(r.last, /output tokens: not known.* Check passed at an effort that is not known\.$/);
  assert.equal(r.history[0].output, null);
});

test("a conversation that was paid again is named with its size, and one that was read from the cache is not", async () => {
  const r = await job([{}, { write: RIGHT, usage: { cache_read_input_tokens: 0, cache_creation_input_tokens: 7000 } }], WITH);
  assert.match(r.last, / The conversation was paid again when it was continued: 7,000 tokens written to the cache anew \(the check took less than a minute\)\. Check passed at medium\.$/);
  const answer = (id: string, read: number, written: number): string => `${JSON.stringify({ type: "assistant", message: { id, model: "m", usage: { input_tokens: 0, cache_creation_input_tokens: written, cache_read_input_tokens: read } } })}\n`;
  const old = answer("a", 0, 100) + answer("b", 100, 900);
  assert.equal(paidAgain(old, old + answer("c", 1000, 50) + answer("d", 0, 5)), null);
  assert.equal(paidAgain(old, old + answer("c", 100, 950)), 950);
  assert.equal(paidAgain(old, old), null);
  assert.equal(paidAgain(null, null), null);
});

test("the last 4,000 bytes of an output: whole letters, no colours, the end and not the beginning", () => {
  const cut = tailOf(Buffer.from(`first${"é".repeat(3000)}x\x1b[31mred\x1b[0m\r\nlast\r\n`));
  assert.ok(Buffer.byteLength(cut) <= TAIL && Buffer.byteLength(cut) > TAIL - 4);
  assert.match(cut, /^é+xred\nlast$/);
  assert.equal(tailOf(Buffer.from("short\n")), "short");
});

test("the check finds programs as before after Claude Code was started; Claude Code does not see our switch either", async () => {
  const show = `require("fs").appendFileSync("../seen", String(process.env.NoDefaultCurrentDirectoryInExePath) + "\\n"); process.exit(1);`;
  const r = await job([{}, {}], ["--check", "node show.js"], { files: { "show.js": show } });
  assert.equal(readFileSync(join(r.base, "seen"), "utf8"), "undefined\n".repeat(3));
  assert.deepEqual(r.calls.map((c) => c.flag), [null, null]);
});

const until = (file: string, then: () => void): void => {
  const timer = setInterval(() => existsSync(file) && (clearInterval(timer), setTimeout(then, 300)), 50);
};
test("a job that is stopped starts nothing more: neither the check nor the second part", { skip: WINDOWS }, async () => {
  const inClaude = await job([{ hang: true }, {}], WITH, { during: (p, base) => until(join(base, "hangs"), () => p.kill("SIGTERM")) });
  assert.deepEqual([inClaude.status, inClaude.calls.length, inClaude.runs, inClaude.history[0].check], [1, 1, 1, "not run"]);
  assert.match(inClaude.last, /Check not run\.$/);
  // in the check: first the one before the job, then the one after it
  const slow = `const fs = require("fs"); if (fs.existsSync("go")) { fs.writeFileSync("../slow", ""); setTimeout(() => fs.writeFileSync("../alive", ""), 4000); } else process.exit(1);`;
  for (const early of [true, false]) {
    const r = await job([{ write: { go: "" } }, {}], ["--check", "node slow.js"], { files: { "slow.js": slow, ...(early ? { go: "" } : {}) }, during: (p, base) => until(join(base, "slow"), () => p.kill("SIGINT")) });
    assert.deepEqual([r.status, r.calls.length, r.history.length], early ? [1, 0, 0] : [1, 1, 1]);
    if (!early) assert.equal(r.history[0].check, "not run");
    await new Promise((ok) => setTimeout(ok, 4500));
    assert.ok(!existsSync(join(r.base, "alive")), "the check runs on");
  }
});

// From the review of this change.
test("a second part that Claude Code counts from its own start is added to the first, and one that it could not take up does not hide the first", async () => {
  const r = await job([{}, { write: RIGHT, anew: true }], WITH);
  assert.match(r.last, /^hfy-job: 200 output tokens \(thinking 40\), 2,000 written to the cache, 2 requests, effort mixed\. 0\.20 dollars/);
  assert.deepEqual([r.history[0].output, r.history[0].thinking, r.history[0].cache_write, r.history[0].cache_read, r.history[0].input, r.history[0].dollars], [200, 40, 2000, 10000, 20, 0.2]);
  const lost = await job([{}, { record: false, status: 1, result: { subtype: "error_during_execution", is_error: true, total_cost_usd: 0, modelUsage: {} } }], WITH);
  assert.deepEqual([lost.status, lost.calls.length, lost.history[0].dollars, lost.history[0].output], [1, 2, 0.1, null]);
});

test("a check that passed before the job already is not sold as proof that the job was done", async () => {
  const r = await job([{}], WITH, { files: RIGHT });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.last, / Check passed at low, but it passed before the job too: it does not show that the job was done\.$/);
  assert.deepEqual([r.history[0].check, r.history[0].check_before], ["passed at low", "passed"]);
  assert.equal((await job([{ write: RIGHT }], WITH)).history[0].check_before, "failed");
});

test("a check that has ended in time is not late because of a program that it leaves running", async () => {
  const leave = `require("child_process").spawn(process.execPath, ["-e", "setTimeout(() => {}, 60000)"], { stdio: "inherit", cwd: require("os").tmpdir() }).unref(); setTimeout(() => process.exit(0), 1500);`;
  const checked = await runCheck(`node -e "${leave.replaceAll('"', WINDOWS ? '\\"' : "'").replaceAll("\n", "")}"`, 3 / 60);
  assert.deepEqual([checked.passed, checked.why], [true, "exit code 0"]);
});

test("--worktree in its short form with the name behind it is refused too", async () => {
  const r = await job([{}], [...WITH, "--", "-wside"]);
  assert.deepEqual([r.status, r.calls.length, r.runs], [2, 0, 0]);
});

test("habits of other shells that cmd.exe does not know: such a check is refused and does not pass for the wrong reason", async () => {
  for (const c of ["npm run build; npm test", "$env:CI=1; npm test"]) assert.ok(strange(c, true) !== null, c);
  for (const c of ["npm run build && npm test", 'node -e "a(); b()"', "for %x in (a; b) do echo %x", "npm test;", "set PATH=a;b&& x"]) assert.equal(strange(c, true), null, c);
  assert.equal(strange("npm run build; npm test", false), null);
  assert.deepEqual(["./x.cmd a", "node_modules/.bin/jest", "dir/b", "C:/a/b.exe x", ".\\x.cmd", '"./x y.cmd"'].map((c) => programOf(c, true)), [".", "node_modules", "dir", "C:/a/b.exe", ".\\x.cmd", "./x y.cmd"]);
  assert.equal(programOf("./x a", false), "./x");
});

const files = { "ok.cmd": "@exit /b 0\r\n", "ok.js": "", "bad.js": "process.exit(1)" };
test("cmd.exe itself: with \";\" the second command is never run, and such a check is refused", { skip: !WINDOWS }, async () => {
  const semi = await job([{}], ["--check", "node ok.js ; node bad.js"], { files });
  assert.equal(spawnSync("node ok.js ; node bad.js", { shell: true, cwd: semi.dir }).status, 0, "it passes without the second");
  assert.equal(spawnSync("node ok.js; node ok.js", { shell: true, cwd: semi.dir }).status, 1, "it can never pass");
  assert.deepEqual([semi.status, semi.calls.length], [2, 0]);
  assert.match(semi.stderr, /&&/);
});

test("cmd.exe itself: ./x is not found and refused, .\\x runs", { skip: !WINDOWS }, async () => {
  const slash = await job([{}], ["--check", "./ok.cmd"], { files });
  assert.deepEqual([slash.status, slash.calls.length], [2, 0], slash.stderr);
  const back = await job([{}], ["--check", ".\\ok.cmd"], { files });
  assert.deepEqual([back.status, back.calls.length], [0, 1], back.stderr);
});

test("a network folder is refused on Windows: cmd.exe would run the check in the Windows folder", { skip: !WINDOWS }, async () => {
  const back = await job([{}], ["--check", "node ok.js"], { files });
  const far = back.dir.replace(/^([A-Za-z]):/, "\\\\localhost\\$1$$");
  assert.ok(existsSync(far), far);
  const p = spawnSync(process.execPath, ["--no-warnings", join(ROOT, "src/job/cli.ts"), "run", "request.md", "--check", "node ok.js"], { cwd: far, encoding: "utf8", env: { ...process.env, PATH: [BIN, process.env.PATH].join(delimiter), FAKE_BASE: back.base } });
  assert.equal(p.status, 2, p.stderr);
  assert.match(p.stderr, /network/);
});

test("100 MB of coloured output, quotes, pipes and && do no harm, and only the end is kept", async () => {
  const loud = `const b = "\\x1b[32m" + "x".repeat(1 << 20) + "\\x1b[0m\\n"; let n = 0; const go = () => (n++ < 100 ? process.stdout.write(b, go) : process.stdout.write("\\x1b]8;;http://a\\x07link\\x1b]8;;\\x07 the end", () => process.exit(4))); go();`;
  const r = await job([{}, {}], ["--check", `node -e "process.exit(0)" && node "loud one.js" 2>&1`], { files: { "loud one.js": loud } });
  assert.equal(r.status, 1);
  assert.equal(r.calls.length, 2);
  assert.match(r.calls[1]?.text ?? "", /Result: exit code 4\n[^]*x\nlink the end\n-{10}/);
  assert.doesNotMatch(r.calls[1]?.text ?? "", /\x1b/);
  assert.doesNotMatch(JSON.stringify(r.history), /loud|xxx|the end/);
});
