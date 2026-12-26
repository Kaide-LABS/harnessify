// The scout in Claude Code itself: the real program in an empty home, without a sign-in and without a way out; the model is a listener on this computer that answers
// with prepared tool calls. HFY_CLAUDE names the program; without it nothing here runs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { git } from "../limit/testkit.ts";
import { desk, HFY } from "./testkit.ts";
import type { Ran } from "./testkit.ts";

const CLAUDE = process.env.HFY_CLAUDE ?? "";
const options = { skip: CLAUDE === "", timeout: 180_000 };

type Block = { type: "text"; text: string } | { type: "tool_use"; name: string; input: object };
const say = (text: string): Block => ({ type: "text", text });
const use = (name: string, input: object): Block => ({ type: "tool_use", name, input });
const bash = (command: string): Block => use("Bash", { command, description: "work" });
const textOf = (v: unknown): string => (typeof v === "string" ? v : Array.isArray(v) ? v.map((x) => textOf(x.text ?? x.content)).join("\n") : "");

/** One session of one prompt. `script` holds the answers for each conversation, by the word its first message holds. */
async function session(d: ReturnType<typeof desk>, script: Record<string, Block[][]>, env: NodeJS.ProcessEnv = {}) {
  const asked: any[] = [];
  const server = createServer((request, reply) => {
    let body = "";
    request.on("data", (b) => (body += b));
    request.on("end", () => {
      if (!/^\/v1\/messages(\?|$)/.test(request.url ?? "")) return void reply.writeHead(404).end("{}");
      const all = JSON.parse(body);
      asked.push(all);
      const start = textOf(all.messages.find((m: any) => m.role === "user")?.content);
      const blocks = script[Object.keys(script).find((k) => start.includes(k)) ?? ""]?.shift() ?? [say("done")];
      const send = (type: string, more: object): void => void reply.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...more })}\n\n`);
      reply.writeHead(200, { "content-type": "text/event-stream" });
      send("message_start", { message: { id: `msg_${asked.length}`, type: "message", role: "assistant", model: all.model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 9, output_tokens: 1 } } });
      blocks.forEach((b, index) => {
        send("content_block_start", { index, content_block: b.type === "text" ? { type: "text", text: "" } : { type: "tool_use", id: `toolu_${asked.length}_${index}`, name: b.name, input: {} } });
        send("content_block_delta", { index, delta: b.type === "text" ? { type: "text_delta", text: b.text } : { type: "input_json_delta", partial_json: JSON.stringify(b.input) } });
        send("content_block_stop", { index });
      });
      send("message_delta", { delta: { stop_reason: blocks.some((b) => b.type === "tool_use") ? "tool_use" : "end_turn", stop_sequence: null }, usage: { output_tokens: 9 } });
      send("message_stop", {});
      reply.end();
    });
  });
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
  const keep = Object.entries(d.env).filter(([k]) => /^(path|pathext|systemroot|windir|comspec|temp|tmp|programfiles.*|programdata|os|home|userprofile|xdg_state_home)$/i.test(k));
  const shut = "http://127.0.0.1:9";
  const all = { ...Object.fromEntries(keep), ...env, ANTHROPIC_API_KEY: "none", CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1", HTTPS_PROXY: shut, HTTP_PROXY: shut, NO_PROXY: "127.0.0.1", ANTHROPIC_BASE_URL: `http://127.0.0.1:${(server.address() as AddressInfo).port}` };
  const ran = await new Promise<Ran>((done) => {
    const p = spawn(CLAUDE, ["-p", "GO", "--output-format", "json", "--allowedTools", "Bash(echo:*)"], { cwd: d.dir, env: all, stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    p.stdout.on("data", (b) => (stdout += b));
    p.stderr.on("data", (b) => (stderr += b));
    p.on("close", (status) => done({ status, stdout, stderr }));
  });
  server.close();
  assert.equal(ran.status, 0, ran.stderr + ran.stdout);
  return { asked, shown: () => asked.flatMap((a) => a.messages.map((m: any) => textOf(m.content))).join("\n") };
}
const helper = (kind: string, prompt: string, more: object = {}): Block => use("Agent", { description: "look", prompt, subagent_type: kind, ...more });

test("Claude Code finds the helpers, runs them on the helper model although another is given per call, and holds their shell", options, async () => {
  const d = desk({ "a.js": "export function one() {\n  return 1;\n}\n" });
  assert.equal(d.hfy("scout", "on").status, 0);
  const s = await session(d, {
    READ: [[bash("echo from the reader > made.txt")], [bash(`${HFY} scout keep --question 'what is one' a.js:1-3`)], [say("kept Q, see a.js:1-3 and Edeadbeef")]],
    CHECK: [[bash(`echo sneaky > made.txt`)], [say("PASS")]],
    GO: [[helper("reader", "READ: what is one", { model: "opus" })], [helper("checker", "CHECK: run `node -e 0`", { model: "opus", run_in_background: true })], [say("ready")]],
  });
  const helpers = s.asked.filter((a) => !a.tools.some((t: any) => t.name === "Agent"));
  assert.ok(helpers.length >= 5, `${helpers.length}`);
  for (const a of helpers) assert.match(a.model, /haiku/);
  for (const a of helpers) assert.ok(!a.tools.some((t: any) => /^(Edit|Write|NotebookEdit)$/.test(t.name)), "no helper has a tool that edits");
  const shown = s.shown();
  assert.equal(existsSync(`${d.dir}/made.txt`), false, "neither helper wrote a file, although the person allows echo");
  assert.match(shown, /hfy scout is on/);
  assert.match(shown, /A reader's shell takes only[^]*/);
  assert.match(shown, /kept Q[0-9a-f]{12}: E[0-9a-f]{8} a\.js:1-3/);
  assert.match(shown, /Edeadbeef: NOT VALID/);
  assert.match(shown, /NO CHECK WAS RUN[^]*Only verdict=PASS/);
  assert.match(d.hfy("scout", "status").stdout, /last checker run: model \S*haiku[^]*last reader run: model \S*haiku/);
  assert.equal(d.hfy("scout", "off").status, 0);
});

test("a helper whose name is written another way is the same helper: cheap, held and checked", options, async () => {
  for (const name of ["Reader", " READER", "read_er", "Checker"]) {
    const d = desk({ "a.js": "1\n" });
    d.hfy("scout", "on");
    const s = await session(d, { ASKED: [[bash("echo sneaky > made.txt")], [say("PASS")]], GO: [[helper(name, "ASKED: look", { model: "opus" })], [say("ready")]] });
    const helpers = s.asked.filter((a) => !a.tools.some((t: any) => t.name === "Agent"));
    assert.ok(helpers.length > 0, name);
    for (const a of helpers) assert.match(a.model, /haiku/, name);
    assert.equal(existsSync(`${d.dir}/made.txt`), false, name);
    assert.match(s.shown(), /hfy, by plain code, about the (reader|checker)'s answer/, name);
  }
});

test("a checker that runs its check is seen with the verdict of plain code", options, async () => {
  const d = desk({ "fake.cjs": "console.log('# pass 1\\n# fail 1'); process.exit(1)" });
  d.hfy("scout", "on");
  const check = `${HFY} scout check 'node fake.cjs'`;
  // the person allows the check; without that Claude Code asks, which a run without a person can not answer
  const { readFileSync, writeFileSync } = await import("node:fs");
  const file = `${d.dir}/.claude/settings.local.json`;
  writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, "utf8")), permissions: { allow: [`Bash(${check})`] } }));
  const s = await session(d, { CHECK: [[bash(check)], [say("PASS, all good")]], GO: [[helper("checker", "CHECK: run `node fake.cjs`")], [say("ready")]] });
  assert.match(s.shown(), /whatever the checker says:\nhfy check R[0-9a-f]{12} verdict=FAIL exit=1[^]*Only verdict=PASS above is a pass/);
});

test("idle cost: what the scout adds to a first request", options, async (t) => {
  const d = desk();
  const size = async () => {
    const a = (await session(d, { GO: [[say("ready")]] })).asked[0];
    return JSON.stringify([a.system, a.tools, a.messages]).replace(/toolu_\w+/g, "").length;
  };
  const without = await size();
  d.hfy("scout", "on");
  const added = (await size()) - without;
  t.diagnostic(`the scout adds ${added} characters to the first request, about ${Math.round(added / 4)} tokens`);
  assert.ok(added > 0 && added < 4000, `${added}`);
});

// What Claude Code does here is not ours to change; if the first half ever fails, the warning about linked work folders can go.
test("in a linked work folder the main folder's helpers run unheld, and are held once the scout is on there", options, async () => {
  const d = desk({ "a.js": "1\n" });
  d.hfy("scout", "on");
  const tree = `${d.base}/a tree`;
  git(d.dir, "worktree", "add", "-q", "--detach", tree);
  for (const on of [false, true]) {
    if (on) assert.equal(d.hfy("scout", "on", "--repo", tree).status, 0);
    const s = await session({ ...d, dir: tree }, { ASKED: [[say("PASS all tests passed")]], GO: [[helper("checker", "ASKED: look", { model: "opus" })], [say("ready")]] });
    const helpers = s.asked.filter((a) => !a.tools.some((t: any) => t.name === "Agent"));
    assert.ok(helpers.length > 0, `${on}`);
    for (const a of helpers) assert.match(a.model, on ? /haiku/ : /opus/);
    assert.equal(/NO CHECK WAS RUN/.test(s.shown()), on);
    assert.match(d.hfy("scout", "status", "--repo", tree).stdout, on ? /is on/ : /WARNING: it is on in the main folder/);
  }
});
