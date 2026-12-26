// `hfy mcp` as other AI tools meet it: a real child process, started by the launcher, with a home of its own.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, symlinkSync, utimesSync, writeFileSync } from "node:fs";
import { basename, delimiter, dirname, join, parse } from "node:path";
import { short } from "../hash.ts";
import { SCHEMA_VERSION } from "../index.ts";
import { config } from "../scout/back.ts";
import { ROOT, git, put, tmp } from "../limit/testkit.ts";
import { home, launch } from "../setup/testkit.ts";
import type { Home } from "../setup/testkit.ts";

const TIME = { timeout: 120_000 };
type Message = Record<string, any>;
interface Server { readonly pid: number; kill(signal: NodeJS.Signals): void; send(raw: string | Buffer): void; next(): Promise<Message>; ask(method: string, params?: object): Promise<Message>; close(): Promise<{ code: number | null; rest: Message[] }> }

/** Every line of stdout has to be a JSON-RPC 2.0 message. */
function start(h: Home, args: readonly string[] = [], cwd = h.project, env: NodeJS.ProcessEnv = {}, program = [join(ROOT, "bin/hfy.mjs"), "mcp"]): Server {
  const child = spawn(process.execPath, [...program, ...args], { cwd, env: { ...h.env, ...env }, timeout: 100_000 });
  const got: Message[] = [];
  let waiting: (() => void) | null = null;
  let rest = "";
  let errors = "";
  let id = 0;
  child.stderr.on("data", (b) => (errors += b));
  child.stdout.setEncoding("utf8").on("data", (chunk: string) => {
    const lines = (rest + chunk).split("\n");
    rest = lines.pop() as string;
    for (const line of lines) got.push(JSON.parse(line) as Message);
    waiting?.();
  });
  let over = false;
  const closed = new Promise<number | null>((done) => child.on("close", (code) => ((over = true), waiting?.(), done(code))));
  const server: Server = {
    pid: child.pid as number,
    kill: (signal) => void child.kill(signal),
    send: (raw) => void child.stdin.write(raw),
    async next() {
      while (got.length === 0) {
        assert.ok(!over, `the server ended: ${errors}`);
        await new Promise<void>((done) => (waiting = done));
      }
      const m = got.shift() as Message;
      assert.equal(m.jsonrpc, "2.0");
      return m;
    },
    async ask(method, params) {
      server.send(`${JSON.stringify({ jsonrpc: "2.0", id: ++id, method, params })}\n`);
      const m = await server.next();
      assert.equal(m.id, id);
      return m;
    },
    async close() {
      child.stdin.end();
      const code = await closed;
      assert.equal(rest, "");
      return { code, rest: got };
    },
  };
  return server;
}
const tool = async (s: Server, name: string, args: unknown): Promise<{ text: string; isError: boolean }> => {
  const { result } = await s.ask("tools/call", { name, arguments: args });
  assert.equal(result.content.length, 1);
  assert.equal(result.content[0].type, "text");
  return { text: result.content[0].text, isError: result.isError === true };
};
const alive = async (s: Server): Promise<void> => assert.deepEqual((await s.ask("ping")).result, {});
const CODE = { "app.js": 'export function greet(name) {\n  return "hello " + name;\n}\n' };
function setUp(): Home {
  const h = home();
  git(h.project, "init", "-q");
  put(h.project, CODE);
  return h;
}
const state = (h: Home): string => h.env.XDG_STATE_HOME as string;
const index = (h: Home, project = h.project): string => join(state(h), "harnessify/index", `${short(project)}-${SCHEMA_VERSION}.db`);
/** What `hfy` prints for the project, with an index of its own outside it. */
const hfy = (h: Home, ...args: string[]): string => {
  const r = launch({ ...h, env: { ...h.env, HFY_DB: join(h.dir, "cli.db") } }, "hfy", ...args);
  assert.ok(r.status === 0 || r.status === 4, r.stderr);
  return r.stdout;
};

test("the handshake with every version, ping, the list and a call; no file before a call (AC25, AC27, AC28)", TIME, async () => {
  const h = setUp();
  const { version } = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));
  const s = start(h);
  for (const [asked, given] of [["2024-11-05"], ["2025-03-26"], ["2025-06-18"], ["2025-11-25"], ["1999-01-01", "2025-11-25"], [undefined, "2025-11-25"]]) {
    const { result } = await s.ask("initialize", { protocolVersion: asked, capabilities: {}, clientInfo: { name: "t", version: "0" } });
    assert.deepEqual(result, { protocolVersion: given ?? asked, capabilities: { tools: {} }, serverInfo: { name: "harnessify", version } });
  }
  s.send('{"jsonrpc":"2.0","method":"notifications/initialized"}\n');
  await alive(s);
  const listed = await s.ask("tools/list");
  const schema = (properties: object, required: string[]) => ({ type: "object", properties, required, additionalProperties: false });
  const more = { annotations: { readOnlyHint: true }, _meta: { "anthropic/alwaysLoad": true } };
  assert.deepEqual(listed.result, {
    tools: [
      { name: "find", description: "Find code in this project: ask in plain words, by name or \"what calls X\", get the exact current lines. Use it first, before Grep, Glob or Read. Not for a file whose path you know. Its last line says what was searched and which words of the question found no place: if the lines answer you, search no further; if a part is missing, ask once more with other words or search for that part yourself. It can miss places.", inputSchema: schema({ question: { type: "string" }, words: { type: "array", items: { type: "string" }, description: "up to 10 words or names that this code may use, if you know some" } }, ["question"]), ...more },
      { name: "get", description: "Lines again, by a key from find or path:10-40.", inputSchema: schema({ ref: { type: "string" }, around: { type: "integer", minimum: 0, maximum: 200, description: "more lines on both sides" } }, ["ref"]), ...more },
    ],
  });
  assert.ok(JSON.stringify(listed).length / 4 < 350);
  assert.doesNotMatch(JSON.stringify(listed), /scout/, "nothing tells the AI of a switch");
  assert.ok(!existsSync(join(state(h), "harnessify")));
  assert.match((await tool(s, "find", { question: "greet" })).text, /^find - path=2 [^]*app\.js:1-3 E[0-9a-f]{8}\n1\| export function greet/);
  assert.deepEqual(await s.close(), { code: 0, rest: [] });
});

test("what is not understood gets its code, and the server goes on (AC26)", TIME, async () => {
  const h = setUp();
  const s = start(h);
  const sent = async (line: string): Promise<Message> => {
    s.send(`${line}\n`);
    const m = await s.next();
    await alive(s);
    return m;
  };
  const refused = async (line: string, code: number, id?: unknown): Promise<void> => {
    const m = await sent(line);
    assert.deepEqual([m.error?.code, m.id, "id" in m], [code, id, id !== undefined], line);
  };
  await refused('{"jsonrpc":"2.0","id":0,"method":"server/discover"}', -32601, 0); // also the very first message
  await refused('{"jsonrpc":"2.0","id":"","method":"resources/list"}', -32601, "");
  await refused("{ no", -32700);
  await refused('[{"jsonrpc":"2.0","id":1,"method":"ping"}]', -32600);
  for (const line of ["null", "5", '"ping"']) await refused(line, -32600);
  await refused('{"id":7,"method":"ping"}', -32600, 7);
  await refused('{"jsonrpc":"2.0","id":"a","method":5}', -32600, "a");
  await refused('{"jsonrpc":"2.0","id":null,"method":"ping"}', -32600);
  await refused('{"jsonrpc":"2.0","id":{},"method":"ping"}', -32600);
  await refused('{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"grep"}}', -32602, 3);
  await refused('{"jsonrpc":"2.0","id":4,"method":"tools/call"}', -32602, 4);
  for (const line of ['{"jsonrpc":"2.0","method":"nothing/known"}', '{"jsonrpc":"2.0","method":"tools/call","params":{"name":"grep"}}', '{"jsonrpc":"2.0","id":9,"result":{}}', '{"jsonrpc":"2.0","id":9,"error":{}}', ""]) s.send(`${line}\n`);
  await alive(s);
  const bad: [string, unknown][] = [
    ["find", {}], ["find", { question: "  " }], ["find", { question: 5 }], ["find", { question: "greet", more: 1 }], ["find", []], ["find", { question: "x".repeat(2001) }],
    ...[-1, 201, 1.5, "40", null].map((around): [string, unknown] => ["get", { ref: "app.js:1-1", around }]),
    ["get", {}], ["get", { ref: "" }], ["get", { ref: "a:1-1", budget: 5 }],
  ];
  for (const [name, args] of bad) assert.equal((await tool(s, name, args)).isError, true, JSON.stringify(args));
  assert.ok(!existsSync(join(state(h), "harnessify")));
  for (const around of [0, 200]) assert.equal((await tool(s, "get", { ref: "app.js:1-1", around })).isError, false);
  for (const ref of ["E3", "Edeadbeef", "Q000000000000"]) assert.deepEqual(await tool(s, "get", { ref }), { text: "This key is not known here. Take one that find gave, or path:10-40.", isError: true });
  assert.deepEqual(await s.close(), { code: 0, rest: [] });
});

test("lines: two in one chunk, one in two that cut a character, CRLF, U+2028, a last line without an end (AC26, AC27)", TIME, async () => {
  const h = setUp();
  const s = start(h);
  const ping = (id: number): string => JSON.stringify({ jsonrpc: "2.0", id, method: "ping" });
  s.send(`${ping(1)}\r\n${ping(2)}\n`);
  assert.deepEqual([(await s.next()).id, (await s.next()).id], [1, 2]);
  const call = Buffer.from(`${JSON.stringify({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "find", arguments: { question: "what is qqz\u2028qqy\u2029 qqé€" } } })}\n`);
  assert.ok(call.includes(Buffer.from("\u2028")));
  const cut = call.indexOf(Buffer.from("€")) + 1;
  s.send(call.subarray(0, cut));
  await new Promise((done) => setTimeout(done, 500));
  s.send(call.subarray(cut));
  const m = await s.next();
  assert.equal(m.id, 3);
  assert.match(m.result.content[0].text, /in no indexed file: .*qqé/);
  s.send(ping(4));
  const { code, rest } = await s.close();
  assert.deepEqual([code, rest.map((r) => r.id)], [0, [4]]);
});

test("find and get give what hfy find and hfy get give, also after a change (AC28, AC29)", TIME, async () => {
  const h = setUp();
  const s = start(h);
  const plain = (text: string): string => text.replace(/more lines: .*/, "more lines");
  assert.equal(plain((await tool(s, "find", { question: "greet" })).text), plain(hfy(h, "find", "greet")));
  put(h.project, { "app.js": `${CODE["app.js"]}export const farewell = () => "zzqbye";\n` });
  const { text } = await tool(s, "find", { question: "farewell" });
  assert.ok(text.includes("zzqbye") && /more lines: get with a key/.test(text), text);
  assert.equal(plain(text), plain(hfy(h, "find", "farewell")));
  const id = /^app\.js:\S+ (E[0-9a-f]{8})$/m.exec(text)?.[1] as string;
  for (const ref of [id, "app.js:2-3", "nothing.js:1-1"]) assert.deepEqual(await tool(s, "get", { ref }), { text: hfy(h, "get", ref), isError: false });
  assert.equal((await tool(s, "get", { ref: "app.js:2-2", around: 1 })).text, hfy(h, "get", "app.js:2-2", "--around", "1"));
  put(h.project, { "app.js": "gone\n" });
  assert.match((await tool(s, "get", { ref: id })).text, /^STALE /);
  await s.close();
});

test("the project is --repo, else CLAUDE_PROJECT_DIR, else the working folder (AC30)", TIME, async () => {
  const h = setUp();
  const [flag, variable] = ["zzqflag", "zzqvariable"].map((word) => {
    const dir = tmp();
    put(dir, { "a.js": `const ${word} = 1;\n` });
    return dir;
  }) as [string, string];
  const env = { CLAUDE_PROJECT_DIR: variable };
  for (const [args, more, wanted] of [[["--repo", flag], env, "const zzqflag"], [[], env, "const zzqvariable"], [[], { CLAUDE_PROJECT_DIR: "" }, "export function greet"]] as const) {
    const s = start(h, args, h.project, more);
    assert.ok((await tool(s, "find", { question: "zzqflag zzqvariable greet" })).text.includes(wanted), wanted);
    await s.close();
  }
});

test("the home folder, the root of the disk and a missing folder get one sentence, and no index is made (AC30)", TIME, async () => {
  const h = home();
  const mine = h.env.HOME as string;
  const places: [string, RegExp][] = [[mine, /home folder.*--repo\.$/], [parse(mine).root, /root of a disk.*--repo\.$/], [join(h.dir, "nowhere"), /^There is no folder .*\.$/]];
  if (process.platform !== "win32") {
    symlinkSync(mine, join(h.dir, "way"));
    places.push([join(h.dir, "way"), /home folder/]);
  }
  for (const [place, wanted] of places) {
    const s = start(h, ["--repo", place]);
    assert.equal((await s.ask("tools/list")).result.tools.length, 2);
    for (const [name, args] of [["find", { question: "a" }], ["get", { ref: "a:1-1" }]] as const) {
      const r = await tool(s, name, args);
      assert.equal(r.isError, true);
      assert.match(r.text, wanted);
    }
    await s.close();
  }
  assert.ok(!existsSync(join(state(h), "harnessify")));
});

test("the index lies outside the project, is private, ignores HFY_DB and goes with remove --data (AC31)", TIME, async () => {
  const h = setUp();
  const names = (): string[] => readdirSync(h.project, { recursive: true }).map(String).filter((n) => !n.startsWith(".git")).sort();
  const before = names();
  const s = start(h, [], h.project, { HFY_DB: join(h.project, "mine.db") });
  assert.equal((await tool(s, "find", { question: "greet" })).isError, false);
  assert.deepEqual(names(), before);
  assert.ok(existsSync(index(h)), index(h));
  if (process.platform !== "win32") assert.equal(statSync(join(index(h), "..")).mode & 0o777, 0o700);
  const removed = launch(h, "hfy", "remove", "--data", "--yes"); // while the server is idle
  assert.equal(removed.status, 0, removed.stdout + removed.stderr);
  assert.ok(!existsSync(index(h)));
  assert.equal((await tool(s, "find", { question: "greet" })).isError, false);
  assert.ok(existsSync(index(h)));
  await s.close();
});

test("a refusal is whole where a folder has a dot and a space in its name (AC30)", TIME, async () => {
  const h = home();
  const mine = join(h.dir, "J. Smith");
  mkdirSync(mine);
  const env = { HOME: mine, USERPROFILE: mine };
  for (const [place, wanted] of [[mine, /J\. Smith is your home folder, .*--repo\.$/], [join(mine, "no. where"), /^There is no folder ".*no\. where"\.$/]] as const) {
    const s = start(h, ["--repo", place], h.project, env);
    const r = await tool(s, "find", { question: "a" });
    assert.equal(r.isError, true);
    assert.match(r.text, wanted);
    await s.close();
  }
  if (process.platform === "win32") return; // links need rights there
  const states = join(mine, "state");
  const file = join(states, "harnessify/index", `${short(h.project)}-${SCHEMA_VERSION}.db`);
  mkdirSync(join(file, ".."), { recursive: true });
  symlinkSync(join(h.dir, "elsewhere"), file);
  const s = start(h, [], h.project, { ...env, XDG_STATE_HOME: states });
  assert.equal((await tool(s, "find", { question: "a" })).text, `refused: the index path ${file} is a symlink (${file}).`);
  await s.close();
});

test("the index of another version of hfy is left to its server, which may still run, and goes a week after it was last written", TIME, async () => {
  const h = setUp();
  const folder = join(index(h), "..");
  const [old, other, foreign] = [`${short(h.project)}.db`, `${short(h.project)}-9999.db`, `${"0".repeat(16)}.db`];
  put(folder, { [old]: "old", [`${old}-wal`]: "x", [other]: "other", [foreign]: "another project" });
  const s = start(h);
  const ask = async (): Promise<string[]> => (assert.equal((await tool(s, "find", { question: "greet" })).isError, false), readdirSync(folder).filter((n) => !n.startsWith(basename(index(h)))).sort());
  assert.deepEqual(await ask(), [foreign, old, `${old}-wal`, other].sort());
  assert.equal(readFileSync(join(folder, old), "utf8"), "old");
  const long = new Date(Date.now() - 8 * 86_400_000);
  for (const n of [old, other, foreign]) utimesSync(join(folder, n), long, long);
  assert.deepEqual(await ask(), [foreign, old, `${old}-wal`].sort(), "a -wal of today: in use");
  utimesSync(join(folder, `${old}-wal`), long, long);
  assert.deepEqual(await ask(), [foreign]);
  await s.close();
});

test("a damaged index: one sentence that says what the person can do", TIME, async () => {
  const h = setUp();
  put(h.dir, { [`state/harnessify/index/${short(h.project)}-${SCHEMA_VERSION}.db`]: "this is no database, and it is long enough to be looked at".repeat(200) });
  const s = start(h);
  const r = await tool(s, "find", { question: "greet" });
  assert.equal(r.isError, true);
  assert.equal(r.text, `The search index is damaged. The person can delete the folder ${join(state(h), "harnessify/index")}; the index is built anew. Search yourself until then.`);
  await s.close();
});

test("an index path that is a link is refused in one sentence", { ...TIME, skip: process.platform === "win32" && "links need rights on Windows" }, async () => {
  const h = setUp();
  mkdirSync(join(index(h), ".."), { recursive: true });
  symlinkSync(join(h.dir, "elsewhere"), index(h));
  const s = start(h);
  const r = await tool(s, "find", { question: "greet" });
  assert.equal(r.isError, true);
  assert.match(r.text, /^refused: the index path .* symlink \(.*\)\.$/);
  assert.ok(!existsSync(join(h.dir, "elsewhere")));
  await s.close();
});

test("nothing outside the project and no tracked secret is shown (AC32, AC33)", TIME, async (t) => {
  const h = setUp();
  const outside = join(h.dir, "outside.txt");
  put(h.dir, { "outside.txt": "OUTSIDE77\n" });
  put(h.project, { ".env": "A=zzqenvword HIDDENENV77\n", "secrets.json": '{ "zzqjsonword": "HIDDENJSON77" }\n' });
  let links = true;
  try {
    symlinkSync(".env", join(h.project, "notes.md"));
    symlinkSync("secrets.json", join(h.project, "data.json"));
    symlinkSync(outside, join(h.project, "out.md"));
  } catch {
    links = false;
    t.diagnostic("no links allowed here: only the files themselves are checked");
  }
  git(h.project, "add", "-A", "-f");
  const s = start(h);
  const refs = ["../outside.txt:1-1", outside + ":1-1", ".env:1-1", "secrets.json:1-1", ...(links ? ["out.md:1-1", "notes.md:1-1", "data.json:1-1"] : [])];
  for (const ref of refs) assert.match((await tool(s, "get", { ref })).text, /^STALE [^\n]*\n$/, ref);
  for (const question of ["zzqenvword", "zzqjsonword", "what calls zzqenvword", "OUTSIDE77"]) {
    const { text } = await tool(s, "find", { question });
    assert.doesNotMatch(text, /HIDDEN|^\d+\| .*(?:zzq|OUTSIDE)/m, text);
  }
  await s.close();
});

test("git is found, whatever the case of the PATH variable: what it ignores is neither searched nor served, and the scout is found by its bare name", TIME, async () => {
  const h = wide(GOOD);
  put(h.project, { ".gitignore": "hidden.js\n", "hidden.js": "export const zzqhidden = 1;\n" });
  // node itself stands for the scout; its folder is put on the PATH, which Windows calls "Path"
  const old = Object.keys(h.env).find((k) => k.toLowerCase() === "path") as string;
  const value = `${dirname(process.execPath)}${delimiter}${h.env[old]}`;
  delete h.env[old];
  h.env[process.platform === "win32" ? "Path" : "PATH"] = value;
  put(h.env.XDG_CONFIG_HOME as string, { "hfy/config.json": JSON.stringify({ scout: { kind: "command", command: ["node", join(h.dir, "a scout.cjs")], price: { input: 1, output: 1 } } }) });
  assert.equal(launch(h, "hfy", "scout", "on", "--yes").status, 0);
  const s = start(h);
  assert.doesNotMatch((await tool(s, "find", { question: "zzqhidden" })).text, /^\d+\| /m);
  assert.match((await tool(s, "get", { ref: "hidden.js:1-1" })).text, /^STALE .*git ignores this file/);
  assert.match((await tool(s, "find", { question: WIDE })).text, /path=5 .*scout=used/);
  await s.close();
});

test("where nothing says which files are private, the answer says so", TIME, async () => {
  const h = home();
  put(h.project, { ...CODE, ".env": "A=1\n" });
  const s = start(h);
  assert.match((await tool(s, "find", { question: "greet" })).text, /\nWARNING: this folder is in no git repository, so nothing says which of its files are private\./);
  await s.close();
});

test("a ZIP with a .gitignore: both tools say that it does not count", TIME, async () => {
  const h = home();
  put(h.project, { ...CODE, ".gitignore": "x.js\n" });
  const s = start(h);
  for (const [name, args] of [["find", { question: "greet" }], ["get", { ref: "app.js:1-2" }]] as const) {
    const { text } = await tool(s, name, args);
    assert.equal(text.match(/^WARNING: this folder is in no git repository/gm)?.length, 1, `${name}: ${text}`);
  }
  await s.close();
});

test("an option that is not --repo DIR gets one sentence and exit 2", () => {
  const h = home();
  for (const args of [["--db", "x"], ["x"], ["--repo"], ["--repo", "a", "b"]]) {
    const r = launch(h, "hfy", "mcp", ...args);
    assert.deepEqual([r.status, r.stdout, r.stderr.trim().split("\n").length], [2, "", 1], args.join(" "));
  }
});

// ---- the scout, the time and what is left behind ----------------------------------------------------------------------------------------

const WIDE = "how is a session renewed before it runs out";
/** Enough code that a question in plain words is worth a scout, and a scout that is a program of ours. */
function wide(body: string, more: object = {}): Home & { calls: string } {
  const h = home();
  git(h.project, "init", "-q");
  for (let i = 0; i < 12; i++) put(h.project, { [`src/area ${i}/session${i}.js`]: `// session handling, part ${i}\nexport function renewSession${i}(session) {\n  // renewed before it runs out\n  return session.ttl - ${i};\n}\n` });
  const calls = join(h.dir, "calls.txt");
  put(h.dir, { "a scout.cjs": `const fs = require("fs"); fs.appendFileSync(${JSON.stringify(calls)}, process.pid + "\\n"); let prompt = ""; process.stdin.on("data", (b) => (prompt += b)).on("end", () => {\n${body}\n});\n` });
  put(h.env.XDG_CONFIG_HOME as string, { "hfy/config.json": JSON.stringify({ scout: { kind: "command", command: [process.execPath, join(h.dir, "a scout.cjs")], price: { input: 1, output: 1 }, ...more } }) });
  return { ...h, calls };
}
const GOOD = `if (!prompt.includes('{"picks": [{"piece": 3')) return console.log('{"names": []}');
const m = /^piece (\\d+): .*\\n(\\d+)\\|/m.exec(prompt); console.log(JSON.stringify({ picks: [{ piece: Number(m[1]), from: Number(m[2]), to: Number(m[2]) + 1, anchor: "session" }], none: false }));`;
const gone = async (pid: number): Promise<boolean> => {
  for (let i = 0; i < 50; i++) {
    try {
      process.kill(pid, 0);
    } catch {
      return true;
    }
    await new Promise((done) => setTimeout(done, 100));
  }
  return false;
};

test("a scout that fails says why in the server's answer too, without the key", TIME, async () => {
  const key = `sk-ant-${"Zq7Xw9".repeat(8)}`;
  const h = wide(`console.log(JSON.stringify({ type: "result", is_error: true, total_cost_usd: 0, api_error_status: 401, result: "Invalid API key · Fix external API key" })); process.exitCode = 1;`);
  assert.equal(launch(h, "hfy", "scout", "on", "--yes").status, 0);
  const s = start(h, [], h.project, { ANTHROPIC_API_KEY: key, ANTHROPIC_AUTH_TOKEN: "" });
  const { text, isError } = await tool(s, "find", { question: WIDE });
  assert.equal(isError, false);
  assert.match(text, /path=5 .*scout=failed\nscout: failed \(the key in ANTHROPIC_API_KEY of your environment, which goes before your sign-in, was refused; .*`unset ANTHROPIC_API_KEY` in a Unix shell\)\n/);
  assert.ok(!text.includes("Zq7Xw9"));
  await s.close();
});

test("the server asks git once where the project lies, and sees that a repository has come nearer", TIME, async () => {
  const h = wide(GOOD);
  const trace = join(h.dir, "trace");
  const inner = join(h.project, "area 3");
  put(h.project, { "area 3/inner.js": "export function innerOnly() {\n  return 3;\n}\n" });
  const s = start(h, ["--repo", inner], h.project, { GIT_TRACE: trace });
  const asks = async (question: string): Promise<{ text: string; places: number }> => {
    writeFileSync(trace, "");
    const { text } = await tool(s, "find", { question });
    return { text, places: readFileSync(trace, "utf8").match(/built-in: git rev-parse/g)?.length ?? 0 };
  };
  const one = await asks("renewSession3");
  assert.deepEqual([one.places, /renewSession3/.test(one.text)], [1, true]);
  assert.equal((await asks("renewSession4")).places, 0);
  git(inner, "init", "-q");
  const two = await asks("renewSession5");
  assert.ok(two.places > 0 && !/area 5/.test(two.text), two.text);
  await s.close();
});

test("find takes words of the asker as an optional field; what is wrong in them is left out, and no answer is refused for it", TIME, async () => {
  const h = setUp();
  put(h.project, { "lease.js": "export function prolongLease(ticket) {\n  ticket.deadline += 5;\n  return ticket;\n}\n" });
  const s = start(h);
  const question = "how is a session renewed before it runs out";
  const plain = await tool(s, "find", { question });
  assert.doesNotMatch(plain.text, /prolongLease/);
  const { text, isError } = await tool(s, "find", { question, words: ["deadline", "prolongLease", 7, null, "x".repeat(400), "blorp"] });
  assert.equal(isError, false);
  assert.match(text, /lease\.js:1-4 [^]*\nmore lines: get with a key\nsearched \d+ files for: session, renewed, runs, out; given: deadline, prolongLease\. [^\n]*\n$/);
  for (const words of [7, {}, null, [], [[]], ["blorp"], "blorp"]) {
    const r = await tool(s, "find", { question, words });
    assert.equal(r.isError, false);
    assert.equal(r.text.trimEnd().split("\n").at(-1), plain.text.trimEnd().split("\n").at(-1), JSON.stringify(words));
  }
  assert.ok((await tool(s, "get", { ref: "lease.js:1-2", words: ["a"] })).isError);
  await s.close();
});

test("the server keeps one program open for a question, says where the time went, and leaves nothing running", TIME, async () => {
  const h = wide("");
  const { calls } = h;
  const file = join(h.dir, "claude.cjs");
  writeFileSync(file, `const fs = require("fs"); fs.appendFileSync(${JSON.stringify(calls)}, process.pid + "\\n"); let n = 0, all = "";
const answer = (prompt) => { const say = console.log; const console_ = { log: (t) => say(JSON.stringify({ type: "result", result: t, total_cost_usd: ++n / 100, duration_api_ms: 40 * n, usage: { output_tokens: 90, output_tokens_details: { thinking_tokens: 0 } } })) }; ((console) => { ${GOOD} })(console_); };
process.stdin.on("data", (b) => { all += b; let i; while ((i = all.indexOf("\\n")) >= 0) { const l = all.slice(0, i); all = all.slice(i + 1); answer(JSON.parse(l).message.content); } });`);
  put(h.env.XDG_CONFIG_HOME as string, { "hfy/config.json": JSON.stringify({ scout: { command: [process.execPath, file, ...config("/none").command.slice(1)], price: { input: 0, output: 0 } } }) });
  const off = start(h);
  assert.doesNotMatch((await tool(off, "find", { question: WIDE })).text, /^time: /m, "plain code alone is as before");
  await off.close();
  assert.equal(launch(h, "hfy", "scout", "on", "--yes").status, 0);
  const s = start(h);
  for (const q of [WIDE, `${WIDE} later`]) assert.match((await tool(s, "find", { question: q })).text, /path=5 .*scout=used\n[^]*\ntime: [\d.]+ s in all; plain code [\d.]+ s; scout [\d.]+ s, calls: 2: [^\n]*, 0 of them thinking\)\nsearched [^\n]*\n$/);
  await s.close();
  const pids = readFileSync(calls, "utf8").trim().split("\n").map(Number);
  assert.equal(pids.length, 2, "one start for a question, not two");
  for (const pid of pids) assert.ok(await gone(pid), `${pid}`);
});

test("that the index is being built is said to the person on the command line, and nothing of it to an AI", TIME, async () => {
  const long = { NODE_OPTIONS: "--import data:text/javascript,const%20now=performance.now.bind(performance);performance.now=()=>now()*1000" };
  const h = wide("");
  h.env.NODE_OPTIONS = long.NODE_OPTIONS;
  assert.match(launch(h, "hfy", "find", WIDE).stderr, /^hfy: building the index of this project/);
  delete h.env.NODE_OPTIONS;
  let errors = "";
  const child = spawn(process.execPath, [join(ROOT, "bin/hfy.mjs"), "mcp"], { cwd: h.project, env: { ...h.env, ...long }, timeout: 100_000 });
  child.stderr.on("data", (b) => (errors += b));
  let out = "";
  const answered = new Promise<void>((done) => child.stdout.on("data", (b) => (out += b).includes("\n") && done()));
  child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "find", arguments: { question: WIDE } } })}\n`);
  await answered;
  child.stdin.end();
  await new Promise((done) => child.on("close", done));
  assert.match(out, /searched \d+ files/);
  assert.doesNotMatch(out + errors, /building the index|renewing the index|looking through/);
});

test("the scout is asked only after the person switched it on; without it plain code answers and says so in one line", TIME, async () => {
  const h = wide(GOOD);
  const s = start(h);
  const { text, isError } = await tool(s, "find", { question: WIDE });
  assert.equal(isError, false);
  assert.match(text, /^find - path=4 .* scout=off\nscout: off \(not switched on in this folder; plain code searched alone\)\n\n[^]*\d+\| export function renewSession/);
  assert.doesNotMatch(text, /hfy scout|the person can/, "no hint how to switch it on");
  assert.ok(!existsSync(h.calls));
  assert.equal(launch(h, "hfy", "scout", "on", "--yes").status, 0);
  const two = await tool(s, "find", { question: WIDE });
  assert.match(two.text, /^find Q[0-9a-f]{12} path=5 ranges=1 shown=1 scout=used\n/);
  assert.equal(readFileSync(h.calls, "utf8").trim().split("\n").length, 2);
  assert.match((await tool(s, "find", { question: WIDE })).text, /path=1 .*scout=none/);
  assert.equal(launch(h, "hfy", "scout", "off").status, 0);
  assert.match((await tool(s, "find", { question: `${WIDE} again` })).text, /path=4 .*scout=off/);
  assert.equal(readFileSync(h.calls, "utf8").trim().split("\n").length, 2);
  await s.close();
});

test("whatever keeps the scout from being asked: plain code answers, and no command stands in the answer", TIME, async () => {
  const h = wide(GOOD, { dailyCap: 0 });
  const s = start(h);
  const says = async (why: RegExp): Promise<void> => {
    const { text, isError } = await tool(s, "find", { question: WIDE });
    assert.equal(isError, false, text);
    assert.match(text, why);
    assert.match(text, /\d+\| export function renewSession/);
    assert.doesNotMatch(text, /hfy scout|scout on|the person can/);
  };
  assert.equal(launch(h, "hfy", "scout", "on", "--yes").status, 0);
  await says(/scout: off \(the day's limit of \$0 is reached; plain/);
  const file = join(h.env.XDG_CONFIG_HOME as string, "hfy/config.json");
  writeFileSync(file, "{ no");
  await says(/scout: off \(its settings can not be read; plain/);
  writeFileSync(file, JSON.stringify({ scout: { kind: "command", command: ["another"], price: { input: 1, output: 1 } } }));
  await says(/scout: off \(the person has not agreed to where it sends code now; plain/);
  const kept = join(state(h), "hfy");
  for (const f of readdirSync(kept, { recursive: true }).map(String).filter((n) => /on-[0-9a-f]+\.json$/.test(n))) writeFileSync(join(kept, f), "{ no");
  await says(/scout: off \(its record is gone or damaged; plain/);
  assert.ok(!existsSync(h.calls));
  await s.close();
});

test("the handshake and a ping are answered while a call works; what takes too long is said in plain words; nothing is left running", TIME, async () => {
  const h = wide("setTimeout(() => {}, 60_000);", { timeout: 40 });
  assert.equal(launch(h, "hfy", "scout", "on", "--yes").status, 0);
  for (const end of ["close", ...(process.platform === "win32" ? [] : ["SIGINT", "SIGTERM"])]) {
    const s = start(h);
    s.send(`${JSON.stringify({ jsonrpc: "2.0", id: 77, method: "tools/call", params: { name: "find", arguments: { question: WIDE } } })}\n`);
    const from = Date.now();
    s.send('{"jsonrpc":"2.0","id":78,"method":"initialize","params":{"protocolVersion":"2025-06-18"}}\n');
    assert.equal((await s.next()).id, 78, "the handshake does not wait for the search");
    assert.ok(Date.now() - from < 5000);
    const before = existsSync(h.calls) ? readFileSync(h.calls, "utf8").length : 0;
    while (!existsSync(h.calls) || readFileSync(h.calls, "utf8").length === before) await new Promise((done) => setTimeout(done, 50));
    const scout = Number(readFileSync(h.calls, "utf8").trim().split("\n").pop());
    if (end === "close") assert.deepEqual(await s.close(), { code: 0, rest: [] });
    else s.kill(end as NodeJS.Signals);
    assert.ok(await gone(s.pid), `${end}: the server is gone`);
    assert.ok(await gone(scout), `${end}: the scout is gone`);
  }
});

test("a call ends within the limit: the scout is given up in time, and an index that is not ready is said in one sentence", TIME, async () => {
  const h = wide("setTimeout(() => {}, 60_000);", { timeout: 40 });
  assert.equal(launch(h, "hfy", "scout", "on", "--yes").status, 0);
  const within = (longest: number): Server => start(h, [], h.project, {}, ["--no-warnings", "--input-type=module", "-e", `const { serve } = await import(${JSON.stringify(new URL("./server.ts", import.meta.url).href)}); await serve(undefined, ${longest}); process.exit();`]);
  const hasty = within(1);
  assert.deepEqual(await tool(hasty, "find", { question: WIDE }), { text: "The index of this project is not ready yet; a large project takes a while the first time. It goes on in the background: ask again in a minute, and search yourself until then.", isError: true });
  await alive(hasty);
  await hasty.close();
  const s = within(9000);
  const from = Date.now();
  const { text, isError } = await tool(s, "find", { question: WIDE });
  assert.ok(Date.now() - from < 9000);
  assert.equal(isError, false, text);
  assert.match(text, /path=5 .*scout=failed\nscout: failed \(no answer within \d+ s\)[^]*\d+\| export function renewSession/);
  await s.close();
});

test("a folder below the project: the answer says where its paths begin; a home that is a repository is not searched whole", TIME, async () => {
  const h = setUp();
  put(h.project, { "deep/b.js": "export const zzqdeep = 1;\n" });
  const s = start(h, ["--repo", join(h.project, "deep")]);
  const { text } = await tool(s, "find", { question: "zzqdeep" });
  assert.ok(text.includes(`paths begin at ${h.project}\n`) && text.includes("deep/b.js:1-"), text);
  await s.close();
  const mine = h.env.HOME as string;
  git(mine, "init", "-q");
  put(mine, { "private.js": "export const zzqprivate = 1;\n", "work/a.js": "export const zzqwork = 1;\n" });
  const w = start(h, ["--repo", join(mine, "work")]);
  assert.ok((await tool(w, "find", { question: "zzqwork" })).text.includes("\na.js:1-"));
  assert.doesNotMatch((await tool(w, "find", { question: "zzqprivate" })).text, /^\d+\| /m);
  await w.close();
});
