// The command with Claude Code itself, in an empty home and without a sign-in; the model is a listener on this computer that answers with prepared tool calls.
// HFY_CLAUDE names the program; without it only the last test runs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import type { ChildProcess } from "node:child_process";
import { randomUUID } from "node:crypto";
import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { delimiter, dirname, join } from "node:path";
import { ROOT, git, put, tmp } from "../limit/testkit.ts";
import { TEXT, again } from "./core.ts";
import { LEAN } from "./lean.ts";

const CLAUDE = process.env.HFY_CLAUDE ?? "";
const options = { skip: CLAUDE === "", timeout: 180_000 };
const CLI = join(ROOT, "src/job/cli.ts");
const REQUEST = "GO and make the violet teapot.";
type Block = { type: "text"; text: string } | { type: "tool_use"; name: string; input: object };
const say = (text: string): Block => ({ type: "text", text });
const use = (name: string, input: object): Block => ({ type: "tool_use", name, input });

function desk() {
  const base = tmp();
  const [dir, home, bin] = [join(base, "a project"), join(base, "my home"), join(base, "bin")];
  for (const d of [dir, home, bin]) mkdirSync(d);
  put(dir, { "a.txt": "a\n", "request.md": `${REQUEST}\n\n` });
  git(dir, "init", "-q", "-b", "main");
  git(dir, "add", "-A");
  if (CLAUDE !== "" && process.platform !== "win32") symlinkSync(CLAUDE, join(bin, "claude"));
  return { base, dir, home, bin, history: join(home, "state/hfy-job/history.jsonl") };
}
type Answer = Block[] | "break" | "refuse" | "hang";

/** Runs `args` with node, or Claude Code itself with `plain`, against the prepared answers; helpers get "ok". */
async function run(d: ReturnType<typeof desk>, answers: Answer[], args: string[], more: { plain?: string; env?: NodeJS.ProcessEnv; thinking?: boolean; during?: (p: ChildProcess, asked: readonly unknown[]) => void } = {}) {
  const asked: any[] = [];
  const server = createServer((request, reply) => {
    let body = "";
    request.on("data", (b) => (body += b));
    request.on("end", () => {
      if (!/^\/v1\/messages(\?|$)/.test(request.url ?? "")) return void reply.writeHead(404).end("{}");
      const all = JSON.parse(body);
      asked.push(all);
      const text = JSON.stringify(all.messages[0]);
      const answer = text.includes("violet teapot") ? (answers.shift() ?? [say("done")]) : [say("ok")];
      if (answer === "refuse") return void reply.writeHead(400, { "content-type": "application/json" }).end('{"type":"error","error":{"type":"invalid_request_error","message":"no"}}');
      const send = (type: string, m: object): void => void reply.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...m })}\n\n`);
      const usage = { input_tokens: 7, cache_creation_input_tokens: 200, cache_read_input_tokens: 3000, output_tokens: 50, ...(more.thinking === false ? {} : { output_tokens_details: { thinking_tokens: 20 } }) };
      reply.writeHead(200, { "content-type": "text/event-stream" });
      send("message_start", { message: { id: `msg_${randomUUID()}`, type: "message", role: "assistant", model: all.model, content: [], stop_reason: null, stop_sequence: null, usage: { ...usage, output_tokens: 1 } } });
      if (answer === "hang") return;
      if (answer === "break") return void setTimeout(() => (server.emit("broken"), reply.destroy()), 200);
      answer.forEach((b, index) => {
        send("content_block_start", { index, content_block: b.type === "text" ? { type: "text", text: "" } : { type: "tool_use", id: `toolu_${asked.length}_${index}`, name: b.name, input: {} } });
        send("content_block_delta", { index, delta: b.type === "text" ? { type: "text_delta", text: b.text } : { type: "input_json_delta", partial_json: JSON.stringify(b.input) } });
        send("content_block_stop", { index });
      });
      send("message_delta", { delta: { stop_reason: answer.some((b) => b.type === "tool_use") ? "tool_use" : "end_turn", stop_sequence: null }, usage });
      send("message_stop", {});
      reply.end();
    });
  });
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
  const keep = Object.entries(process.env).filter(([k]) => /^(pathext|systemroot|windir|comspec|temp|tmp|programfiles.*|programdata|os)$/i.test(k));
  const path = process.env.PATH ?? process.env.Path ?? "";
  const shut = "http://127.0.0.1:9";
  const env = {
    ...Object.fromEntries(keep), PATH: [d.bin, ...(CLAUDE !== "" && process.platform === "win32" ? [dirname(CLAUDE)] : []), path].join(delimiter), HOME: d.home, USERPROFILE: d.home, XDG_STATE_HOME: join(d.home, "state"),
    ANTHROPIC_API_KEY: "none", CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1", CLAUDE_CODE_MAX_RETRIES: "0", HTTPS_PROXY: shut, HTTP_PROXY: shut, NO_PROXY: "127.0.0.1", ANTHROPIC_BASE_URL: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, ...more.env,
  };
  const ran = await new Promise<{ status: number | null; stdout: string; stderr: string }>((done) => {
    const p = more.plain === undefined ? spawn(process.execPath, ["--no-warnings", CLI, ...args], { cwd: d.dir, env }) : spawn(CLAUDE, ["-p", "--output-format", "json", ...args], { cwd: d.dir, env });
    more.during?.(p, asked);
    let [stdout, stderr] = ["", ""];
    p.stdout.on("data", (b) => (stdout += b));
    p.stderr.on("data", (b) => (stderr += b));
    p.stdin.on("error", () => {});
    p.stdin.end(more.plain ?? "");
    p.on("close", (status) => done({ status, stdout, stderr }));
  });
  server.closeAllConnections();
  server.close();
  const history = existsSync(d.history) ? readFileSync(d.history, "utf8").trimEnd().split("\n").map((l) => JSON.parse(l)) : [];
  return { ...ran, asked, history };
}
const JOB = ["run", "request.md", "--", "--model", "claude-sonnet-5-6", "--effort", "low"];

test("R1 and R2: the text ends the first message, and nothing else of the request changes", options, async () => {
  const d = desk();
  const job = await run(d, [], JOB);
  const plain = await run(d, [], JOB.slice(3), { plain: REQUEST });
  assert.equal(job.status, 0, job.stderr);
  const [a, b] = [job.asked[0], plain.asked[0]];
  const last = (r: any): string => r.messages[0].content.findLast((c: any) => c.type === "text").text;
  assert.equal(last(a), `${REQUEST}\n\n${TEXT}`);
  assert.equal(last(b), REQUEST);
  assert.equal(JSON.stringify(a.system), JSON.stringify(b.system));
  assert.equal(JSON.stringify(a.tools), JSON.stringify(b.tools));
  assert.deepEqual(a.output_config, b.output_config);
  assert.match(job.stdout, /^done\nhfy-job: 50 output tokens \(thinking 20\), 200 written to the cache, 1 request, effort low\. (?:less than 0\.01|\d\.\d\d) dollars at list price\.\n$/);
});

test("R3 and R6: a helper is counted, and the history holds no request, path or name", options, async () => {
  const d = desk();
  const r = await run(d, [[use("Agent", { description: "look", prompt: "SUBTASK say ok", subagent_type: "general-purpose", run_in_background: false })], [use("Write", { file_path: join(d.dir, "teapot.txt"), content: "violet" })]], [...JOB, "--permission-mode", "acceptEdits"]);
  assert.equal(r.status, 0, r.stderr);
  const { date, project, ...h } = r.history[0];
  assert.equal(r.asked.length, 4);
  assert.deepEqual(h, { v: 1, new: true, model: "claude-sonnet-5-6", effort: "low", version: h.version, output: 200, thinking: 80, cache_write: 800, cache_read: 12000, input: 28, requests: 4, start: 3207, dollars: h.dollars, ok: true });
  assert.match(h.version, /^\d+\.\d+\.\d+$/);
  assert.ok(h.dollars > 0);
  assert.match(date, /^\d{4}-\d\d-\d\dT/);
  assert.match(project, /^[0-9a-f]{12}$/);
  assert.doesNotMatch(readFileSync(d.history, "utf8"), /teapot|violet|project\/|a project|my home|request\.md|hfy-limit-|[\\/]/);
});

test("R4: without a figure for thinking and without a session record both are not known, and the job is still in the history", options, async () => {
  const d = desk();
  const r = await run(d, [], [...JOB, "--no-session-persistence"], { thinking: false });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.history.length, 1);
  assert.deepEqual([r.history[0].requests, r.history[0].start, r.history[0].effort, r.history[0].output, r.history[0].ok], [null, null, null, 50, true]);
  // Claude Code itself may write 0 here; then there is a figure, and it is passed on as it is.
  assert.ok([null, 0].includes(r.history[0].thinking), `${r.history[0].thinking}`);
});

test("R5: an error, a cap and a connection that breaks off end with a code that is not 0, and the files stay", options, async () => {
  const written: Answer = [use("Write", { file_path: "", content: "kept" })];
  for (const [name, second, extra] of [["error", "refuse", []], ["break", "break", []], ["cap", [use("Bash", { command: "echo x", description: "x" })], ["--max-budget-usd", "0.0001"]]] as [string, Answer, string[]][]) {
    const d = desk();
    (written[0] as { input: { file_path: string } }).input.file_path = join(d.dir, "kept.txt");
    const r = await run(d, [written, second, "break", "break", "break"], [...JOB, "--permission-mode", "acceptEdits", ...extra]);
    assert.notEqual(r.status, 0, name);
    assert.equal(r.history.length, 1, name);
    assert.equal(r.history[0].ok, false, name);
    assert.match(r.stdout, /hfy-job: /, name);
    if (name !== "cap") assert.equal(readFileSync(join(d.dir, "kept.txt"), "utf8"), "kept", name);
    assert.equal(readFileSync(join(d.dir, "a.txt"), "utf8"), "a\n", name);
  }
});

test("a session that is taken up again is counted from its beginning, in every figure", options, async () => {
  const d = desk();
  const first = await run(d, [], JOB.slice(3), { plain: REQUEST });
  const r = await run(d, [], [...JOB, "--resume", JSON.parse(first.stdout).session_id]);
  assert.deepEqual([r.history[0].output, r.history[0].requests], [100, 2]);
});

test("R5: a history that can not be written does not fail the job", options, async () => {
  const d = desk();
  writeFileSync(join(d.home, "state"), "a file where the folder should be");
  const r = await run(d, [], JOB);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stderr, /the history could not be written/);
  assert.match(r.stdout, /^done\nhfy-job: 50 output/);
});

for (const signal of ["SIGTERM", "SIGHUP", "SIGINT"] as const)
  test(`${signal} to this command alone: Claude Code says what it used until then, and nothing runs on`, { ...options, skip: CLAUDE === "" || process.platform === "win32" }, async () => {
    const d = desk();
    const r = await run(d, [[use("Bash", { command: "echo $PPID > ../claude.pid", description: "x" })], "hang"], [...JOB, "--dangerously-skip-permissions"], {
      env: { IS_SANDBOX: "1" }, // else it does not run as root without asking
      during: (p, asked) => {
        const timer = setInterval(() => {
          if (asked.length < 2) return;
          clearInterval(timer);
          setTimeout(() => p.kill(signal), 500);
        }, 50);
      },
    });
    assert.equal(r.status, 1, `${signal} ${r.stderr}`);
    assert.equal(r.history.length, 1, signal);
    assert.ok(r.history[0].output >= 50 && r.history[0].ok === false, `${signal} ${JSON.stringify(r.history)}`);
    const pid = Number(readFileSync(join(d.base, "claude.pid"), "utf8"));
    assert.ok(pid > 1);
    assert.throws(() => process.kill(pid, 0), signal);
  });

test("a claude in the project is not started", async () => {
  const d = desk();
  if (process.platform === "win32") copyFileSync(join(process.env.SystemRoot ?? "C:\\Windows", "System32", "where.exe"), join(d.dir, "claude.exe"));
  else writeFileSync(join(d.dir, "claude"), "#!/bin/sh\necho taken\n", { mode: 0o755 });
  const nothing = { PATH: join(d.base, "nothing") };
  // the control: left to itself Windows does take it
  if (process.platform === "win32") assert.equal(spawnSync("claude", [], { cwd: d.dir, env: { SystemRoot: process.env.SystemRoot, ...nothing } }).error, undefined);
  const r = await run(d, [], ["run", "request.md"], { env: nothing });
  assert.match(r.stderr, /claude could not be started \(ENOENT\)/);
  assert.equal(r.status, 127);
  assert.equal(r.history[0].new, null, "without git it is not known");
});

test("a request that is no plain text starts nothing; UTF-16 and a byte order mark are understood", async () => {
  const d = desk();
  const text = async (bytes: Buffer) => {
    writeFileSync(join(d.dir, "request.md"), bytes);
    return run(d, [], ["text", "request.md"]);
  };
  const all = "-p violet \"a\" 'b' $(id) `id` %PATH%\r\n\u65e5\u672c \u05e2\u05d1";
  for (const bytes of [Buffer.from(all), Buffer.from(`\ufeff${all}`), Buffer.from(`\ufeff${all}`, "utf16le"), Buffer.from(`\ufeff${all}`, "utf16le").swap16()]) assert.equal((await text(bytes)).stdout, `${all}\n\n${TEXT}\n`);
  for (const bytes of [Buffer.from("caf\u00e9", "latin1"), Buffer.from("violet", "utf16le")]) {
    const r = await text(bytes);
    assert.equal(r.status, 2);
    assert.match(r.stderr, /not plain text/);
  }
});

test("no result, a crash and wrong command lines, with a stand-in for the program", { skip: process.platform === "win32" }, async () => {
  const d = desk();
  const fake = (text: string) => {
    rmSync(join(d.bin, "claude"), { force: true }); // it may be the link to the real one
    writeFileSync(join(d.bin, "claude"), `#!/bin/sh\ncat >/dev/null\n${text}\n`);
    chmodSync(join(d.bin, "claude"), 0o755);
  };
  fake("echo half; exit 0");
  const none = await run(d, [], ["run", "request.md"]);
  assert.equal(none.status, 1);
  assert.match(none.stdout, /^half\n\nhfy-job: output tokens: not known/);
  fake("kill -9 $$");
  const killed = await run(d, [], ["run", "request.md"]);
  assert.equal(killed.status, 1);
  assert.deepEqual(killed.history.map((h) => [h.ok, h.output, h.requests]), [[false, null, null], [false, null, null]]);
  for (const bad of [["run"], ["go", "request.md"], ["run", "request.md", "--effort"], ["run", "nothing.md"], ["run", "request.md", "--", "--output-format", "text"], ["run", "request.md", "--", "--output-format=text"]]) assert.equal((await run(d, [], bad)).status, 2, bad.join(" "));
  assert.equal((await run(d, [], ["text", "request.md"])).stdout, `${REQUEST}\n\n${TEXT}\n`);
});

test("the history: for the person only, never in the project, and a line that was cut off spoils no other; helpers of helpers' folders are counted", { skip: process.platform === "win32" }, async () => {
  const d = desk();
  const records = join(d.home, ".claude/projects/x");
  const line = (id: string): string => `${JSON.stringify({ type: "assistant", message: { id, model: "m", usage: { input_tokens: 1 } } })}\n`;
  put(records, { "s.jsonl": line("a"), "s/subagents/agent-1.jsonl": line("b"), "s/subagents/workflows/w/agent-2.jsonl": line("c") });
  const result = JSON.stringify({ type: "result", subtype: "success", is_error: false, result: "x", session_id: "s", modelUsage: {} });
  rmSync(join(d.bin, "claude"), { force: true });
  writeFileSync(join(d.bin, "claude"), `#!/bin/sh\ncat >/dev/null\necho '${result}'\n`, { mode: 0o755 });
  const r = await run(d, [], ["run", "request.md"]);
  assert.equal(r.history[0].requests, 3);
  assert.equal(statSync(d.history).mode & 0o777, 0o600);
  assert.equal(statSync(dirname(d.history)).mode & 0o777, 0o700);
  writeFileSync(d.history, '{"v":1,"da');
  await assert.rejects(run(d, [], ["run", "request.md"]), SyntaxError); // the cut line itself
  assert.equal(JSON.parse(readFileSync(d.history, "utf8").split("\n")[1] as string).requests, 3);
  await run({ ...d, history: "" }, [], ["run", "request.md"], { env: { XDG_STATE_HOME: "state" } });
  assert.ok(!existsSync(join(d.dir, "state")));
  assert.ok(existsSync(join(d.home, ".local/state/hfy-job/history.jsonl")));
});

test("jobs at the same time each add one whole line", { skip: process.platform === "win32" }, async () => {
  const d = desk();
  rmSync(join(d.bin, "claude"), { force: true });
  writeFileSync(join(d.bin, "claude"), "#!/bin/sh\ncat >/dev/null\n", { mode: 0o755 });
  await Promise.all(Array.from({ length: 6 }, () => run({ ...d, history: "" }, [], ["run", "request.md"])));
  assert.equal(readFileSync(d.history, "utf8").trimEnd().split("\n").filter((l) => JSON.parse(l).v === 1).length, 6);
});

test("a request that begins with a command of Claude Code is refused before anything starts; a path or a word in front is a request", { skip: process.platform === "win32" }, async () => {
  const d = desk();
  rmSync(join(d.bin, "claude"), { force: true });
  writeFileSync(join(d.bin, "claude"), `#!/bin/sh\ncat >/dev/null\necho x >> ../started\necho '${JSON.stringify({ type: "result", subtype: "success", is_error: false, result: "" })}'\n`, { mode: 0o755 });
  for (const text of ["/clear", "/clear\n", "\ufeff/clear now", "\n\n  /clear\r\nand more", "/fern-skill water it", "/plugin:fern x"]) {
    writeFileSync(join(d.dir, "request.md"), text);
    for (const command of ["run", "text"]) {
      const r = await run(d, [], [command, "request.md"]);
      assert.deepEqual([r.status, r.stdout, r.history.length], [2, "", 0], JSON.stringify(text));
      assert.match(r.stderr, /^hfy-job: request\.md begins with "\/[\w:-]+", which Claude Code can run as a command of its own .* Nothing was started\. Put a word in front/);
    }
  }
  assert.ok(!existsSync(join(d.base, "started")));
  for (const text of ["/etc/hosts is wrong", "/* a comment */", "Run /clear", "/ x"]) {
    writeFileSync(join(d.dir, "request.md"), text);
    assert.equal((await run(d, [], ["run", "request.md"])).status, 0, text);
  }
});
test("what is refused does run as a command in Claude Code, which calls it done well without asking the model; what is let through arrives as text", options, async () => {
  const d = desk();
  const as = async (text: string) => {
    const r = await run(d, [], [], { plain: `${text}\n\nviolet teapot` });
    return { ok: JSON.parse(r.stdout).is_error === false, sent: r.asked.length === 0 ? null : (r.asked[0] as any).messages[0].content.findLast((c: any) => c.type === "text").text };
  };
  assert.deepEqual(await as("/clear"), { ok: true, sent: null });
  for (const text of ["/etc/hosts is wrong", "/* a comment */", "Run /clear"]) assert.deepEqual(await as(text), { ok: true, sent: `${text}\n\nviolet teapot` });
});

const MODEL = ["--model", "claude-sonnet-5-6"];
test("--check and --lean: the continuation is the same conversation at medium with the same start, the tools are gone, and each request is counted once", options, async () => {
  const d = desk();
  writeFileSync(join(d.dir, "check.cjs"), `process.exit(require("fs").existsSync("teapot.txt") ? 0 : 3)`);
  const r = await run(d, [[say("done")], [use("Write", { file_path: join(d.dir, "teapot.txt"), content: "violet" })]], ["run", "request.md", "--check", "node check.cjs", "--lean", "--", ...MODEL, "--permission-mode", "acceptEdits", "--disallowedTools", "WebSearch"]);
  assert.equal(r.status, 0, r.stderr);
  assert.doesNotMatch(r.stderr, /warn|unknown|deny/i);
  assert.equal(r.asked.length, 3);
  const [first, second] = r.asked;
  assert.equal(first.output_config.effort, "low");
  assert.equal(second.output_config.effort, "medium");
  // what the cache needs: tools and instructions are the same, letter by letter
  assert.equal(JSON.stringify(second.tools), JSON.stringify(first.tools));
  assert.equal(JSON.stringify(second.system), JSON.stringify(first.system));
  assert.ok(JSON.stringify(second.messages).includes(JSON.stringify(again("node check.cjs", "exit code 3", "")).slice(1, -1)));
  assert.deepEqual([r.history[0].check, r.history[0].output, r.history[0].requests], ["passed at medium", 150, 3]);
  // one text may stand alone or in a list; the effort of each part goes with its message
  const said = (messages: any[]): object[] => messages.map((m) => ({ role: m.role, effort: m.output_config?.effort, text: typeof m.content === "string" ? [m.content] : m.content.map((c: any) => c.text) }));
  assert.deepEqual(said(second.messages).slice(0, first.messages.length), said(first.messages));
  // neither among the tools nor among the names that Claude is told it can load
  const names = [...first.tools.map((t: any) => t.name), ...JSON.stringify(first.messages).split("\\n")];
  for (const tool of [...LEAN, "WebSearch"]) assert.ok(!names.includes(tool), tool);
  for (const tool of ["ToolSearch", "WebFetch", "Bash", "Agent"]) assert.ok(names.includes(tool), tool);
});

test("--check: both parts are counted once, also when another session ran in the same folder in between", options, async () => {
  for (const other of [false, true]) {
    const d = desk();
    const file = JSON.stringify(join(d.dir, "teapot.txt"));
    // the second run of the check, after the first part, is the one that starts the other session
    writeFileSync(join(d.dir, "check.cjs"), `const fs = require("fs"); if (fs.existsSync(${file})) process.exit(0); if (${other} && fs.existsSync("../once")) { const p = require("child_process").spawnSync("claude", ["-p", "--model", "claude-sonnet-5-6"], { input: "hello", encoding: "utf8" }); fs.writeFileSync("../other", String(p.status)); } fs.writeFileSync("../once", ""); process.exit(3);`);
    const r = await run(d, [[say("done")], [use("Write", { file_path: join(d.dir, "teapot.txt"), content: "violet" })]], ["run", "request.md", "--check", "node check.cjs", "--", ...MODEL, "--permission-mode", "acceptEdits"]);
    assert.equal(r.status, 0, r.stderr);
    if (other) assert.equal(readFileSync(join(d.base, "other"), "utf8"), "0");
    assert.equal(r.asked.length, other ? 4 : 3);
    assert.deepEqual([r.history[0].output, r.history[0].cache_read, r.history[0].requests], [150, 9000, 3], `another session: ${other}`);
  }
});

// What Claude Code does here is not ours to change; if one of these fails, src/job/main.ts has to be looked at.
test("Claude Code puts its own variable for the effort before the option, and counts a cap from its start and not over the conversation", options, async () => {
  const d = desk();
  const r = await run(d, [], [...JOB, "--verbose"], { env: { CLAUDE_CODE_EFFORT_LEVEL: "high" } });
  assert.equal(r.asked[0].output_config.effort, "high");
  const first = JSON.parse((await run(d, [], MODEL, { plain: REQUEST })).stdout);
  const cap = String(first.total_cost_usd * 2.5);
  const second = JSON.parse((await run(d, [[use("Bash", { command: "echo x", description: "x" })]], [...MODEL, "--max-budget-usd", cap, "--resume", first.session_id], { plain: "more" })).stdout);
  assert.equal(second.subtype, "success");
  assert.ok(second.total_cost_usd > first.total_cost_usd * 2);
});
