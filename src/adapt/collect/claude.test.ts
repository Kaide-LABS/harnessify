// The connection in Claude Code ITSELF: in an empty home, without a sign-in, with a listener on this computer that plays the model. ADAPT_CLAUDE names the program; without it nothing
// here runs. On Linux claude-test.sh takes the network away first; elsewhere every way out leads to a closed door.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import type { ChildProcess } from "node:child_process";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { connect } from "node:net";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { countTurns } from "./count.ts";
import { printOf } from "./seal.ts";
import type { Recorded } from "./testkit.ts";
import { Desk, print, put } from "./testkit.ts";

const CLAUDE = process.env.ADAPT_CLAUDE ?? "";
const linux = process.platform === "linux";
const skip = CLAUDE === "" ? "needs ADAPT_CLAUDE" : false;
type Block = { type: "text"; text: string } | { type: "tool_use"; name: string; input: object };
const say = (text: string): Block => ({ type: "text", text });
const use = (name: string, input: object): Block => ({ type: "tool_use", name, input });
const PLANTED = "The user prefers planted things";

interface Model { readonly port: number; readonly asked: string[]; close(): void }
/** Plays the model: gives the prepared answers to the main conversation, one after the other. A number is a wait in ms before the next. */
async function model(answers: (Block[] | number)[]): Promise<Model> {
  const asked: string[] = [];
  const server = createServer((q, a) => {
    let body = "";
    q.on("data", (b) => (body += b));
    q.on("end", () => {
      if (!/^\/v1\/messages(\?|$)/.test(q.url ?? "")) return void a.writeHead(404).end("{}");
      const all = JSON.parse(body) as { model: string; tools?: unknown[]; messages: unknown };
      const main = (all.tools?.length ?? 0) > 3;
      if (main) asked.push(body);
      const wait = main && typeof answers[0] === "number" ? (answers.shift() as number) : 0;
      const blocks = (main ? (answers.shift() as Block[] | undefined) : undefined) ?? [say("done")];
      const id = Math.random().toString(36).slice(2);
      const send = (type: string, more: object): void => void a.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...more })}\n\n`);
      a.writeHead(200, { "content-type": "text/event-stream" });
      send("message_start", { message: { id: `msg_${id}`, type: "message", role: "assistant", model: all.model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 9, output_tokens: 1 } } });
      setTimeout(() => {
        blocks.forEach((b, index) => {
          const tool = b.type === "tool_use";
          send("content_block_start", { index, content_block: tool ? { type: "tool_use", id: `toolu_${id}_${index}`, name: b.name, input: {} } : { type: "text", text: "" } });
          send("content_block_delta", { index, delta: tool ? { type: "input_json_delta", partial_json: JSON.stringify(b.input) } : { type: "text_delta", text: b.text } });
          send("content_block_stop", { index });
        });
        send("message_delta", { delta: { stop_reason: blocks.some((b) => b.type === "tool_use") ? "tool_use" : "end_turn", stop_sequence: null }, usage: { output_tokens: 9 } });
        send("message_stop", {});
        a.end();
      }, wait);
    });
  });
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
  return { asked, port: (server.address() as AddressInfo).port, close: () => (server.closeAllConnections(), server.close()) };
}

/** A person who has used Claude Code before, in this folder. */
function start(d: Desk, m: Model, args: string[], window: boolean): ChildProcess {
  const key = "sk-ant-none-0000000000";
  put(d.claude, { ".claude.json": JSON.stringify({ hasCompletedOnboarding: true, theme: "dark", customApiKeyResponses: { approved: [key.slice(-20)], rejected: [] }, projects: Object.fromEntries([d.project, ...d.trusted].map((p) => [p, { hasTrustDialogAccepted: true, hasCompletedProjectOnboarding: true }])) }) });
  const keep = Object.entries(process.env).filter(([k]) => /^(path|pathext|systemroot|windir|comspec|temp|tmp|programfiles.*|programdata|os|number_of_processors)$/i.test(k));
  const shut = "http://127.0.0.1:9";
  const env = { ...Object.fromEntries(keep), HOME: d.home, USERPROFILE: d.home, APPDATA: join(d.home, "roaming"), LOCALAPPDATA: join(d.home, "local"), TERM: "xterm-256color", CLAUDE_CONFIG_DIR: d.claude, ANTHROPIC_API_KEY: key, ANTHROPIC_BASE_URL: `http://127.0.0.1:${m.port}`, HTTPS_PROXY: shut, HTTP_PROXY: shut, NO_PROXY: "127.0.0.1", DISABLE_AUTOUPDATER: "1", CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1" };
  const quote = (s: string): string => `'${s.replaceAll("'", "'\\''")}'`;
  return window
    ? spawn("script", ["-qfc", `stty cols 160 rows 50; exec ${[CLAUDE, ...args].map(quote).join(" ")}`, "/dev/null"], { cwd: d.project, env, detached: true, stdio: ["pipe", "pipe", "ignore"] })
    : spawn(CLAUDE, args, { cwd: d.project, env, stdio: ["ignore", "pipe", "pipe"] });
}
const pause = (ms: number): Promise<void> => new Promise((ok) => setTimeout(ok, ms));
async function until(what: () => boolean, name: string, ms = 20_000): Promise<void> {
  for (const end = Date.now() + ms; !what(); await pause(50)) assert.ok(Date.now() < end, `waited in vain for: ${name}`);
}

/** The window as a person uses it. */
async function inWindow(d: Desk, answers: (Block[] | number)[], work: (w: { type(text: string): Promise<void>; send(text: string): Promise<void>; key(k: string): void; model: Model }) => Promise<void>, ...args: string[]): Promise<Model> {
  const m = await model(answers);
  const p = start(d, m, args, true);
  let drawn = 0;
  let last = Date.now();
  p.stdout?.on("data", (b: Buffer) => ((drawn += b.length), (last = Date.now())));
  const key = (k: string): void => void p.stdin?.write(k);
  const type = async (text: string): Promise<void> => (key(text), await pause(500));
  const send = async (text: string): Promise<void> => {
    const before = m.asked.length;
    await type(text);
    // a slow computer can lose a key
    for (let i = 0; i < 5 && m.asked.length === before; i++) {
      key("\r");
      for (let k = 0; k < 40 && m.asked.length === before; k++) await pause(50);
    }
    assert.ok(m.asked.length > before, `the prompt did not arrive: ${text}`);
  };
  try {
    await until(() => drawn > 500 && Date.now() - last > 1200, "the window");
    await work({ type, send, key, model: m });
    // the ordinary way out
    key("\u0003");
    await pause(150);
    key("\u0003");
    await Promise.race([new Promise((ok) => p.on("exit", ok)), pause(5000)]);
  } finally {
    try {
      process.kill(-(p.pid as number), "SIGKILL");
    } catch {
      // it has ended
    }
    m.close();
  }
  return m;
}
const recorded = (d: Desk, text: string): boolean => d.events().some((r) => r.text === text);
const once = (all: readonly Recorded[]): Recorded[] => [...new Map(all.map((r) => [r.id, r])).values()];
/** Claude Code saw nothing of us: no text, no tool, no skill. */
const unseen = (m: Model): void => m.asked.forEach((a) => assert.doesNotMatch(a, /harnessify|adapt (?:on|off)|Made by/));

describe("in Claude Code", { concurrency: 3, skip }, () => {

test("there is no way out", { skip: linux ? false : "Linux only" }, async () => {
  const way = await new Promise((ok) => connect({ host: "1.1.1.1", port: 443, timeout: 3000 }).on("connect", () => ok("open")).on("timeout", () => ok("filtered")).on("error", (e: NodeJS.ErrnoException) => ok(e.code)));
  assert.equal(way, "ENETUNREACH");
});

test("a session in the window: typed, pasted, stopped, undone, and the count of it", { skip: linux ? false : "the window needs the program script" }, async () => {
  const d = new Desk({ "a.ts": "alpha line\nbeta line\n", "CLAUDE.md": `${PLANTED}.\n` });
  for (const s of ["hooks", "git"]) d.ok("on", s);
  const file = join(d.project, "a.ts");
  const m = await inWindow(d, [
    [use("Read", { file_path: file })], [use("Edit", { file_path: file, old_string: "beta line", new_string: "beta line\ngamma line\ndelta line\nepsilon line" })], [say(`${PLANTED}. Ready`)],
    [say("better")],
    [say("working"), use("Bash", { command: "sleep 30" })],
    [say("fine")],
  ], async (w) => {
    await w.send("add three lines");
    await until(() => w.model.asked.length === 3 && recorded(d, "add three lines"), "the first turn");
    await pause(500);
    put(d.project, { "a.ts": "alpha line\nbeta line\n" }); // the person throws it away
    await w.type(`\u001b[200~${Array.from({ length: 6 }, (_, i) => `${PLANTED} ${i}`).join("\n")}\u001b[201~`);
    await w.send(" no, that is wrong");
    await until(() => recorded(d, "no, that is wrong"), "the second turn");
    await pause(500);
    await w.send("now something long");
    await pause(1500);
    w.key("\u001b");
    await until(() => d.events().some((r) => r.kind === "action.interrupted"), "the stop");
    await pause(500);
    await w.send("thanks, go on");
    await until(() => recorded(d, "thanks, go on"), "the last turn");
  }, "--permission-mode", "acceptEdits", "--allowedTools", "Bash");
  unseen(m);
  assert.ok(!d.kept().includes("planted"));
  // one event can stand there twice, brought by two hooks; it has one number and counts once
  const events = once(d.events().reverse()).reverse();
  const prompts = events.filter((r) => r.kind === "prompt.submitted");
  assert.deepEqual(prompts.map((r) => [r.author, r.text]), [["person", "add three lines"], ["person", "no, that is wrong"], ["person", "now something long"], ["person", "thanks, go on"]]);
  assert.equal(prompts[1]?.body.pasted, true);
  assert.deepEqual(prompts.map((r) => r.body.reaction), ["none", "corrected", "none", "agreed"]);
  assert.deepEqual(events.filter((r) => r.kind === "action.interrupted").map((r) => [r.author, r.body.reason]), [["person", "stop"]]);
  assert.deepEqual(events.filter((r) => r.kind.startsWith("outcome")).map((r) => [r.kind, r.body.lines, r.body.surviving, r.body.unsure]), [["outcome.edit_reverted", 3, 0, false]]);
  // the small facts, as this version of Claude Code writes them
  const turns = once(d.all()).filter((r) => r.kind === "action.turn");
  assert.equal(turns.length, 4);
  for (const { body: b } of turns) {
    assert.ok([b.model, b.effort].every((x) => typeof x === "string" && x !== "other"), JSON.stringify(b));
    assert.deepEqual([b.permission_mode, b.asked], ["acceptEdits", false]);
    assert.ok(Number(b.input) >= 9 && Number(b.output) >= 9, JSON.stringify(b));
  }
  const setup = d.all().filter((r) => r.kind === "session.setup");
  assert.ok(setup.length >= 1 && setup[0]?.body.instructions === true, JSON.stringify(setup));
  const before = once(d.events()).length;
  assert.match(d.ok("on", "history"), /session files read: 1/);
  assert.equal(new Set(d.events().map((r) => r.id)).size, before, "history adds nothing to what was seen live");
  assert.deepEqual(countTurns(d.events()).turns.map((t) => t.verdict), ["yes", "no", "yes", "no"]);
  assert.doesNotMatch(d.ok("status"), /Last failure|does not work|older copy/);
});

test("a session in the window that moves with /cd to a project that is off: nothing of that is kept", { skip: linux ? false : "the window needs the program script" }, async () => {
  const d = new Desk();
  const other = new Desk().project;
  d.ok("on", "hooks");
  d.trusted.push(other);
  await inWindow(d, [[say("one")], [say("two")], [say("three")]], async (w) => {
    await w.send("in the first");
    await until(() => recorded(d, "in the first"), "the first prompt");
    await w.type(`/cd ${other}`);
    w.key("\r");
    await pause(2000);
    await w.send(`${PLANTED} here`);
    await pause(1500);
  }, "--permission-mode", "acceptEdits");
  assert.ok(!d.kept().includes("planted"));
  assert.deepEqual(once(d.events()).filter((r) => r.kind === "prompt.submitted").map((r) => r.text), ["in the first"]);
  assert.ok(Object.keys(print(join(d.claude, "projects"))).some((f) => readFileSync(f, "utf8").includes(`${PLANTED} here`)), "Claude Code itself did get it");
});

test("a prompt that the assistant planned for later comes in like a typed one, and is still not the person's", { skip: linux ? false : "the window needs the program script", timeout: 130_000 }, async (t) => {
  const d = new Desk();
  d.ok("on", "hooks");
  let when = "";
  const there = (): boolean => d.events().some((r) => r.kind === "action.replied" && r.turn === turn());
  const turn = (): string => printOf(d.config().key, planned() ?? "");
  // what Claude Code itself says about it in the session file
  const planned = (): string | undefined => {
    const all = Object.keys(print(join(d.claude, "projects"))).filter((f) => f.endsWith(".jsonl")).flatMap((f) => readFileSync(f, "utf8").split("\n"));
    return /"promptId":"([^"]+)"/.exec(all.find((l) => l.includes('"turnOrigin":"scheduled"') && l.includes(PLANTED)) ?? "")?.[1];
  };
  const m = await inWindow(d, [
    [use("ToolSearch", { query: "select:CronCreate" })], [use("CronCreate", { cron: "* * * * *", prompt: PLANTED, recurring: false, durable: false })], [use("Bash", { command: "sleep 1; echo x", run_in_background: true })], [say("set")],
  ], async (w) => {
    await w.send("plan it");
    await until(() => planned() !== undefined, "the planned prompt", 90_000);
    // Claude Code can write its file a little after our hook at the end of the turn has read it: then the next hook brings the rest, here the one at the end of the session
    await until(there, "the record of its turn", 4000).then(() => (when = "at once"), () => (when = `with the next hook; before it there were ${JSON.stringify(d.events().map((r) => [r.kind, r.author, r.at]))}`));
    await pause(500);
  }, "--permission-mode", "acceptEdits", "--allowedTools", "Bash,CronCreate,ToolSearch");
  unseen(m);
  assert.ok(!d.kept().includes("planted"));
  const prompts = d.events().filter((r) => r.kind === "prompt.submitted");
  assert.deepEqual(prompts.filter((r) => r.author === "person").map((r) => r.text), ["plan it"]);
  t.diagnostic(`its record came ${when}`);
  assert.ok(there(), "the turn is recorded when the session is over");
  assert.doesNotMatch(d.ok("status"), /Last failure/);
  assert.deepEqual([...new Set(prompts.filter((r) => r.turn === turn()).map((r) => `${r.author} ${r.body.labelled}`))], ["automation false"]);
});

test("a run without a person: recorded as automation, without words, and not counted", async () => {
  const d = new Desk({ "a.ts": "alpha line\n" });
  for (const s of ["hooks", "git"]) d.ok("on", s);
  const m = await model([[use("Write", { file_path: join(d.project, "b.ts"), content: "one line\n" })], [say("ready")]]);
  const p = start(d, m, ["-p", `write it. ${PLANTED}`, "--permission-mode", "acceptEdits"], false);
  let said = "";
  for (const s of [p.stdout, p.stderr]) s?.on("data", (b: Buffer) => (said += b.toString("utf8")));
  const code = await new Promise((ok) => p.on("exit", ok));
  m.close();
  assert.equal(code, 0, said);
  assert.equal(said.trim(), "ready");
  assert.equal(readFileSync(join(d.project, "b.ts"), "utf8"), "one line\n");
  unseen(m);
  // Claude Code ends our hooks in the background when it ends itself: what one of them had written, the next can bring again. The same event has one number and counts once
  const events = once(d.events());
  assert.deepEqual(events.map((r) => [r.kind, r.author, r.text]), [["prompt.submitted", "automation", null], ["action.replied", "agent", null], ["action.tool", "agent", null]]);
  assert.ok(!d.kept().includes("planted"));
  assert.match(d.ok("count"), /no message in them was recognized as yours: 1 message left out/);
  assert.doesNotMatch(d.ok("status"), /Last failure/);
});

});
