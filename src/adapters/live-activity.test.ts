import { test } from "node:test";
import assert from "node:assert/strict";
import { LineSplitter, MAX_LIVE_LINE_CHARS, applyLiveEvent, liveParserFor, newCounters, shortPath, summarizeCommand } from "./live-activity.ts";
import type { LiveCounters } from "./live-activity.ts";
import type { ProviderId } from "../domain/run.ts";

const J = (e: object): string => JSON.stringify(e);

/** Feeds whole lines through a provider parser and returns the counters. */
function run(provider: ProviderId, lines: readonly string[], repoDir?: string): LiveCounters {
  const parser = liveParserFor(provider, repoDir);
  const c = newCounters();
  for (const l of lines) {
    const ev = parser.parse(l);
    if (ev !== null) applyLiveEvent(c, ev);
  }
  return c;
}

test("codex: commands, file changes and replies are reduced to a short action, files and a tool-call count", () => {
  const c = run(
    "codex-cli",
    [
      J({ type: "thread.started" }),
      J({ type: "turn.started" }),
      J({ type: "item.started", item: { type: "command_execution", command: "npm test --foo=1" } }),
      J({ type: "item.completed", item: { type: "command_execution", command: "npm test --foo=1", aggregated_output: "SECRET OUTPUT" } }),
      J({ type: "item.completed", item: { type: "file_change", changes: [{ path: "C:\\repo\\src\\lru.js" }] } }),
    ],
    "C:\\repo",
  );
  assert.equal(c.toolCalls, 2);
  assert.equal(c.lastAction, "editing src/lru.js");
  assert.deepEqual(c.files, ["src/lru.js"]);
  const reply = run("codex-cli", [J({ type: "item.completed", item: { type: "agent_message", text: "PRIVATE ANSWER" } })]);
  assert.equal(reply.lastAction, "writing reply");
  assert.equal(JSON.stringify(reply).includes("PRIVATE"), false);
});

test("opencode: step_start, tool_use and text are understood; the tool's own fields are not read", () => {
  const c = run("opencode-cli", [J({ type: "step_start" }), J({ type: "tool_use", part: { tool: "bash", state: { input: { command: "rm -rf /" } } } }), J({ type: "step_finish", part: { reason: "tool-calls" } })]);
  assert.equal(c.toolCalls, 1);
  assert.equal(c.lastAction, "working");
  assert.equal(JSON.stringify(c).includes("rm -rf"), false);
  assert.equal(run("opencode-cli", [J({ type: "text", part: { text: "hello" } })]).lastAction, "writing reply");
});

test("antigravity: the 1.3.3 stream counts each tool step once and shows replies", () => {
  const lines = [
    J({ event: "init", conversation_id: "a", init: { cwd: "C:\\repo", tools: ["run_command"] } }),
    J({ event: "step_update", step_update: { step_index: 0, state: "DONE", step_type: "user_input" } }),
    J({ event: "step_update", step_update: { step_index: 1, state: "ACTIVE", step_type: "run_command" } }),
    J({ event: "step_update", step_update: { step_index: 1, state: "DONE", step_type: "run_command" } }),
    J({ event: "step_update", step_update: { step_index: 2, state: "ACTIVE", step_type: "agent_response", text_delta: "OK" } }),
  ];
  const c = run("antigravity-cli", lines);
  assert.equal(c.toolCalls, 1);
  assert.equal(c.lastAction, "writing reply");
});

test("kiro: only the event type is known, so the record says 'activity seen' and no action is guessed", () => {
  const c = run("kiro-cli", [J({ type: "runStarted", data: { engine: "v2" } }), J({ type: "metadata", data: { sessionId: "s", contextUsagePercentage: 3 } })]);
  assert.equal(c.lastAction, null);
  assert.equal(c.toolCalls, 0);
  assert.equal(c.lastEvent, "metadata");
});

test("claude-code prints one object at the end, so no line is understood", () => {
  assert.equal(run("claude-code", [J({ result: "ok", session_id: "s1" })]).lastEvent, null);
});

test("junk lines, arrays and half lines are ignored without throwing", () => {
  const c = run("codex-cli", ["not json", "[1,2]", "{", "", "5"]);
  assert.deepEqual(c, newCounters());
});

test("summarizeCommand keeps the program and one plain sub-command, never arguments or secrets", () => {
  assert.equal(summarizeCommand("npm test --foo=1"), "npm test");
  assert.equal(summarizeCommand('"C:\\Program Files\\Git\\bin\\git.exe" push origin main'), "git.exe push");
  assert.equal(summarizeCommand("curl -H 'Authorization: Bearer abc' https://x"), "curl");
  assert.equal(summarizeCommand("API_TOKEN=abcdefghijklmnop node x.js"), "a command");
  assert.equal(summarizeCommand(""), "a command");
});

test("shortPath trims the repo folder, uses forward slashes and caps the length", () => {
  assert.equal(shortPath("C:\\repo\\src\\a.js", "C:\\repo"), "src/a.js");
  assert.equal(shortPath("/work/repo/src/a.js", "/work/repo"), "src/a.js");
  assert.ok(shortPath("a/".repeat(200)).length <= 80);
});

test("LineSplitter handles \\r\\n, split chunks and split multi-byte characters", () => {
  const s = new LineSplitter();
  const got: string[] = [];
  const bytes = Buffer.from('{"a":"é"}\r\n{"b":2}\n{"c"', "utf8");
  for (let i = 0; i < bytes.length; i += 3) s.push(bytes.subarray(i, i + 3), (l) => got.push(l));
  assert.deepEqual(got, ['{"a":"é"}', '{"b":2}']);
});

test("a very large stream keeps memory bounded: a 40 MB line is cut at the cap and 200 MB of small lines are never held", () => {
  const s = new LineSplitter();
  const lines: string[] = [];
  const before = process.memoryUsage().heapUsed;
  const big = Buffer.alloc(1024 * 1024, "x");
  for (let i = 0; i < 40; i++) s.push(big, (l) => lines.push(l));
  s.push(Buffer.from("\n"), (l) => lines.push(l));
  assert.equal(lines.length, 1);
  assert.ok((lines[0] ?? "").length <= MAX_LIVE_LINE_CHARS);
  const small = Buffer.from(`${J({ type: "item.completed", item: { type: "command_execution", command: "npm test" } })}\n`.repeat(10_000));
  const parser = liveParserFor("codex-cli");
  const counters = newCounters();
  let seen = 0;
  for (let i = 0; i < 100; i++) {
    s.push(small, (l) => {
      seen += 1;
      const ev = parser.parse(l);
      if (ev !== null) applyLiveEvent(counters, ev);
    });
  }
  assert.equal(seen, 1_000_000);
  assert.equal(counters.toolCalls, 1_000_000);
  assert.equal(s.bytes > 100 * 1024 * 1024, true);
  global.gc?.();
  assert.ok(process.memoryUsage().heapUsed - before < 80 * 1024 * 1024, "heap grew by more than 80 MB");
});
