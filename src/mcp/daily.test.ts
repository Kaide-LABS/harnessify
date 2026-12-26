// A day with the search as a person has it: a really installed copy, everything in folders with spaces, the commands of docs/START_SEARCH.md one after another.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { git, put } from "../limit/testkit.ts";
import { home, install } from "../setup/testkit.ts";
import type { Home, Ran } from "../setup/testkit.ts";

const good = (r: Ran): string => (assert.equal(r.status, 0, `${r.stdout}${r.stderr}`), r.stdout);

test("on search, scout on, a question, status, log, off, remove: installed, with spaces in every path", { timeout: 300_000 }, async (t) => {
  const plain = home();
  const h: Home = { ...plain, project: join(plain.dir, "my projects", "shop one"), claude: join(plain.dir, "my claude") };
  for (const dir of [h.project, h.claude]) mkdirSync(dir, { recursive: true });
  h.env.CLAUDE_CONFIG_DIR = h.claude;
  git(h.project, "init", "-q");
  for (let i = 0; i < 12; i++) put(h.project, { [`src/area ${i}/session${i}.js`]: `// session handling, part ${i}\nexport function renewSession${i}(session) {\n  // renewed before it runs out\n  return session.ttl - ${i};\n}\n` });
  const scout = join(h.dir, "a scout.cjs");
  put(h.dir, { "a scout.cjs": `let p = ""; process.stdin.on("data", (b) => (p += b)).on("end", () => { if (!p.includes('{"picks": [{"piece": 3')) return console.log('{"names": []}'); const m = /^piece (\\d+): .*\\n(\\d+)\\|/m.exec(p); console.log(JSON.stringify({ picks: [{ piece: Number(m[1]), from: Number(m[2]), to: Number(m[2]) + 1, anchor: "session" }], none: false })); });` });
  put(h.env.XDG_CONFIG_HOME as string, { "hfy/config.json": JSON.stringify({ scout: { kind: "command", command: [process.execPath, scout], price: { input: 1, output: 1 } } }) });
  const copy = install(h);
  const hfy = (...args: string[]): string => good(copy.run(h, "hfy", ...args));

  hfy("on", "search", "--yes");
  const { command, args } = JSON.parse(readFileSync(join(h.claude, "skills/hfy-search/.claude-plugin/plugin.json"), "utf8")).mcpServers.hfy;
  /** What the plugin starts, as Claude Code does it: the time to the handshake, then one question. */
  const ask = async (question: string): Promise<{ text: string; ms: number }> => {
    const child = spawn(command, args, { cwd: h.project, env: { ...h.env, CLAUDE_PROJECT_DIR: h.project }, stdio: ["pipe", "pipe", "inherit"] });
    const from = Date.now();
    let ms = 0;
    const text = await new Promise<string>((done, fail) => {
      let all = "";
      child.on("error", fail).on("close", () => fail(new Error(`it ended: ${all}`)));
      child.stdout.setEncoding("utf8").on("data", (b: string) => {
        all += b;
        if (ms === 0) ms = Date.now() - from;
        const answer = all.split("\n").slice(0, -1).map((l) => JSON.parse(l)).find((m) => m.id === 2);
        if (answer !== undefined) done(answer.result.content[0].text);
      });
      child.stdin.write('{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-11-25"}}\n{"jsonrpc":"2.0","method":"notifications/initialized"}\n');
      child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "find", arguments: { question } } })}\n`);
    });
    const closed = new Promise<number | null>((done) => child.on("close", done));
    const end = Date.now();
    child.stdin.end();
    assert.equal(await closed, 0);
    t.diagnostic(`handshake ${ms} ms, end ${Date.now() - end} ms`);
    return { text, ms };
  };
  const question = "how is a session renewed before it runs out";
  assert.match((await ask(question)).text, /path=4 .*\nscout: off \(not switched on/);
  assert.match(hfy("scout", "on"), /is on in/);
  const answered = await ask(question);
  assert.match(answered.text, /path=5 .*scout=used\n\nsrc\/area \d+\/session\d+\.js:\d+-\d+ E|"src\/area \d+\/session\d+\.js":\d+-\d+ E/);
  assert.ok(answered.ms < 30_000, "the time Claude Code gives a server to start");
  assert.match(hfy("scout", "status"), /is on in[^]*Set aside or spent today: \$0\.0\d+[^]*Today: 2 questions \(by plain code alone: 1, with the cheap model: 1\)/);
  assert.match(hfy("log"), /Last seven days: 2 questions/);
  hfy("scout", "off");
  hfy("off", "search", "--yes");
  assert.ok(!existsSync(join(h.claude, "skills/hfy-search")));
  assert.match(hfy("remove", "--data", "--yes"), /Harnessify is uninstalled/);
  assert.ok(!existsSync(join(h.env.XDG_STATE_HOME as string, "harnessify")) && !existsSync(join(h.env.XDG_STATE_HOME as string, "hfy")));
});
