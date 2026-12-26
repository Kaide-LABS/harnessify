// `hfy mcp` as other AI tools meet it: a real child process, started by the launcher, with a home of its own.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, symlinkSync } from "node:fs";
import { join, parse } from "node:path";
import { short } from "../hash.ts";
import { ROOT, git, put, tmp } from "../limit/testkit.ts";
import { home, launch } from "../setup/testkit.ts";
import type { Home } from "../setup/testkit.ts";

const TIME = { timeout: 120_000 };
type Message = Record<string, any>;
interface Server { send(raw: string | Buffer): void; next(): Promise<Message>; ask(method: string, params?: object): Promise<Message>; close(): Promise<{ code: number | null; rest: Message[] }> }

/** Every line of stdout has to be a JSON-RPC 2.0 message. */
function start(h: Home, args: readonly string[] = [], cwd = h.project, env: NodeJS.ProcessEnv = {}): Server {
  const child = spawn(process.execPath, [join(ROOT, "bin/hfy.mjs"), "mcp", ...args], { cwd, env: { ...h.env, ...env }, timeout: 100_000 });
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
const index = (h: Home, project = h.project): string => join(state(h), "harnessify/index", `${short(project)}.db`);
/** What `hfy` prints for the project, with an index of its own outside it. */
const hfy = (h: Home, ...args: string[]): string => {
  const r = launch(h, "hfy", ...args, "--db", join(h.dir, "cli.db"));
  assert.ok(r.status === 0 || r.status === 3, r.stderr);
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
  const word = (description: string) => ({ type: "string", description });
  const schema = (properties: object, required: string[]) => ({ type: "object", properties, required, additionalProperties: false });
  const annotations = { readOnlyHint: true };
  assert.deepEqual(listed.result, {
    tools: [
      { name: "search", description: "Search this project and get the exact current lines that fit, each piece with an evidence id.", inputSchema: schema({ query: word("A question, or words and names from the code"), budget: { type: "integer", minimum: 1, maximum: 16000, description: "Most tokens in the answer; 4000 if left out" } }, ["query"]), annotations },
      { name: "fetch", description: "Get the exact current lines of an evidence id from search, or of a path with a line range.", inputSchema: schema({ ref: word("E1a2b3c4d or path:10-40") }, ["ref"]), annotations },
    ],
  });
  assert.equal(JSON.stringify(listed.result).length, 794);
  assert.ok(JSON.stringify(listed).length / 4 < 350);
  assert.ok(!existsSync(join(state(h), "harnessify")));
  assert.match((await tool(s, "search", { query: "greet" })).text, /# hfy evidence pack/);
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
    ["search", {}], ["search", { query: "  " }], ["search", { query: 5 }], ["search", { query: "greet", more: 1 }], ["search", []],
    ...[0, 16001, 1.5, "4000", null].map((budget): [string, unknown] => ["search", { query: "greet", budget }]),
    ["fetch", {}], ["fetch", { ref: "" }], ["fetch", { ref: "a:1-1", budget: 5 }],
  ];
  for (const [name, args] of bad) assert.equal((await tool(s, name, args)).isError, true, JSON.stringify(args));
  assert.ok(!existsSync(join(state(h), "harnessify")));
  for (const budget of [1, 16000]) assert.equal((await tool(s, "search", { query: "greet", budget })).isError, false);
  assert.match((await tool(s, "fetch", { ref: "E3" })).text, /is a position, not an id/);
  assert.deepEqual(await s.close(), { code: 0, rest: [] });
});

test("lines: two in one chunk, one in two that cut a character, CRLF, U+2028, a last line without an end (AC26, AC27)", TIME, async () => {
  const h = setUp();
  const s = start(h);
  const ping = (id: number): string => JSON.stringify({ jsonrpc: "2.0", id, method: "ping" });
  s.send(`${ping(1)}\r\n${ping(2)}\n`);
  assert.deepEqual([(await s.next()).id, (await s.next()).id], [1, 2]);
  const call = Buffer.from(`${JSON.stringify({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "search", arguments: { query: "greet\u2028hello\u2029 é€" } } })}\n`);
  assert.ok(call.includes(Buffer.from("\u2028")));
  const cut = call.indexOf(Buffer.from("€")) + 1;
  s.send(call.subarray(0, cut));
  await new Promise((done) => setTimeout(done, 500));
  s.send(call.subarray(cut));
  const m = await s.next();
  assert.equal(m.id, 3);
  assert.ok(m.result.content[0].text.includes("greet\u2028hello\u2029 é€"));
  s.send(ping(4));
  const { code, rest } = await s.close();
  assert.deepEqual([code, rest.map((r) => r.id)], [0, [4]]);
});

test("search and fetch give what hfy pack and hfy fetch give, also after a change (AC28, AC29)", TIME, async () => {
  const h = setUp();
  const s = start(h);
  for (const [args, budget] of [[{ query: "greet" }, "4000"], [{ query: "greet", budget: 200 }, "200"]] as const)
    assert.deepEqual(await tool(s, "search", args), { text: hfy(h, "pack", "greet", "--budget", budget), isError: false });
  put(h.project, { "app.js": `${CODE["app.js"]}export const farewell = () => "zzqbye";\n` });
  const { text } = await tool(s, "search", { query: "farewell" });
  assert.ok(text.includes("zzqbye"), text);
  assert.equal(text, hfy(h, "pack", "farewell", "--budget", "4000"));
  const id = /^## (E[0-9a-f]{8}) /m.exec(text)?.[1] as string;
  for (const ref of [id, "app.js:2-3", "nothing.js:1-1"]) assert.deepEqual(await tool(s, "fetch", { ref }), { text: hfy(h, "fetch", ref), isError: false });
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
    assert.ok((await tool(s, "search", { query: "zzqflag zzqvariable greet" })).text.includes(wanted), wanted);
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
    for (const [name, args] of [["search", { query: "a" }], ["fetch", { ref: "a:1-1" }]] as const) {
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
  assert.equal((await tool(s, "search", { query: "greet" })).isError, false);
  assert.deepEqual(names(), before);
  assert.ok(existsSync(index(h)), index(h));
  if (process.platform !== "win32") assert.equal(statSync(join(index(h), "..")).mode & 0o777, 0o700);
  const removed = launch(h, "hfy", "remove", "--data", "--yes"); // while the server is idle
  assert.equal(removed.status, 0, removed.stdout + removed.stderr);
  assert.ok(!existsSync(index(h)));
  assert.equal((await tool(s, "search", { query: "greet" })).isError, false);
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
    const r = await tool(s, "search", { query: "a" });
    assert.equal(r.isError, true);
    assert.match(r.text, wanted);
    await s.close();
  }
  if (process.platform === "win32") return; // links need rights there
  const states = join(mine, "state");
  const file = join(states, "harnessify/index", `${short(h.project)}.db`);
  mkdirSync(join(file, ".."), { recursive: true });
  symlinkSync(join(h.dir, "elsewhere"), file);
  const s = start(h, [], h.project, { ...env, XDG_STATE_HOME: states });
  assert.equal((await tool(s, "search", { query: "a" })).text, `refused: the index path ${file} is a symlink (${file}).`);
  await s.close();
});

test("an index path that is a link is refused in one sentence", { ...TIME, skip: process.platform === "win32" && "links need rights on Windows" }, async () => {
  const h = setUp();
  mkdirSync(join(index(h), ".."), { recursive: true });
  symlinkSync(join(h.dir, "elsewhere"), index(h));
  const s = start(h);
  const r = await tool(s, "search", { query: "greet" });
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
  for (const ref of refs) assert.match((await tool(s, "fetch", { ref })).text, /^STALE [^\n]*\n\(no text served\) [^\n]*\n$/, ref);
  for (const query of ["zzqenvword", "zzqjsonword", "what calls zzqenvword", "OUTSIDE77"]) {
    const { text } = await tool(s, "search", { query });
    assert.doesNotMatch(text, /HIDDEN|^\d+\| .*(?:zzq|OUTSIDE)/m, text);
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
