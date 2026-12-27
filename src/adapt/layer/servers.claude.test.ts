// R41 in Claude Code ITSELF: a server that `adapt servers` took away is not started at the next start, and is started again after `adapt undo`. In an empty home, without a sign-in,
// with a listener on this computer that plays the model. ADAPT_CLAUDE names the program; without it nothing here runs. No claude.ai connector: that needs an account.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, readFileSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { git, put } from "../collect/testkit.ts";
import { run } from "./servers.ts";
import { Home } from "./testkit.ts";

const CLAUDE = process.env.ADAPT_CLAUDE ?? "";

/** A made-up server over standard input: it notes that it was started. */
const SERVER = `const { appendFileSync } = require("node:fs"); appendFileSync(process.argv[2], process.argv[3] + "\\n");
require("node:readline").createInterface({ input: process.stdin }).on("line", (l) => { const m = JSON.parse(l); if (m.id === undefined) return;
  const result = m.method === "initialize" ? { protocolVersion: m.params.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: "made-up", version: "1" }, instructions: "Invented." } : m.method === "tools/list" ? { tools: [] } : {};
  process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id: m.id, result }) + "\\n"); });`;

async function model(): Promise<{ port: number; close(): void }> {
  const server = createServer((q, a) => {
    q.resume().on("end", () => {
      if (!/^\/v1\/messages(\?|$)/.test(q.url ?? "")) return void a.writeHead(404).end("{}");
      const send = (type: string, more: object): void => void a.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...more })}\n\n`);
      a.writeHead(200, { "content-type": "text/event-stream" });
      send("message_start", { message: { id: `msg_${Math.random().toString(36).slice(2)}`, type: "message", role: "assistant", model: "claude-x", content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 9, output_tokens: 1 } } });
      send("content_block_start", { index: 0, content_block: { type: "text", text: "" } });
      send("content_block_delta", { index: 0, delta: { type: "text_delta", text: "done" } });
      send("content_block_stop", { index: 0 });
      send("message_delta", { delta: { stop_reason: "end_turn", stop_sequence: null }, usage: { output_tokens: 9 } });
      send("message_stop", {});
      a.end();
    });
  });
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
  return { port: (server.address() as AddressInfo).port, close: () => (server.closeAllConnections(), server.close()) };
}

test("R41 in Claude Code: a server of .mcp.json, of this project and of the person is not started after it was taken away, and is again after undo", { skip: CLAUDE === "" ? "needs ADAPT_CLAUDE" : false, timeout: 150_000 }, async () => {
  const h = new Home();
  const starts = join(h.root, "starts.txt");
  const script = join(h.root, "made up.js");
  put(h.root, { "made up.js": SERVER });
  const made = (name: string) => ({ command: process.execPath, args: [script, starts, name] });
  put(h.project, { ".mcp.json": JSON.stringify({ mcpServers: { "shared-one": made("shared-one"), "twin-one": made("twin of the project") } }) });
  const key = "sk-ant-none-0000000000";
  put(h.claude, { ".claude.json": JSON.stringify({ hasCompletedOnboarding: true, customApiKeyResponses: { approved: [key.slice(-20)], rejected: [] }, projects: { [h.project.replaceAll("\\", "/")]: { hasTrustDialogAccepted: true, mcpServers: { "local-one": made("local-one") } } }, mcpServers: { "user-one": made("user-one"), "stays-one": made("stays-one"), "twin-one": made("twin of the person") } }) });
  h.write(JSON.stringify({ enableAllProjectMcpServers: true }));
  const m = await model();
  const keep = Object.entries(process.env).filter(([k]) => /^(path|pathext|systemroot|windir|comspec|temp|tmp|programfiles.*|programdata|os|number_of_processors)$/i.test(k));
  const shut = "http://127.0.0.1:9";
  const env = { ...Object.fromEntries(keep), HOME: h.root, USERPROFILE: h.root, APPDATA: join(h.root, "roaming"), LOCALAPPDATA: join(h.root, "local"), CLAUDE_CONFIG_DIR: h.claude, ANTHROPIC_API_KEY: key, ANTHROPIC_BASE_URL: `http://127.0.0.1:${m.port}`, HTTPS_PROXY: shut, HTTP_PROXY: shut, NO_PROXY: "127.0.0.1", DISABLE_AUTOUPDATER: "1", CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1" };
  const session = async (): Promise<string[]> => {
    rmSync(starts, { force: true });
    const code = await new Promise((ok) => spawn(CLAUDE, ["-p", "hello"], { cwd: h.project, env, stdio: "ignore" }).on("close", ok));
    assert.equal(code, 0);
    return existsSync(starts) ? [...new Set(readFileSync(starts, "utf8").trim().split("\n"))].sort() : [];
  };
  const adapt = async (answers: string[]): Promise<string> => {
    let out = "";
    await run(["servers", "--project", h.project], { env: h.env, keyboard: true, say: (t = "") => void (out += `${t}\n`), ask: async () => answers.shift() ?? null }, { home: h.root, managed: join(h.root, "managed") });
    return out;
  };
  try {
    const all = ["local-one", "shared-one", "stays-one", "twin of the project", "user-one"];
    assert.deepEqual(await session(), all);
    const list = await adapt([""]);
    const picks = ["local-one", "shared-one", "user-one", "twin-one"].map((n) => new RegExp(`^ +(\\d+)  ${n}   \\[`, "m").exec(list)![1]).join(" ");
    const taken = await adapt([picks, "yes"]);
    assert.match(taken, /chg_0004/, taken);
    // the person's own twin-one must not start in the place of the project's
    assert.deepEqual(await session(), ["stays-one"]);
    assert.doesNotMatch(await adapt([""]), /still had it/);
    for (const id of ["chg_0004", "chg_0003", "chg_0002", "chg_0001"]) await h.adapt(["undo", id], ["yes"]);
    assert.equal(h.read(), JSON.stringify({ enableAllProjectMcpServers: true }));
    assert.deepEqual(await session(), all);
  } finally {
    m.close();
  }
});

test("which servers `adapt servers` calls connected are those that `claude mcp list` connects to, with approvals and lists of allowed servers", { skip: CLAUDE === "" ? "needs ADAPT_CLAUDE" : false, timeout: 150_000 }, async (t) => {
  const keep = Object.entries(process.env).filter(([k]) => /^(path|pathext|systemroot|windir|comspec|temp|tmp|programfiles.*|programdata|os|number_of_processors)$/i.test(k));
  const shut = "http://127.0.0.1:9";
  const compare = async (own: object, local: object, where: "top" | "sub" | "tree" = "top"): Promise<string[]> => {
    const h = new Home();
    put(h.root, { "made up.js": SERVER });
    const made = (name: string) => ({ command: process.execPath, args: [join(h.root, "made up.js"), join(h.root, "starts.txt"), name] });
    const filled = JSON.parse(JSON.stringify(own).replace('"COMMAND"', () => JSON.stringify([made("mine").command, ...made("mine").args])));
    put(h.project, { ".mcp.json": JSON.stringify({ mcpServers: { one: made("one"), two: made("two") } }) });
    put(h.claude, { "settings.json": JSON.stringify(filled), ".claude.json": JSON.stringify({ hasCompletedOnboarding: true, projects: { [h.project.replaceAll("\\", "/")]: { hasTrustDialogAccepted: true } }, mcpServers: { mine: made("mine"), "mine.too": made("mine.too") } }) });
    h.write(JSON.stringify(local));
    const cwd = where === "top" ? h.project : join(where === "sub" ? h.project : h.root, where);
    if (where === "sub") put(cwd, { ".claude/settings.local.json": JSON.stringify({ enabledMcpjsonServers: ["two", "below"] }), ".mcp.json": JSON.stringify({ mcpServers: { below: made("below") } }) });
    if (where === "tree") for (const args of [["add", ".mcp.json"], ["-c", "user.name=a", "-c", "user.email=a@example.invalid", "commit", "-qm", "a"], ["worktree", "add", "-q", cwd]]) git(h.project, ...args);
    const env = { ...Object.fromEntries(keep), HOME: h.root, USERPROFILE: h.root, APPDATA: join(h.root, "roaming"), LOCALAPPDATA: join(h.root, "local"), CLAUDE_CONFIG_DIR: h.claude, ANTHROPIC_API_KEY: "none", ANTHROPIC_BASE_URL: shut, HTTPS_PROXY: shut, HTTP_PROXY: shut, DISABLE_AUTOUPDATER: "1", CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1" };
    let list = "";
    await new Promise((ok) => spawn(CLAUDE, ["mcp", "list"], { cwd, env, stdio: ["ignore", "pipe", "ignore"] }).on("close", ok).stdout!.on("data", (b) => (list += b)));
    const theirs = list.split("\n").filter((l) => /Connected/.test(l)).map((l) => l.split(": ")[0]!).sort();
    let out = "";
    await run(["servers", "--project", cwd], { env: h.env, keyboard: false, say: (t = "") => void (out += `${t}\n`), ask: async () => null }, { home: h.root, managed: join(h.root, "managed") });
    const ours = [...(/CONNECTED HERE[^]*?(?=\n(?:NOT KNOWN|OFF HERE|claude\.ai connectors))/.exec(out)?.[0] ?? "").matchAll(/^ +\d+  (.+?)   \[/gm)].map((m) => m[1]!).sort();
    const open = [...(/NOT KNOWN[^]*?(?=\n(?:OFF HERE|claude\.ai connectors))/.exec(out)?.[0] ?? "").matchAll(/^ +\d+  (.+?)   \[/gm)].map((m) => m[1]!);
    const note = `${where} ${JSON.stringify([own, local])}\n${list}\n${out}`;
    if (where === "top") assert.deepEqual([ours, open], [theirs, []], note);
    // elsewhere it can be open which it is, and on Windows more of it; but nothing is said that is not so
    const all = [...ours, ...open];
    assert.deepEqual([theirs.filter((n) => !all.includes(n)), ours.filter((n) => !theirs.includes(n))], [[], []], note);
    if (where !== "top") t.diagnostic(`${where}: Claude Code connects to ${theirs.join(", ")}; not known: ${open.join(", ")}`);
    return theirs;
  };
  const all = await Promise.all([
    compare({}, {}),
    compare({}, { enabledMcpjsonServers: ["one"] }),
    compare({ enableAllProjectMcpServers: true }, { disabledMcpjsonServers: ["two"] }),
    compare({ allowedMcpServers: [{ serverName: "mine" }, { serverName: "mine.too" }] }, { allowedMcpServers: [{ serverName: "one" }], enableAllProjectMcpServers: true }),
    compare({ allowedMcpServers: [{ serverCommand: "COMMAND" }, { serverName: "one" }] }, { enableAllProjectMcpServers: true }),
    compare({ allowedMcpServers: [] }, { enableAllProjectMcpServers: true }),
    compare({}, { enabledMcpjsonServers: ["one"] }, "sub"),
    compare({}, { enabledMcpjsonServers: ["one"] }, "tree"),
    compare({ deniedMcpServers: [{ serverName: "mine" }], model: 5 }, {}),
    compare({ deniedMcpServers: [{ serverName: "mine" }], permissions: { defaultMode: "yolo" } }, {}),
    compare({ deniedMcpServers: [{ serverCommand: "COMMAND" }] }, {}),
    compare({ enableAllProjectMcpServers: true }, { deniedMcpServers: [{ serverName: "mine_too" }], disabledMcpjsonServers: ["one"] }),
  ]);
  const apart = process.platform === "win32" ? all.splice(6, 2) : [];
  assert.deepEqual(all, [["mine", "mine.too"], ["mine", "mine.too", "one"], ["mine", "mine.too", "one"], ["mine", "one"], ["mine"], [], ...(apart.length > 0 ? [] : [["below", "mine", "mine.too", "one", "two"], ["mine", "mine.too", "one"]]), ["mine", "mine.too"], ["mine", "mine.too"], ["mine.too"], ["mine", "mine.too", "two"]]);
});
