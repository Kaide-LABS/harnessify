// The scout's back ends and the switch: what is sent, to whom, how much it may cost, and what a bad scout can do (SPEC 5.5, 5.7, 10.4 to 10.7).
import { test } from "node:test";
import assert from "node:assert/strict";
import { chmodSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, symlinkSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { back, config, destination } from "./back.ts";
import type { Config } from "./back.ts";
import { GOOD, WIDE, bench, configure, honest, program, project } from "./findkit.ts";
import { HFY, NODE, leader } from "./texts.ts";
import { kindOf, outgoing, typed } from "./redact.ts";
import { desk } from "./testkit.ts";

type Desk = ReturnType<typeof desk>;
const open = (body = GOOD, more: object = {}, files = project()): Desk => {
  const d = desk(files);
  program(d, body, more);
  const r = d.hfy("scout", "on", "--yes");
  assert.equal(r.status, 0, r.stderr);
  return d;
};

test("the whole way, in folders with blanks: off, on, find, find again, get, off", () => {
  const d = desk(project());
  program(d, `require("fs").writeFileSync(${JSON.stringify(join(d.base, "asked"))}, "");${GOOD}`);
  assert.match(d.hfy("find", WIDE).stdout, /^find - path=4 [^\n]*scout=off\nscout: off \(not switched on/);
  assert.ok(!existsSync(join(d.base, "asked")), "X-11: nothing is started before the person switches it on");
  const on = d.hfy("scout", "on", "--yes");
  assert.match(on.stdout, /It sends the question, names and pieces of this project's code[^]*to: the program `[^`]*a scout\.cjs[^]*At most \$1 a day/);
  const one = d.hfy("find", WIDE);
  assert.match(one.stdout, /^find Q[0-9a-f]{12} path=5 ranges=1 shown=1 scout=used\n\nsrc\/area3\/session3\.js:\d+-\d+ E[0-9a-f]{8}\n\d+\| /, one.stdout + one.stderr);
  assert.match(one.stdout, /\nsearched \d+ files for: session, renewed, runs, out; guessed: renewSession3\. The cheap model read \d+ pieces of \d+ files\. The lines are current; other places may exist\.\n$/);
  assert.doesNotMatch(one.stdout, /SCOUT/);
  const key = /Q[0-9a-f]{12}/.exec(one.stdout)![0];
  const eid = /E[0-9a-f]{8}/.exec(one.stdout)![0];
  assert.match(d.hfy("find", `${WIDE}?`).stdout, new RegExp(`^find ${key} path=1 .*scout=none`));
  assert.match(d.hfy("get", key).stdout, new RegExp(`^OK src/area3/session3\\.js:\\d+-\\d+ ${eid}\\n`));
  assert.match(d.hfy("scout", "get", key).stdout, new RegExp(`OK ${eid}`), "one store");
  assert.match(d.hfy("get", eid.toLowerCase(), "--around", "200").stdout, /session3\.js:1-1\d /);
  const j = JSON.parse(d.hfy("find", WIDE, "--json").stdout);
  assert.deepEqual([j.key, j.path, j.ranges[0].key], [key, 1, eid]);
  d.put({ "src/area3/session3.js": "changed\n" });
  const stale = d.hfy("get", eid);
  assert.deepEqual([stale.status, /\d\| /.test(stale.stdout)], [4, false]);
  assert.match(stale.stdout, /^STALE E/);
  assert.equal(d.hfy("get", "E00000000").status, 1);
  assert.equal(d.hfy("find").status, 1);
  assert.equal(d.hfy("find", "x", "--budget", "100").status, 1);
  assert.equal(d.hfy("find", "x", "--nonsense").status, 1);
  assert.match(d.hfy("scout", "status").stdout, /hfy find may send code to: the program/);
  d.hfy("scout", "off");
  assert.match(d.hfy("find", `${WIDE} later`).stdout, /scout=off/);
});

test("S-5: a scout that hangs, fails, floods or answers rubbish ends in today's search, in time", async () => {
  const bodies: [string, RegExp][] = [
    ["setInterval(() => {}, 1000); require('child_process').spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'inherit' });", /no answer within 2 s/],
    ["process.exit(3);", /ended with code 3/],
    ["process.stdout.write('SCOUT-WORDS '.repeat(400000));", /the answer is too long/],
    ["console.log('SCOUT-WORDS I cannot help with that');", /no usable answer/],
    ["console.log(JSON.stringify({ result: 'SCOUT-WORDS not logged in', is_error: true }));", /the scout.s program is not signed in/],
    ["console.log('{\"names\": [], \"picks\": [{\"piece\": 900}]}');", /no valid range/],
  ];
  await Promise.all(bodies.map(async ([body, why]) => {
    const d = open(body, { timeout: 2 });
    d.hfy("update");
    const t = Date.now();
    const r = await d.later("find", WIDE);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /path=5 .*scout=failed/);
    assert.match(r.stdout, why);
    assert.match(r.stdout, /^\d+\| /m, "the candidates are printed");
    // of a program that says it failed, the reason is told (why.test.ts); of its answers nothing
    assert.doesNotMatch(r.stdout + r.stderr, /SCOUT|logged/);
    assert.ok(Date.now() - t < (process.platform === "linux" ? 8000 : 20_000), `${Date.now() - t}`);
  }));
});

test("the program gets an empty folder and no mark of a running session; one in the project is never started", async () => {
  const d = open(`const fs = require("fs"); fs.appendFileSync(${JSON.stringify("LOG")}.replace("LOG", process.env.OUT), JSON.stringify([fs.readdirSync("."), process.env.CLAUDECODE ?? null, process.cwd()]) + "\\n");${GOOD}`);
  const out = join(d.base, "log");
  Object.assign(d.env, { CLAUDECODE: "1", OUT: out });
  assert.match(d.hfy("find", WIDE).stdout, /scout=used/);
  const seen = readFileSync(out, "utf8").trim().split("\n").map((l) => JSON.parse(l));
  assert.equal(seen.length, 2);
  for (const [files, mark, cwd] of seen) {
    assert.deepEqual([files, mark], [[], null]);
    assert.ok(!existsSync(cwd), "and the folder is gone afterwards");
  }
  d.put({ "bin/scout": "#!/bin/sh\ntouch started\n" });
  const inside = { ...config(join(d.base, "none")), command: [join(d.dir, "bin/scout")] };
  await assert.rejects(back(inside, d.dir)("x", 1000), /not found on the PATH outside the project/);
  await assert.rejects(back({ ...inside, command: ["bin/scout"] }, d.dir)("x", 1000), /not found/);
});

test("X-7: no secret of the common forms is in a prompt, X-6: no code and no secret of a question in the layer", async () => {
  const run = (n: number): string => Array.from({ length: n }, (_, i) => "aB3dE5fG7hJ9kL1m"[(i * 7) % 16]).join("");
  const secrets = [`sk-ant-${run(40)}`, `ghp_${run(36)}`, "AKIAIOSFODNN7EXAMPLE", `AIza${run(35)}`, `xoxb-${run(24)}`, `glpat-${run(20)}`, `sk_live_${run(24)}`, "correcthorsebattery", run(44), "0123456789abcdef0123456789abcdef"];
  const lines = [`const a = "${secrets[0]}";`, `const b = '${secrets[1]}';`, `id: ${secrets[2]}`, `x("${secrets[3]}")`, `y("${secrets[4]}")`, `z("${secrets[5]}")`, `w("${secrets[6]}")`, `password: "${secrets[7]}"`, `const blob = "${secrets[8]}";`, `const hex = "${secrets[9]}";`];
  const key = ["-----BEGIN RSA PRIVATE KEY-----", ...Array.from({ length: 5 }, (_, i) => `${i}${run(63)}`), "c2hvcnRsYXN0==", "-----END RSA PRIVATE KEY-----"];
  const files: Record<string, string> = {};
  for (let f = 0; f < 5; f++) files[`src/auth${f}.js`] = `// session renewed before it runs out\n${lines.slice(f * 2, f * 2 + 2).join("\n")}\n${f === 4 ? `const pem = \`${key.join("\n")}\`;\n` : ""}export function renewSessionKey${f}(session) {\n  return session;\n}\n`;
  const b = bench(project(files));
  for (let i = 0; i < 3; i++) await b.go(`${WIDE} with password=hunter2hunter2 ${"key token secret".split(" ")[i]}`, honest());
  const sent = b.calls.join("\n");
  assert.ok(/auth\d\.js/.test(sent) && sent.includes("[removed"));
  for (const s of [...secrets, ...key.slice(1, 7), "hunter2"]) assert.ok(!sent.includes(s), s);
  const kept = JSON.stringify([b.db!.prepare("SELECT * FROM finding").all(), b.db!.prepare("SELECT * FROM evidence").all()]);
  assert.doesNotMatch(kept, /hunter2|return session/);
});

test("X-8: a wrong setting is named and nothing runs", () => {
  const d = open();
  const bad: [unknown, string][] = [
    [{ kind: "magic" }, "scout.kind"], [{ kind: 3 }, "scout.kind"], [{ comand: ["x"] }, "scout.comand"], [{ command: "claude -p" }, "scout.command"], [{ command: [] }, "scout.command"], [{ command: ["x", 1], price: { input: 0, output: 0 } }, "scout.command"],
    [{ command: ["x"] }, "scout.price"], [{ timeout: "20" }, "scout.timeout"], [{ timeout: 0 }, "scout.timeout"], [{ timeout: 900 }, "scout.timeout"], [{ dailyCap: "1" }, "scout.dailyCap"], [{ dailyCap: -1 }, "scout.dailyCap"], [{ price: { input: 1 } }, "scout.price.output"], [{ price: { input: 1, output: "2" } }, "scout.price.output"], [{ price: 3 }, "scout.price"], [{ price: { input: 1, output: 1, cache: 1 } }, "scout.price.cache"],
    [{ kind: "anthropic", command: ["x"] }, "scout.command"], [{ kind: "anthropic", keyEnv: "sk-ant-abc" }, "scout.keyEnv"], [{ kind: "anthropic", model: "claude-opus-5-6" }, "scout.price"], [{ model: "haiku" }, "scout.model"],
    [{ kind: "openai-compatible" }, "scout.model"], [{ kind: "openai-compatible", model: "m" }, "scout.baseUrl"], [{ kind: "openai-compatible", model: "m", baseUrl: "http://example.com/v1" }, "scout.baseUrl"], [{ kind: "openai-compatible", model: "m", baseUrl: "https://a:b@example.com/v1" }, "scout.baseUrl"], [{ kind: "openai-compatible", model: "m", baseUrl: "https://example.com/v1" }, "scout.price"],
    [[], "scout"], [null, "file"], ['{"scouts": {}}', "scouts"], ["[1]", "the file"], ['{"scout": {"timeout": null}}', "scout.timeout"],
  ];
  const file = join(d.home, ".config/hfy/config.json");
  for (const [scout, key] of bad) {
    if (scout === null) d.put({ "../my home/.config/hfy/config.json": "{" });
    else configure(d, scout);
    assert.throws(() => config(file), (e: Error) => key === "file" || e.message.includes(`\`${key}\``), `${JSON.stringify(scout)} ${key}`);
  }
  const r = d.hfy("find", WIDE);
  assert.deepEqual([r.status, r.stdout], [2, ""]);
  assert.equal(d.hfy("scout", "on", "--yes").status, 2);
});

test("another place to send code to needs a new yes", () => {
  const d = open();
  program(d, GOOD, { command: [process.execPath, join(d.base, "a scout.cjs"), "--other"] });
  assert.match(d.hfy("find", WIDE).stdout, /scout: off \(the person has not agreed/);
  assert.match(d.hfy("scout", "status").stdout, /WARNING: config\.json now names another place/);
  d.hfy("scout", "on", "--yes");
  assert.match(d.hfy("find", WIDE).stdout, /scout=used/);
});

test("X-9: the day's money ends, whatever the scout does and however many ask at once", async () => {
  // 4000 tokens of answer at 5 dollars a million: 0.02 a call
  const d = open("process.exit(1);", { price: { input: 0, output: 5 }, dailyCap: 0.1 });
  d.hfy("update");
  const all = (await Promise.all(Array.from({ length: 9 }, (_, i) => d.later("find", `${WIDE} no ${i}`)))).map((r) => (assert.equal(r.status, 0, r.stderr), r.stdout));
  assert.equal(all.filter((t) => t.includes("ended with code 1")).length, 5, all.map((t) => t.split("\n")[1]).join("\n"));
  assert.match(d.hfy("find", WIDE).stdout, /scout=off\nscout: off \(the day's limit of \$0\.1 is reached\)/);
  assert.match(d.hfy("scout", "status").stdout, /spent today on those questions: \$0\.1000/);
});

test("two at once with the same question both answer, and the layer stays whole", async () => {
  const d = open();
  const all = await Promise.all(Array.from({ length: 6 }, (_, i) => d.later("find", i < 3 ? WIDE : `${WIDE} ${i}`)));
  for (const r of all) assert.match(r.stdout, /path=[15] ranges=1 shown=1/, r.stdout + r.stderr);
  assert.match(d.hfy("find", WIDE).stdout, /path=1/);
});

test("a layer that is damaged is put aside and find still answers", () => {
  const d = open();
  const dir = join(d.home, "state/hfy", readdirSync(join(d.home, "state/hfy"))[0] as string);
  d.hfy("find", WIDE);
  for (const f of readdirSync(dir).filter((f) => f.startsWith("layer.db"))) d.put({ [`../my home/state/hfy/${dir.split(/[\\/]/).at(-1)}/${f}`]: f === "layer.db" ? "rubbish ".repeat(999) : "" });
  const r = d.hfy("find", WIDE);
  assert.deepEqual([r.status, /could not be read/.test(r.stderr)], [0, true], r.stderr);
  assert.match(r.stdout, /path=5 .*scout=used/);
});

test("the two kinds over HTTP send the prompt and read the answer; an error is told in hfy's own words", async (t) => {
  let reply: [number, string] = [200, ""];
  const got: { url: string; headers: any; body: any }[] = [];
  const server = createServer((q, a) => {
    let body = "";
    q.on("data", (b) => (body += b)).on("end", () => (got.push({ url: q.url ?? "", headers: q.headers, body: JSON.parse(body) }), reply[0] === 0 ? undefined : a.writeHead(reply[0], { location: "http://example.com/" }).end(reply[1])));
  });
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
  t.after(() => (server.closeAllConnections(), server.close()));
  process.env.HFY_TEST_KEY = "the-key";
  const c: Config = { ...config("/none"), kind: "openai-compatible", model: "m", keyEnv: "HFY_TEST_KEY", baseUrl: `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1`, price: { input: 1, output: 2 } };
  const ask = back(c, "/");
  reply = [200, JSON.stringify({ choices: [{ message: { content: "hello" } }], usage: { prompt_tokens: 1e6, completion_tokens: 1e6 } })];
  assert.deepEqual(await ask("PROMPT", 5000), { text: "hello", usd: 3 });
  assert.deepEqual([got[0]!.url, got[0]!.headers.authorization, got[0]!.body.messages[0].content, "tools" in got[0]!.body], ["/v1/chat/completions", "Bearer the-key", "PROMPT", false]);
  assert.doesNotMatch(destination(c), /the-key/);
  for (const [r, why] of [[[401, "SCOUT"], /^the provider answered with HTTP 401$/], [[200, "SCOUT"], /^the provider did not answer in JSON$/], [[302, ""], /^the provider can not be reached$/], [[0, ""], /^no answer within 1 s$/], [[200, "x".repeat(2 << 20)], /too long/]] as [[number, string], RegExp][]) {
    reply = r;
    await assert.rejects(ask("x", 700), (e: Error) => why.test(e.message), `${why}`);
  }
  reply = [200, '{"choices": "SCOUT"}'];
  assert.deepEqual(await ask("x", 5000), { text: "", usd: null });
  delete process.env.HFY_TEST_KEY;
  await assert.rejects(back(c, "/")("x", 500), /\$HFY_TEST_KEY is not set/);
  // the other kind has a fixed address: its request is looked at without sending it
  const real = globalThis.fetch;
  t.after(() => (globalThis.fetch = real));
  let sent: any;
  globalThis.fetch = (async (url: string, init: any) => ((sent = { url, ...init }), new Response(JSON.stringify({ content: [{ type: "thinking", thinking: "" }, { type: "text", text: "hi" }], usage: { input_tokens: 1000, output_tokens: 100 } })))) as never;
  process.env.HFY_TEST_KEY = "the-key";
  const a = await back({ ...config("/none"), kind: "anthropic", model: "claude-haiku-5-5", keyEnv: "HFY_TEST_KEY" }, "/")("PROMPT", 5000);
  delete process.env.HFY_TEST_KEY;
  assert.equal(a.text, "hi");
  assert.ok(Math.abs((a.usd as number) - 0.00015) < 1e-9);
  assert.equal(sent.url, "https://api.anthropic.com/v1/messages");
  assert.deepEqual([sent.headers["x-api-key"], sent.redirect, JSON.parse(sent.body).messages[0].content], ["the-key", "error", "PROMPT"]);
});

test("X-4: one text at the start, always the same, and the leading model may run find and get unasked", () => {
  assert.equal(new Set(Array.from({ length: 100 }, () => leader())).size, 1);
  assert.equal(leader().match(/HFY find/g)?.length, 1);
  assert.doesNotMatch(leader(), /HFY pack/);
  const d = open();
  assert.equal(d.hook({ hook_event_name: "SessionStart" }).out.additionalContext, leader());
  for (const c of [`${HFY} find "how is it done"`, `${HFY} get E12345678 --around 5`]) assert.equal(d.bash(c).out.permissionDecision, "allow");
  assert.equal(d.bash(`${HFY} find x --repo /`).out, null);
  assert.equal(d.bash(`${HFY} find x; ls`).out, null);
});

test("Claude Code itself as the scout: the default command, a sign-in of its own, no tool in the request", { skip: (process.env.HFY_CLAUDE ?? "") === "", timeout: 120_000 }, async () => {
  const asked: any[] = [];
  const server = createServer((q, a) => {
    let body = "";
    q.on("data", (b) => (body += b)).on("end", () => {
      if (!/^\/v1\/messages(\?|$)/.test(q.url ?? "")) return void a.writeHead(404).end("{}");
      asked.push(JSON.parse(body));
      const send = (type: string, more: object) => a.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...more })}\n\n`);
      a.writeHead(200, { "content-type": "text/event-stream" });
      send("message_start", { message: { id: "msg_1", type: "message", role: "assistant", model: asked.at(-1).model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 9, output_tokens: 1 } } });
      send("content_block_start", { index: 0, content_block: { type: "text", text: "" } });
      send("content_block_delta", { index: 0, delta: { type: "text_delta", text: '{"names": ["one"]}' } });
      send("content_block_stop", { index: 0 });
      send("message_delta", { delta: { stop_reason: "end_turn", stop_sequence: null }, usage: { output_tokens: 9 } });
      send("message_stop", {});
      a.end();
    });
  });
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
  const d = desk();
  const c = config("/none");
  const program = [process.env.HFY_CLAUDE as string, ...c.command.slice(1)];
  const shut = "http://127.0.0.1:9";
  const keep = Object.fromEntries(Object.entries(d.env).filter(([k]) => /^(path|pathext|systemroot|windir|comspec|temp|tmp|programfiles.*|programdata|home|userprofile)$/i.test(k)));
  const env = { ...keep, CLAUDECODE: "1", ANTHROPIC_API_KEY: "none", CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1", HTTPS_PROXY: shut, HTTP_PROXY: shut, NO_PROXY: "127.0.0.1", ANTHROPIC_BASE_URL: `http://127.0.0.1:${(server.address() as AddressInfo).port}` };
  const code = `const { back, config } = await import(${JSON.stringify(new URL("./back.ts", import.meta.url).href)}); console.log(JSON.stringify(await back({ ...config("/none"), command: ${JSON.stringify(program)} }, ${JSON.stringify(d.dir)})("THE PROMPT", 60000)));`;
  const out = await new Promise<string>((done) => {
    const p = spawn(NODE, ["--no-warnings", "--input-type=module", "-e", code], { cwd: d.dir, env });
    let all = "";
    p.stdout.on("data", (b) => (all += b));
    p.stderr.on("data", (b) => (all += b));
    p.on("close", () => done(all));
  });
  server.close();
  const answer = JSON.parse(out);
  assert.equal(answer.text, '{"names": ["one"]}', out);
  assert.equal(typeof answer.usd, "number");
  const main = asked.find((x) => JSON.stringify(x.messages).includes("THE PROMPT"));
  assert.match(main.model, /haiku/);
  assert.deepEqual(main.tools ?? [], []);
});

test("X-7: a password is taken out however the language writes it, and a hostile line costs no time", () => {
  const p = "corr-horse!42";
  const forms = [`SECRET_KEY = "${p}"`, `password := "${p}"`, `$password => "${p}"`, `const secret: string = "${p}"`, `{"client_secret_value": "${p}"}`, `<password>${p}</password>`, `setPassword("${p}")`, `password = "abc \\"${p}\\" rest"`, `config['db_password'] = '${p}'`, "let token = `" + p + "`", `password =\n    "${p}"`, `password: (\n  '${p}'`, `-----BEGIN PGP PRIVATE KEY BLOCK-----\n${p}\n-----END PGP PRIVATE KEY BLOCK-----`];
  for (const f of forms) assert.ok(!outgoing(f.split("\n")).join("\n").includes(p), f);
  assert.ok(!outgoing(["-----BEGIN PRIVATE KEY-----", "x", p, "-----END PRIVATE KEY-----"], 3, 3).join("").includes(p), "a piece that begins inside a key");
  assert.equal(outgoing(['{"password": check(u)}'])[0], '{"password": check(u)}', "the name stays");
  const t = performance.now();
  for (const bad of ["-eyJabcdefgh", "sk-", '"', "password", "\\", "-----BEGIN ", "a_", "://a:", "token=("]) outgoing([bad.repeat(56_000 / bad.length)]);
  assert.ok(performance.now() - t < 3000, `${performance.now() - t}`);
});

// Made-up secrets. The ones with the shape of a real provider's key are put together here, so that no scanner takes this file for a leak.
const PW = "Winter2024!";
const long = (n: number): string => Array.from({ length: n }, (_, i) => "aB3dE5fG7hJ9kL1m"[(i * 7) % 16]).join("");
const gone = (forms: readonly [string, string, string?][]): void => {
  for (const [path, text, secret = PW] of forms) {
    assert.ok(text.includes(secret), text);
    const lines = text.split("\n");
    assert.ok(!outgoing(lines, 1, lines.length, kindOf(path)).join("\n").includes(secret), `${path}: ${text}`);
  }
};

test("a password without quotes is taken out, whatever its length, in settings, scripts, notes and comments", () => {
  gone([
    ["docker-compose.yml", `    POSTGRES_PASSWORD: ${PW}`], ["docker-compose.yml", `    - POSTGRES_PASSWORD=${PW}`], ["application.yml", `password: ${PW} # for now`], ["settings.ini", "password = Spring22", "Spring22"], ["settings.ini", `db_pass = ${PW}`],
    ["a.properties", `spring.datasource.password=${PW}`], ["a.yml", `encryption_key: ${PW}`], ["a.yml", `signing-key: ${PW}`], ["a.yml", `master_key: ${PW}`], ["a.yml", "password: 123456", "123456"], ["a.yml", "password: ab", "ab"], ["a.yml", 'password: "ab"', "ab"],
    ["a.yml", `url: redis://:${PW}@cache`], ["a.yml", `url: postgres://app:Win/ter@${PW}@db/x`], ["a.yml", "url: postgres://app:qz@db/x", "qz"], ["a.yml", `c: AccountName=x;AccountKey=${long(43)}=`, long(43)], ["a.json", `{"c": "AccountName=x;AccountKey=${PW};E=y"}`],
    ["README.md", `password: ${PW}`], ["a.py", `# password: ${PW}`], ["a.js", "// password: winter", "winter"], ["a.sh", `export DB_PASSWORD=${PW}`],
  ]);
});

test("in settings all goes that belongs to the name of a secret, also on the lines below it", () => {
  gone([
    ["k.yml", `- name: DB_PASSWORD\n  value: ${PW}`], ["k.json", `"name": "X_TOKEN",\n"value": "${PW}"`], ["k.yml", `password: >-\n  ${PW}`], ["k.yml", `passwords:\n- ${PW}\n- x`], ["k.yml", `password: "one\n  ${PW}"`], ["k.yml", `password: &a ${PW}`], ["k.yml", `password: a ${PW}, (x)`],
    ["k.yml", `password: \${DB:-${PW}}`], ["k.yml", `password: \${DB-Winter2024}`, "Winter2024"], ["k.yml", `{user: a, password: ${PW}, x: 1}`], ["k.yml", `kind: Secret\ndata:\n  DB: ${PW}`], ["c.ini", `[credentials]\nroot = ${PW}`], ["c.ini", `password =\n   ${PW}`], ["k.yml", `# it's here: password: "it's ${PW}"`],
    ["h.xml", `<name>x.password</name>\n<value>${PW}</value>`], ["h.xml", `<password>\n  ${PW}\n</password>`], ["p.plist", `<key>password</key>\n<string>${PW}</string>`], ["j.json", `"tokens": [\n  "${PW}",\n  "b"\n]`], ["k.yml", `password: ${PW}\r`],
  ]);
  assert.ok(!outgoing(["password: |", "  one", `  ${PW}`], 3, 3, "settings").join("").includes(PW), "a piece that begins below the name");
  const kept = ["services:", "  db:", "    image: postgres:16", "    environment:", "      POSTGRES_USER: app", "      POSTGRES_PASSWORD: ${DB_PW}", "    ports:", '      - "5432:5432"', "tokens:", "  web:", "    enabled: true", "port: 80"];
  assert.deepEqual(outgoing(kept, 1, kept.length, "settings"), kept, "names, references and what is no secret stay");
});

test("the forms without a name and a sign before the secret, and three more kinds of key", () => {
  gone([
    ["a.txt", ["SG", long(22), long(43)].join("."), long(43)], ["a.js", `post("https://hooks.${"slack"}.com/services/T000/B000/${long(24)}")`, long(24)], ["a.sh", `STRIPE_KEY=${PW}`], ["a.py", 'STRIPE_KEY = "abc123def"', "abc123def"], ["a.sh", `APP_KEY=base64:${long(20)}`, long(20)], ["a.txt", `//registry/:_auth=${long(20)}`, long(20)],
    ["a.sh", `curl -u admin:${PW} https://example.com`], ["a.sh", `mysql -u root -p${PW} shop`], ["a.sh", `mysqldump --password ${PW} shop`], ["a.yml", `command: redis-server --requirepass ${PW}`], ["a.md", `ENV DB_PASSWORD ${PW}`], ["a.txt", `machine h login u password ${PW}`], ["a.txt", `  password ${PW}`], ["a.md", `Authorization: token ${PW} x`],
  ]);
});

test("source code keeps its words: variables, types, members, ports, and names behind the name of a file", async () => {
  const code: [string, string][] = [
    ["a.ts", "  token: string"], ["a.ts", "  password?: string | undefined"], ["a.py", "        password = password1"], ["a.py", "    token = self.token"], ["a.rb", "  @token = token"], ["a.rs", "    secret: &str"], ["a.go", "  secret := os.Getenv(name)"], ["a.py", "    if token == other:"],
    ["a.py", "    def login(self, user, secret_key=None):"], ["a.py", "@override(SECRET_KEY=None)"], ["a.py", "    pass  # nothing to do"], ["a.ts", "const url = `http://localhost:3000/users/@me`;"], ["a.js", 'import x from "https://example.com:443/@scope/pkg";'], ["a.js", 'const CACHE_KEY = "sessions";'], ["a.yml", "keywords: a"],
  ];
  for (const [path, line] of code) assert.deepEqual(outgoing([line], 1, 1, kindOf(path)), [line], path);
  const b = bench(project({ "docs/a.md": `# session renewed password: ${PW}\n\n# before it runs out\n`, "src/token.js": "export function renewToken24(session) {\n  // session renewed before it runs out\n  return session;\n}\n" }));
  await b.go(WIDE, honest());
  assert.match(b.calls[0] as string, /^src\/token\.js: renewToken24$/m);
  assert.match(b.calls[0] as string, /^docs\/a\.md: session renewed password: \[removed\], before it runs out$/m, "but a heading may hold a password");
});

test("long hostile lines cost no time in any kind of file", () => {
  const bad = ["password:", "password: x ", "pass=a ", "secret - ", "token \t", "token;", "://a:", "://:", "://a:b@", " -u a:", "mysql ", "mysql -p", "sshpass -p ", "--pass ", "--a-", "login a ", "login a password", "authorization: ", "A_KEY=", "A_", "SG.", "ENV ", "key: ", "name: password ", "[", "{", "<a>", ">a<", "value: ", "'", "- ", " ", "# ", "docker login ", "docker login -p", "identified by ", "getConnection(", "getConnection(a,", "PDO(", "auth=(a,", "auth=(", "basicAuth(", "basicAuth: a:", "basicAuth: 'a", "key: ", '"--password', "default='", "a,"];
  const t = performance.now();
  for (const kind of ["settings", "code", "text"] as const) for (const b of bad) for (const end of ["", " x;"]) outgoing([b.repeat(100_000 / b.length) + end], 1, 1, kind);
  assert.ok(performance.now() - t < 6000, `${performance.now() - t}`);
});

test("a quoted text without an end costs no time, and a very long one is still taken out whole", () => {
  const t = performance.now();
  for (const kind of ["settings", "code", "text"] as const) for (const sign of ['"', "'", "`"]) {
    const bad = `password: ${sign}${`\\${sign}`.repeat(150_000)}`;
    outgoing([bad], 1, 1, kind);
    outgoing([bad, "port: 80"], 2, 2, kind); // above the piece that is sent
    const all = outgoing([`password: ${sign}${"a b ".repeat(20_000)}${PW}${sign}, ${sign}x ${PW}${sign}`], 1, 1, kind).join("");
    assert.ok(!all.includes(PW) && all.startsWith("password: "), all.slice(0, 200));
  }
  assert.ok(performance.now() - t < 5000, `${performance.now() - t}`);
  assert.deepEqual(outgoing([`say("it's here", 'a "b" c', "\\"")`], 1, 1, "code"), [`say("it's here", 'a "b" c', "\\"")`]);
});

test("a password typed into the question is in no prompt, no answer and not in the layer; the rest of the question is", async () => {
  const b = bench();
  for (const said of [`password: ${PW}`, `password = ${PW}`, `the db_password: "${PW}"`, `auth: '${PW}'`, `api_key=${PW}`, `password: \`${PW}\``]) {
    b.calls = [];
    const { text } = await b.go(`${WIDE} with ${said} fail when striped`, honest());
    const sent = b.calls.join("\n");
    assert.equal(b.calls.length, 2);
    assert.ok(!(sent + text).includes("Winter2024"), said);
    assert.equal(sent.match(/^question: how is a session renewed before it runs out with .*\[removed\] fail when striped$/gm)?.length, 2, sent.slice(0, 1500));
  }
  assert.doesNotMatch(JSON.stringify(b.db!.prepare("SELECT * FROM finding").all()), /Winter2024/);
  for (const q of ["where is token: string declared", "how is Session::token::renew called", "what if token == other", "who sets token = self.token here", "where does the author: field come from"]) assert.equal(typed(q), q);
});

test("the seven forms of the second review are taken out, and the code around them stays", () => {
  gone([
    ["appsettings.json", `"Jwt": {"Key": "${PW}"}`], ["appsettings.json", `"Jwt": {\n  "Issuer": "shop",\n  "Key": "${PW}"\n}`], ["a.yml", `jwt:\n  key: ${PW}`],
    ["A.java", `DriverManager.getConnection(url, "shop", "${PW}");`], ["A.java", `getConnection("jdbc:x:y,z", user(), "${PW}")`], ["a.php", `new PDO($dsn, 'shop', '${PW}');`],
    ["a.sh", `docker login -u shop -p ${PW} registry.example.com`], ["a.yml", `run: docker login -p "${PW}" -u shop`],
    ["a.sql", `CREATE USER shop IDENTIFIED BY '${PW}';`], ["a.sql", `alter user shop identified with caching_sha2_password by "${PW}";`],
    ["a.py", `requests.get(url, auth=("shop", "${PW}"))`], ["a.py", `HTTPBasicAuth("shop", "${PW}")`], ["a.go", `req.SetBasicAuth("shop", "${PW}")`],
    ["a.yml", `basicAuth: "shop:${PW}"`], ["a.yml", `basic_auth: shop:${PW}`], ["a.js", `basicAuth: 'shop:my ${PW}',`],
    ["a.py", `add(\n    "--db-password",\n    default="${PW}",\n)`], ["a.py", `add(\n    "--db-password",\n    type=str,\n    default='${PW}',\n)`],
  ]);
  assert.ok(!outgoing(["add(", '  "--db-password",', `  default="${PW}",`], 3, 3, "code").join("").includes(PW), "a piece that begins below the name");
  const kept: [string, string][] = [
    ["A.java", "DriverManager.getConnection(url, user, pass);"], ["A.java", 'getConnection("main")'], ["a.py", "requests.get(url, auth=(user, secret))"], ["a.go", "req.SetBasicAuth(user, pass)"], ["a.ts", 'connect("click", "handler")'],
    ["a.sh", 'docker login -u "$USER" -p "$REGISTRY"'], ["a.sh", "docker run -p 8080:80 shop"], ["a.js", "basicAuth: basicAuth(options),"], ["a.yml", "basicAuth: true"], ["a.md", "a user is identified by a number"],
    ["a.yml", "key: name"], ["a.yml", "- key: app.k8s.io/name"], ["a.yml", "key: ${{ runner.os }}-node22"], ["a.xml", '<add key="PageSize2024" value="20" />'], ["a.js", 'const key = "session2024";'],
    ["a.py", 'add(\n    "--db-password",\n    help="x",\n)\nadd(\n    "--host",\n    default="localhost",\n)'], ["a.py", 'add(\n    "--db-password",\n    default=os.environ.get("DB_NAME"),\n)'],
  ];
  for (const [path, text] of kept) {
    const lines = text.split("\n");
    assert.deepEqual(outgoing(lines, 1, lines.length, kindOf(path)).filter((l) => !l.includes("--db-") && !/^ {4}"\[removed\]",$/.test(l)), lines.filter((l) => !l.includes("--db-")), path);
  }
});

test("the four secrets of the review, in the files they stood in, are in no prompt", async () => {
  const about = "# the database connection of the shop";
  const b = bench(project({
    "docker-compose.yml": `${about}\nservices:\n  db:\n    environment:\n      POSTGRES_PASSWORD: ${PW}\n`,
    "config/application.yml": `${about}\nshop:\n  database:\n    connection: main\n    password: ${PW}\n  cache: redis://:Summer2025secret@cache\n`,
    "config/settings.ini": `${about}\n[database]\nconnection = shop\npassword = Spring22\n`,
    ...Object.fromEntries(Array.from({ length: 5 }, (_, i) => [`src/db${i}.js`, `// the database connection of the shop, part ${i}\nexport function connectShop${i}(database) {\n  return database.connection(${i});\n}\n`])),
  }));
  await b.go("how does the shop connect to its database", honest());
  const sent = b.calls.join("\n");
  for (const f of ["docker-compose.yml", "config/application.yml", "config/settings.ini"]) assert.match(sent, new RegExp(`^piece \\d+: ${f.replace(".", "\\.")}`, "m"));
  assert.match(sent, /POSTGRES_PASSWORD: \[removed\]/);
  for (const s of [PW, "Summer2025secret", "Spring22"]) assert.ok(!sent.includes(s), s);
});

/** A project where the scout is on; its program leaves a mark when it is started. */
const marked = (): { d: Desk; asked: () => boolean } => {
  const d = desk(project());
  const mark = join(d.base, "asked");
  program(d, `require("fs").writeFileSync(${JSON.stringify(mark)}, "");${GOOD}`);
  assert.equal(d.hfy("scout", "on", "--yes").status, 0);
  return { d, asked: () => existsSync(mark) && (rmSync(mark), true) };
};

test("a folder that was moved or copied asks nobody until the person agrees there", () => {
  const { d, asked } = marked();
  assert.match(d.hfy("find", WIDE).stdout, /scout=used/);
  assert.ok(asked());
  const copy = join(d.base, "a copy");
  cpSync(d.dir, copy, { recursive: true });
  assert.match(d.hfy("find", `${WIDE} copied`, "--repo", copy).stdout, /path=4 .*scout=off\nscout: off \(not switched on in this folder/);
  assert.ok(!asked(), "the copy");
  const moved = join(d.base, "moved");
  renameSync(d.dir, moved);
  mkdirSync(d.dir); // the commands of this test start here
  assert.match(d.hfy("find", `${WIDE} moved`, "--repo", moved).stdout, /path=4 .*scout=off\nscout: off \(not switched on in this folder/);
  assert.ok(!asked(), "the moved one");
  assert.equal(d.hfy("scout", "on", "--yes", "--repo", moved).status, 0);
  assert.match(d.hfy("find", `${WIDE} agreed`, "--repo", moved).stdout, /scout=used/);
  assert.ok(asked());
});

test("--no-scout asks nobody, and needs no settings: a broken file does not stop it", () => {
  const { d, asked } = marked();
  assert.match(d.hfy("find", WIDE, "--no-scout").stdout, /path=4 .*scout=off\nscout: off \(--no-scout\)[^]*^\d+\| /m);
  assert.ok(!asked());
  d.put({ "../my home/.config/hfy/config.json": '{"scout": ' });
  const without = d.hfy("find", WIDE, "--no-scout");
  assert.deepEqual([without.status, without.stderr], [0, ""]);
  assert.match(without.stdout, /scout: off \(--no-scout\)[^]*^\d+\| /m);
  const r = d.hfy("find", WIDE);
  assert.deepEqual([r.status, r.stdout], [2, ""]);
  assert.match(r.stderr, /config\.json can not be read as JSON\. Correct it, or delete the file[^\n]*--no-scout` works without it/);
  assert.ok(!asked());
});

test("a program inside the project is not started: by its path, by the PATH, or through a link", async () => {
  const windows = process.platform === "win32";
  const d = desk(project());
  const name = windows ? "helper.cmd" : "helper";
  const file = join(d.dir, "bin", name);
  const mark = join(d.base, "started");
  d.put({ [`bin/${name}`]: windows ? `@echo off\r\necho x> "${mark}"\r\necho {}\r\n` : `#!/bin/sh\ntouch "${mark}"\necho '{}'\n` });
  if (!windows) chmodSync(file, 0o755);
  // outside the project the same file runs, so it is the place that is refused
  assert.equal((await back({ ...config(join(d.base, "none")), command: [file] }, join(d.base, "my home"))("x", 20_000)).text.trim(), "{}");
  assert.ok(existsSync(mark));
  rmSync(mark);
  const refused = async (command: string): Promise<void> => {
    await assert.rejects(back({ ...config(join(d.base, "none")), command: [command] }, d.dir)("x", 20_000), /not found on the PATH outside the project/, command);
    assert.ok(!existsSync(mark), command);
  };
  await refused(file);
  const path = process.env.PATH;
  process.env.PATH = `${join(d.dir, "bin")}${windows ? ";" : ":"}${path}`;
  try {
    await refused(name);
  } finally {
    process.env.PATH = path;
  }
  if (windows) return; // a link needs special rights there
  symlinkSync(file, join(d.base, "link"));
  await refused(join(d.base, "link"));
});

test("`scout on` says that not every secret is recognised, and without git that no ignore list counts", () => {
  const files = project({ ".gitignore": "private/\n", "private/x.js": "export const x = 1;\n" });
  const d = desk(files);
  program(d, GOOD);
  const said = d.hfy("scout", "on", "--yes").stdout;
  assert.match(said, /not every secret is recognised/);
  assert.match(said, /\(nothing that git ignores\)/);
  const bare = desk(files, false);
  program(bare, GOOD);
  const there = bare.hfy("scout", "on", "--yes").stdout;
  assert.match(there, /NO ignore list counts, a \.gitignore neither/);
  assert.doesNotMatch(there, /nothing that git ignores/);
  assert.match(there, /not every secret is recognised/);
});

test("a damaged index and a damaged record of `on` end in a sentence with what to do, and doing it helps", () => {
  const d = open();
  const db = join(d.dir, ".hfy/index.db");
  d.hfy("update");
  for (const f of readdirSync(join(d.dir, ".hfy")).filter((f) => f.startsWith("index.db-"))) rmSync(join(d.dir, ".hfy", f));
  d.put({ ".hfy/index.db": "rubbish ".repeat(999) });
  for (const command of [["find", WIDE], ["get", "src/area3/session3.js:1-3"], ["scout", "get", "E00000000"]]) {
    const r = d.hfy(...command);
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /the index [^\n]*index\.db is damaged\. Delete this file and ask again/, command.join(" "));
  }
  rmSync(db);
  assert.match(d.hfy("find", WIDE).stdout, /scout=used/);
  const state = join(d.home, "state/hfy");
  const [record] = readdirSync(state, { recursive: true, encoding: "utf8" }).filter((f) => /on-[0-9a-f]{16}\.json$/.test(f)) as [string];
  for (const bad of ["{}", "null", '{"v":1,"settings":{},"changes":[{}],"folders":[]}', "{"]) {
    d.put({ [`../my home/state/hfy/${record.replaceAll("\\", "/")}`]: bad });
    const r = d.hfy("find", `${WIDE} ${bad.length}`);
    assert.deepEqual([r.status, r.stderr], [0, ""], bad);
    assert.match(r.stdout, /scout=off\nscout: off \(the record of `hfy scout on` is gone or damaged; [^\n]*hfy scout on\)/, bad);
    assert.equal(d.hfy("scout", "status").status, 0);
  }
  assert.equal(d.hfy("scout", "on", "--yes").status, 0);
  assert.match(d.hfy("find", `${WIDE} again`).stdout, /scout=used/);
});

test("a limit of 0 asks nobody, also when the price is 0", () => {
  assert.match(open(GOOD, { dailyCap: 0 }).hfy("find", WIDE).stdout, /path=4 .*scout=off/);
});

test("another project at the place of one that agreed has not agreed", async () => {
  const d = open();
  const { commit, git } = await import("../limit/testkit.ts");
  renameSync(d.dir, `${d.dir} before`);
  mkdirSync(d.dir);
  git(d.dir, "init", "-q", "-b", "main");
  commit(d.dir, project());
  assert.match(d.hfy("find", WIDE).stdout, /path=4 .*scout=off/);
});

test("nothing that the scout's program started stays behind", { skip: process.platform === "win32" }, async () => {
  const d = open(`const c = require("child_process").spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { stdio: "ignore" }); c.unref(); require("fs").appendFileSync(process.env.PIDS, c.pid + "\\n");${GOOD}`);
  d.env.PIDS = join(d.base, "pids");
  assert.match(d.hfy("find", WIDE).stdout, /scout=used/);
  await new Promise((ok) => setTimeout(ok, 300));
  const gone = (pid: number): boolean => {
    try {
      process.kill(pid, 0);
    } catch {
      return true;
    }
    return existsSync(`/proc/${pid}/stat`) && / Z /.test(readFileSync(`/proc/${pid}/stat`, "utf8")); // ended, and not yet collected by the system
  };
  for (const pid of readFileSync(d.env.PIDS, "utf8").trim().split("\n")) assert.ok(gone(Number(pid)), pid);
});
