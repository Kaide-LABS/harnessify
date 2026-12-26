// One program for all questions about one search, without thinking, started early; and what happens if the installed version can not do that. The program is a stand-in for `claude`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { HfyIndex, MUCH } from "../index.ts";
import { secretPath } from "../fetch.ts";
import { config, forTurns, isOurs, unthinking } from "./back.ts";
import type { Config } from "./back.ts";
import { findNow } from "./find.ts";
import { GOOD, WIDE, bench, configure, honest, project } from "./findkit.ts";
import { talk } from "./talk.ts";
import { desk } from "./testkit.ts";
import { CLI, NODE } from "./texts.ts";

type Desk = ReturnType<typeof desk>;
const OURS = config("/none").command.slice(1);
const THINKING = ["CLAUDE_CODE_DISABLE_THINKING", "MAX_THINKING_TOKENS", "CLAUDE_CODE_EXTRA_BODY"];
interface Seen { what: "start" | "prompt" | "end"; pid: number; turns: boolean; n: number; text: string; env: Record<string, string> }

/** A stand-in that speaks as Claude Code does. `body` may change what it does; it sees `turns` (many questions), `n` (which one) and `prompt`. Each question costs a cent; the sums grow. */
function standIn(d: Desk, body = ""): { command: string[]; seen(): Seen[] } {
  const log = join(d.base, "log");
  const file = join(d.base, "claude.cjs");
  writeFileSync(file, `
const fs = require("fs"); const turns = process.argv.includes("--input-format");
const write = (what, n = 0, text = "") => fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify({ what, pid: process.pid, turns, n, text, env: Object.fromEntries(${JSON.stringify(THINKING)}.map((k) => [k, process.env[k] ?? ""])) }) + "\\n");
write("start"); process.on("exit", () => write("end"));
let n = 0;
const result = (text, more = {}) => console.log(JSON.stringify({ type: "result", result: text, is_error: false, total_cost_usd: 0.01 * n, duration_api_ms: 40 * n, usage: { output_tokens: 90, output_tokens_details: { thinking_tokens: 0 } }, ...more }));
const good = (prompt) => { const console = { log: (t) => result(t) }; ${GOOD} };
const on = (prompt) => { n++; write("prompt", n, prompt); if (turns) console.log(JSON.stringify({ type: "system", subtype: "init" })); ${body}; good(prompt); };
let all = "";
const begin = () => process.stdin.on("data", (b) => { all += b; let i; while (turns && (i = all.indexOf("\\n")) >= 0) { const l = all.slice(0, i); all = all.slice(i + 1); on(JSON.parse(l).message.content); } }).on("end", () => { if (!turns) on(all); });
${body.includes("BOOT") ? "" : "begin();"}
${/\/\*BOOT(.*)\*\//.exec(body)?.[1] ?? ""}`);
  return { command: [process.execPath, file, ...OURS], seen: () => (existsSync(log) ? readFileSync(log, "utf8").trim().split("\n").map((l) => JSON.parse(l) as Seen) : []) };
}
function open(body = "", more: object = {}, files = project()): Desk & { seen(): Seen[] } {
  const d = desk(files);
  for (const k of THINKING) delete d.env[k];
  const s = standIn(d, body);
  configure(d, { command: s.command, price: { input: 0.1, output: 0.5 }, ...more });
  assert.equal(d.hfy("scout", "on", "--yes").status, 0);
  assert.equal(d.hfy("find", "renewSession3", "--no-scout").status, 0); // the index is there, as after any first question
  return { ...d, seen: s.seen };
}
const count = (s: Seen[], what: Seen["what"], turns?: boolean): number => s.filter((x) => x.what === what && (turns === undefined || x.turns === turns)).length;
const spent = (d: Desk): string => /spent today on those questions: \$([\d.]+)/.exec(d.hfy("scout", "status").stdout)?.[1] ?? "";
const alive = (pid: number): boolean => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};
async function gone(s: Seen[]): Promise<void> {
  for (let i = 0; i < 100 && s.some((x) => alive(x.pid)); i++) await new Promise((ok) => setTimeout(ok, 50));
  assert.deepEqual([...new Set(s.map((x) => x.pid))].filter(alive), [], "nothing is left running");
}
const USED = /path=5 ranges=1 shown=1 scout=used/;

test("both questions go to one program, without thinking, and each is counted with its own cost and time", async () => {
  const d = open();
  Object.assign(d.env, { MAX_THINKING_TOKENS: "5000", CLAUDE_CODE_EXTRA_BODY: '{"metadata":{"a":1},"thinking":{"type":"adaptive"}}' });
  const r = d.hfy("find", WIDE, "--verbose");
  assert.match(r.stdout, USED, r.stdout + r.stderr);
  assert.match(r.stdout, /calls: 2: [\d.]+ s \(model 0\.0 s, start and end [\d.]+ s, 90 tokens written, 0 of them thinking\); [\d.]+ s \(model 0\.0 s/);
  const s = d.seen();
  assert.deepEqual([count(s, "start"), count(s, "prompt", true), count(s, "prompt", false)], [1, 2, 0]);
  assert.deepEqual(s[0]!.env, { CLAUDE_CODE_DISABLE_THINKING: "1", MAX_THINKING_TOKENS: "0", CLAUDE_CODE_EXTRA_BODY: '{"metadata":{"a":1},"thinking":{"type":"disabled"}}' });
  assert.equal(spent(d), "0.0200", "the program names sums: 0.01 and 0.02");
  await gone(s);
});

test("a question that a name or a known answer settles starts nothing, and one that turns out not to need the model costs nothing", async () => {
  const d = open();
  assert.match(d.hfy("find", "where is renewSession3 defined").stdout, /path=2/);
  assert.match(d.hfy("find", "what calls extend4").stdout, /path=2/);
  assert.equal(d.seen().length, 0);
  d.hfy("find", WIDE);
  assert.match(d.hfy("find", WIDE).stdout, /path=1/);
  assert.equal(count(d.seen(), "start"), 1);
  // by the index of last time the model is needed; by the files as they are now it is not
  for (let i = 1; i < 12; i++) rmSync(join(d.dir, `src/area${i}`), { recursive: true });
  const r = d.hfy("find", `${WIDE} again`);
  assert.match(r.stdout, /path=3 .*scout=none/);
  assert.doesNotMatch(r.stdout, /area[1-9]/);
  const s = d.seen();
  assert.deepEqual([count(s, "start") <= 2, count(s, "prompt")], [true, 2]);
  assert.equal(spent(d), "0.0200");
  await gone(s);
});

test("the program is started before the index is brought up to date, and what is asked is of the files as they are now", async () => {
  const b = bench();
  b.ix.update();
  const did: string[] = [];
  const update = b.ix.update.bind(b.ix);
  b.ix.update = (l) => (did.push("update"), update(l));
  const it = { ask: honest(1), begin: () => void did.push("begin"), last: () => void did.push("last"), close: () => Promise.resolve() };
  const sent: string[] = [];
  const t = { ...b, ask: ((p, ms) => (did.push("ask"), sent.push(p), it.ask(p, ms))) as typeof it.ask, talk: it };
  assert.equal((await findNow(t, WIDE, 2500)).path, 5);
  assert.deepEqual(did, ["begin", "update", "ask", "ask", "last"]);
  b.d.put({ "src/area3/session3.js": "// session renewed before it runs out, written anew\nexport function renewQuite(session) {\n  return session;\n}\n", "src/late/late.js": "// how a session is renewed before it runs out, a new file\nexport function renewLate(session) {\n  return session;\n}\n" });
  await findNow(t, `${WIDE} now`, 2500);
  const last = sent.at(-1) as string;
  assert.ok(last.includes("written anew") && last.includes("renewLate") && !last.includes("renewSession3("), last.slice(0, 3000));
});

test("before many files are read in, the program that was started early is given up: Ctrl+C ends hfy at once then, and the question is asked all the same", async () => {
  const b = bench();
  b.ix.update();
  for (const k of THINKING) delete b.d.env[k];
  const s = standIn(b.d);
  const open = talk({ ...config("/none"), command: s.command }, b.d.dir, (ask) => ask);
  const signals = (): number => process.listenerCount("SIGINT");
  const [free, held] = [signals(), [] as number[]];
  const update = b.ix.update.bind(b.ix);
  b.ix.update = (l, much) => (held.push(signals()), update(l, () => (much?.(), held.push(signals()))));
  try {
    const put = (n: number, text: string): void => b.d.put(Object.fromEntries(Array.from({ length: n }, (_, i) => [`src/more/m${i}.js`, `export const more${i} = "${text}";\n`])));
    put(MUCH, "one");
    assert.equal((await findNow({ ...b, ask: open.ask, talk: open }, WIDE, 2500)).scout, "used");
    assert.deepEqual(held, [free + 1, free]);
  } finally {
    await open.close();
  }
  assert.equal(signals(), free);
  // a few files are read in at once: the program stays
  held.length = 0;
  b.d.put({ "src/more/m0.js": "export const more0 = 2;\n" });
  const again = talk({ ...config("/none"), command: s.command }, b.d.dir, (ask) => ask);
  try {
    assert.equal((await findNow({ ...b, ask: again.ask, talk: again }, `${WIDE} now`, 2500)).scout, "used");
  } finally {
    await again.close();
  }
  assert.deepEqual(held, [free + 1]);
  await gone(s.seen());
});

const FALLS: [string, string, object, number][] = [
  ["it dies between the questions", "if (turns) { good(prompt); process.stdout.write('', () => process.exit(7)); return; }", {}, 1],
  ["it dies in the middle of the first", "if (turns) process.exit(7);", {}, 2],
  ["what it writes is no JSON", "if (turns) { console.log('SCOUT-WORDS hello'); return; }", {}, 2],
  ["it ends a question without an answer", "if (turns) { result(undefined); return; }", {}, 2],
  ["a version without the options", "/*BOOT if (turns) { console.error(\"error: unknown option '--input-format'\"); process.exitCode = 1; } else begin();*/", {}, 2],
  ["a version that waits for the end of its input", "/*BOOT if (turns) setInterval(() => {}, 1000); else begin();*/", { timeout: 6 }, 2],
];
test("if the open program can not go on, each question gets its own as before, and never an error", async () => {
  await Promise.all(FALLS.map(async ([name, body, more, alone]) => {
    const d = open(body, more);
    const r = await d.later("find", WIDE, "--verbose");
    assert.match(r.stdout, USED, `${name}: ${r.stdout}${r.stderr}`);
    assert.doesNotMatch(r.stdout + r.stderr, /SCOUT|scout: failed/);
    const s = d.seen();
    assert.equal(count(s, "prompt", false), alone, name);
    assert.ok(s.filter((x) => x.what === "prompt" && !x.turns).every((x) => /^You (help|choose)[^]*question: how is a session/.test(x.text)), "the whole question");
    assert.ok(s.every((x) => x.env.MAX_THINKING_TOKENS === "0"));
    await gone(s);
  }));
});

test("a program that never took the question cost nothing, and one that died with it is counted with the most it can have cost", () => {
  const free = open(FALLS[4]![1]);
  free.hfy("find", WIDE);
  assert.equal(spent(free), "0.0200");
  const died = open(FALLS[1]![1]);
  died.hfy("find", WIDE);
  assert.ok(Number(spent(died)) > 0.0225, spent(died));
});

test("a slow start is waited for", async () => {
  const d = open("/*BOOT setTimeout(begin, 2500);*/");
  assert.match((await d.later("find", WIDE)).stdout, USED);
  assert.deepEqual([count(d.seen(), "start"), count(d.seen(), "prompt", true)], [1, 2]);
});

test("an open program that hangs ends in today's search in time, and its reason is told once", async () => {
  await Promise.all(([["if (turns) { setInterval(() => {}, 1000); return; }", /no answer within 3 s/], ["result('Not logged in · Please run /login', { is_error: true, api_error_status: 401, total_cost_usd: 0 }); return;", /the scout.s program is not signed in/]] as const).map(async ([body, why]) => {
    const d = open(body, { timeout: 3 });
    const r = await d.later("find", WIDE);
    assert.match(r.stdout, /path=5 .*scout=failed/);
    assert.match(r.stdout, why);
    assert.match(r.stdout, /^\d+\| /m);
    assert.equal(count(d.seen(), "start"), 1);
    await gone(d.seen());
  }));
});

test("a signal to hfy leaves nothing behind, and neither does its sudden death", { skip: process.platform === "win32" }, async () => {
  for (const signal of ["SIGTERM", "SIGKILL"] as const) {
    const d = open("if (turns) { setInterval(() => {}, 1000).unref(); return; }");
    const p = spawn(NODE, ["--no-warnings", CLI, "find", WIDE], { cwd: d.dir, env: d.env, stdio: "ignore" });
    for (let i = 0; i < 200 && count(d.seen(), "prompt") === 0; i++) await new Promise((ok) => setTimeout(ok, 50));
    p.kill(signal);
    await new Promise((ok) => p.once("close", ok));
    assert.equal(count(d.seen(), "prompt"), 1);
    await gone(d.seen());
  }
});

test("a provider that refuses a request without thinking is asked as before, with the person's own settings", async () => {
  const d = open("if (process.env.MAX_THINKING_TOKENS === '0') { result('API Error: 400 thinking is needed', { is_error: true, api_error_status: 400, total_cost_usd: 0 }); if (!turns) process.exitCode = 1; return; }");
  d.env.MAX_THINKING_TOKENS = "5000";
  assert.match(d.hfy("find", WIDE).stdout, USED);
  const asked = d.seen().filter((x) => x.what === "prompt");
  assert.deepEqual(asked.map((x) => [x.turns, x.env.MAX_THINKING_TOKENS, x.env.CLAUDE_CODE_EXTRA_BODY]).slice(-2), [[false, "5000", ""], [false, "5000", ""]]);
  assert.equal(asked.length, 3, "it learns that at the first question");
  assert.equal(spent(d), "0.0200");
  // any other fault with the same number is told, and the next question tries without thinking again
  const poor = open("result('Credit balance is too low', { is_error: true, api_error_status: 400, total_cost_usd: 0 }); if (!turns) process.exitCode = 1; return;");
  assert.match(poor.hfy("find", WIDE).stdout, /scout: failed \(.*Credit balance is too low/);
});

test("an answer that can not be used is asked for again in the same program, and only what is new is sent", () => {
  const d = open("if (n === 1) { result('I think it is this'); return; }");
  assert.match(d.hfy("find", WIDE).stdout, USED);
  const asked = d.seen().filter((x) => x.what === "prompt");
  assert.equal(asked.length, 3);
  assert.match(asked[1]!.text, /^\nYour last answer could not be used/);
});

test("a server does not try in vain at each question, and a program that is not Claude Code as hfy starts it is left alone", async () => {
  const d = open("if (turns) process.exit(7);");
  const c: Config = { ...config(join(d.home, ".config/hfy/config.json")) };
  const { talk: fresh } = (await import(`./talk.ts?${Date.now()}`)) as { talk: typeof talk };
  for (let i = 0; i < 4; i++) {
    const t = fresh(c, d.dir, (ask) => ask);
    t.begin();
    assert.match((await t.ask("x", 8000)).text, /renewSession3/);
    await t.close();
  }
  assert.deepEqual([count(d.seen(), "start", true), count(d.seen(), "start", false)], [2, 4]);
  assert.equal(isOurs(["claude", "-p", "--model", "sonnet", "--output-format", "json"]), false);
  const own = { ...c, command: [...c.command.slice(0, 2), "--mine"] };
  const had = process.env.MAX_THINKING_TOKENS;
  process.env.MAX_THINKING_TOKENS = "77";
  try {
    const t = talk(own, d.dir, (ask) => ask);
    t.begin();
    await t.ask("x", 8000);
    await t.close();
  } finally {
    if (had === undefined) delete process.env.MAX_THINKING_TOKENS;
    else process.env.MAX_THINKING_TOKENS = had;
  }
  assert.equal(d.seen().at(-1)!.env.MAX_THINKING_TOKENS, "77");
});

test("the options keep every guard, and the environment of the person is not changed", () => {
  const turns = forTurns(config("/none").command);
  for (const guard of ["--strict-mcp-config", "--safe-mode", "--no-session-persistence"]) assert.ok(turns.includes(guard), guard);
  assert.equal(turns[turns.indexOf("--tools") + 1], "");
  assert.deepEqual(turns.slice(0, 9), ["claude", "-p", "--model", "haiku", "--input-format", "stream-json", "--output-format", "stream-json", "--verbose"]);
  const env = { CLAUDE_CODE_EFFORT_LEVEL: "max", CLAUDE_CODE_EXTRA_BODY: "{broken", A: "b" };
  const same = { ...env };
  assert.deepEqual(unthinking(env), { A: "b", CLAUDE_CODE_EFFORT_LEVEL: "high", CLAUDE_CODE_DISABLE_THINKING: "1", MAX_THINKING_TOKENS: "0", CLAUDE_CODE_EXTRA_BODY: '{"thinking":{"type":"disabled"}}' });
  assert.deepEqual(env, same);
  assert.equal(unthinking({ CLAUDE_CODE_EFFORT_LEVEL: "low" }).CLAUDE_CODE_EFFORT_LEVEL, "low");
});

test("on Windows a .cmd file takes both questions too, and nothing of it is left", { skip: process.platform !== "win32" }, async () => {
  const d = open();
  const s = standIn(d);
  mkdirSync(join(d.base, "npm"));
  const cmd = join(d.base, "npm", "claude.cmd");
  writeFileSync(cmd, `@ECHO off\r\n"${s.command[0]}" "${s.command[1]}" %*\r\n`);
  configure(d, { command: [cmd, ...OURS], price: { input: 0.1, output: 0.5 } });
  d.hfy("scout", "on", "--yes");
  assert.match(d.hfy("find", WIDE).stdout, USED);
  assert.deepEqual([count(d.seen(), "start"), count(d.seen(), "prompt", true)], [1, 2]);
  await gone(d.seen());
});

test("one question starts git three times, however many files its answer names", () => {
  const d = open("if (prompt.includes('{\"picks\": [{\"piece\": 3')) { const picks = [...prompt.matchAll(/^piece (\\d+): .*\\n(\\d+)\\| \\/\\/ session/gm)].slice(0, 6).map((m) => ({ piece: +m[1], from: +m[2], to: +m[2], anchor: 'session' })); result(JSON.stringify({ picks, none: false })); return; }");
  const trace = join(d.base, "trace");
  d.env.GIT_TRACE = trace;
  const starts = (...args: string[]): number => {
    rmSync(trace, { force: true });
    const r = d.hfy(...args);
    assert.match(r.stdout, /ranges=6 shown=6/, r.stdout);
    return readFileSync(trace, "utf8").match(/built-in: git /g)?.length ?? 0;
  };
  assert.equal(starts("find", WIDE), 3);
  assert.equal(starts("find", WIDE), 3, "a known answer too");
});

test("an index that the project brings along is still not opened", () => {
  const d = desk(project());
  mkdirSync(join(d.dir, ".hfy"));
  writeFileSync(join(d.dir, ".hfy", "index.db"), "brought");
  const git = (...a: string[]) => spawn("git", a, { cwd: d.dir });
  return new Promise<void>((ok) => git("add", "-f", ".hfy/index.db").on("close", () => ok())).then(() => {
    assert.match(d.hfy("find", WIDE).stdout, /path=4/);
    assert.equal(readFileSync(join(d.dir, ".hfy", "index.db"), "utf8"), "brought");
  });
});

test("many programs that open a new index at the same moment all get it", { timeout: 100_000 }, async () => {
  const d = desk();
  const code = `const { HfyIndex } = await import(${JSON.stringify(new URL("../index.ts", import.meta.url).href)});
for (let i = 0; i < 25; i++) { const at = Number(process.argv[1]) + i * 80; while (Date.now() < at); new HfyIndex(${JSON.stringify(d.dir)}, ${JSON.stringify(join(d.base, "many"))} + i + ".db").close(); }`;
  const at = String(Date.now() + 2500);
  const said = await Promise.all(Array.from({ length: 6 }, () => new Promise<string>((done) => {
    const p = spawn(NODE, ["--no-warnings", "--input-type=module", "-e", code, at], { env: d.env });
    let errors = "";
    p.stderr.on("data", (b) => (errors += b));
    p.on("close", () => done(errors));
  })));
  assert.deepEqual(said, said.map(() => ""));
});

test("looking folders up once for a search lets no file through that leads elsewhere", { skip: process.platform === "win32" }, () => {
  const d = desk({ "src/a.js": "export const a = 1;\n" });
  writeFileSync(join(d.base, "secret.js"), "no\n");
  mkdirSync(join(d.base, "out"));
  writeFileSync(join(d.base, "out", "b.js"), "no\n");
  symlinkSync(join(d.base, "secret.js"), join(d.dir, "src/link.js"));
  symlinkSync(join(d.base, "out"), join(d.dir, "away"));
  writeFileSync(join(d.dir, "credentials.txt"), "x\n");
  symlinkSync(join(d.dir, "credentials.txt"), join(d.dir, "src/notes.txt"));
  const ix = new HfyIndex(d.dir);
  try {
    ix.reader.once(() => {
      assert.equal(ix.reader.read("src/a.js")?.toString(), "export const a = 1;\n");
      for (const p of ["src/link.js", "away/b.js", "away/../src/a.js", "src/none.js", "../secret.js"]) assert.equal(ix.reader.read(p), null, p);
    });
    const folders = new Map<string, string>();
    assert.deepEqual(["src/a.js", "src/notes.txt", "credentials.txt"].map((p) => secretPath(d.dir, p, folders)), [false, true, true]);
  } finally {
    ix.close();
  }
});

test("Claude Code itself as the scout takes both questions in one session, without tools and with thinking off", { skip: (process.env.HFY_CLAUDE ?? "") === "", timeout: 120_000 }, async () => {
  const asked: any[] = [];
  const server = createServer((q, a) => {
    let body = "";
    q.on("data", (b) => (body += b)).on("end", () => {
      if (!/^\/v1\/messages(\?|$)/.test(q.url ?? "")) return void a.writeHead(404).end("{}");
      asked.push(JSON.parse(body));
      const send = (type: string, more: object) => a.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...more })}\n\n`);
      a.writeHead(200, { "content-type": "text/event-stream" });
      send("message_start", { message: { id: `msg_${asked.length}`, type: "message", role: "assistant", model: asked.at(-1).model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1000, output_tokens: 1 } } });
      send("content_block_start", { index: 0, content_block: { type: "text", text: "" } });
      send("content_block_delta", { index: 0, delta: { type: "text_delta", text: `answer ${asked.length}` } });
      send("content_block_stop", { index: 0 });
      send("message_delta", { delta: { stop_reason: "end_turn", stop_sequence: null }, usage: { output_tokens: 9 } });
      send("message_stop", {});
      a.end();
    });
  });
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
  const d = desk();
  const c = config("/none");
  const shut = "http://127.0.0.1:9";
  const keep = Object.fromEntries(Object.entries(d.env).filter(([k]) => /^(path|pathext|systemroot|windir|comspec|temp|tmp|programfiles.*|programdata|home|userprofile)$/i.test(k)));
  const env = { ...keep, MAX_THINKING_TOKENS: "9000", CLAUDE_CODE_EFFORT_LEVEL: "max", ANTHROPIC_API_KEY: "none", CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1", HTTPS_PROXY: shut, HTTP_PROXY: shut, NO_PROXY: "127.0.0.1", ANTHROPIC_BASE_URL: `http://127.0.0.1:${(server.address() as AddressInfo).port}` };
  const at = (f: string): string => JSON.stringify(new URL(f, import.meta.url).href);
  const code = `const { config } = await import(${at("./back.ts")}); const { talk } = await import(${at("./talk.ts")});
const t = talk({ ...config("/none"), command: ${JSON.stringify([process.env.HFY_CLAUDE, ...c.command.slice(1)])} }, ${JSON.stringify(d.dir)}, (ask) => ask); t.begin();
const out = [await t.ask("THE FIRST", 60000), await t.ask("THE SECOND", 60000)]; t.last(); await t.close(); console.log(JSON.stringify(out));`;
  const out = await new Promise<string>((done) => {
    const p = spawn(NODE, ["--no-warnings", "--input-type=module", "-e", code], { cwd: d.dir, env });
    let all = "";
    p.stdout.on("data", (b) => (all += b));
    p.stderr.on("data", (b) => (all += b));
    p.on("close", () => done(all));
  });
  server.close();
  const [one, two] = JSON.parse(out);
  assert.deepEqual([one.text, two.text], ["answer 1", "answer 2"], out);
  assert.ok(one.usd > 0 && Math.abs(one.usd - two.usd) < 1e-9, `the second is counted by itself: ${out}`);
  assert.equal(asked.length, 2);
  for (const a of asked) {
    assert.match(a.model, /haiku/);
    assert.deepEqual([a.tools ?? [], a.thinking, a.output_config?.effort], [[], { type: "disabled" }, "high"]);
  }
  assert.match(JSON.stringify(asked[1].messages), /THE FIRST[^]*answer 1[^]*THE SECOND/, "one session");
});
