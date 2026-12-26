// The command with Claude Code itself, in an empty home and without a sign-in; the model is a listener on this computer that answers with prepared tool calls.
// HFY_CLAUDE names the program; without it only the last test runs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { delimiter, dirname, join } from "node:path";
import { ROOT, git, put, tmp } from "../limit/testkit.ts";
import { TEXT } from "./core.ts";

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
type Answer = Block[] | "break" | "refuse";

/** Runs `args` with node, or Claude Code itself with `plain`, against the prepared answers; helpers get "ok". */
async function run(d: ReturnType<typeof desk>, answers: Answer[], args: string[], more: { plain?: string; env?: NodeJS.ProcessEnv; thinking?: boolean } = {}) {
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
  assert.match(job.stdout, /^done\nhfy-job: 50 output tokens \(thinking 20\), 200 written to the cache, 1 request, effort low\. \d\.\d\d dollars at list price\.\n$/);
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
