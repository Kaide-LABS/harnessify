// `hfy features`, `on` and `off`: the plan, the question, and what then changes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { ROOT, put, tmp } from "../limit/testkit.ts";
import { FEATURES } from "./features.ts";
import type { Feature } from "./features.ts";
import { main } from "./main.ts";
import { KEY, everything, home, inside, launch, matches } from "./testkit.ts";
import type { Home } from "./testkit.ts";

const manifest = (h: Home): string => join(h.claude, "skills/hfy-search/.claude-plugin/plugin.json");
const settings = (h: Home): string => join(h.env.XDG_CONFIG_HOME as string, "hfy-limit/config.json");
const ok = (h: Home, ...args: string[]): string => {
  const r = launch(h, "hfy", ...args);
  assert.equal(r.status, 0, `${args.join(" ")}: ${r.stdout}${r.stderr}`);
  return r.stdout;
};
/** A home whose tests may switch the limit off without a terminal. */
function keyed(): Home {
  const h = home();
  put(h.dir, { "config/hfy-limit/config.json": JSON.stringify({ host_key: KEY }) });
  h.env.HFY_LIMIT_HOST_KEY = KEY;
  return h;
}
const preload = (code: string): string => `data:text/javascript,${encodeURIComponent(code)}`;
const node = (h: Home, loaded: string, ...args: string[]) =>
  spawnSync(process.execPath, ["--import", loaded, join(ROOT, "bin/hfy.mjs"), ...args], { cwd: h.project, env: h.env, encoding: "utf8", input: "", timeout: 120_000 });

test("features: one line each, all off; a third object shows without another change", async () => {
  const h = home();
  const lines = ok(h, "features").trimEnd().split("\n");
  assert.equal(lines.length, 3);
  assert.match(lines[0] as string, /^limit +off .*not been shown to save anything.*per folder/i);
  assert.match(lines[1] as string, /^search +off /);
  assert.match(lines[2] as string, /^lean +off .*not measured yet.*per folder/i);
  assert.ok((lines[1] as string).includes("in our own tests the search did not meet its pass marks"));
  for (const f of FEATURES) assert.deepEqual(Object.keys(f).sort(), ["does", "id", "isOn", "off", "on", "planOff", "planOn", "scope"]);
  const made: Feature = { ...(FEATURES[1] as Feature), id: "made-up", isOn: () => true };
  (FEATURES as Feature[]).push(made);
  try {
    const out: string[] = [];
    await inside(h, () => main(["features"], { out: (t) => out.push(t), err: assert.fail, ask: null, npm: assert.fail }));
    assert.match(out[3] as string, /^made-up +on /);
  } finally {
    (FEATURES as Feature[]).pop();
  }
});

test("search: nothing calls it unbuilt, mcp is in the usage line, and the command of the manifest answers", () => {
  const h = home();
  const unbuilt = /not work yet|not built/;
  const said = ok(h, "on", "search", "--yes");
  assert.match(said, /plugin is written\. Claude Code loads it only in sessions started from now on\./);
  const text = readFileSync(manifest(h), "utf8");
  for (const t of [said, text, ok(h, "features")]) assert.doesNotMatch(t, unbuilt);
  assert.ok(JSON.parse(text).description.startsWith("Harnessify: search a project and read exact lines. Made by"));
  assert.match(launch(h, "hfy").stderr, /\| mcp \[--repo DIR\]$/m);
  const { command, args } = JSON.parse(text).mcpServers.hfy;
  const r = spawnSync(command, args, { cwd: h.project, env: h.env, encoding: "utf8", timeout: 120_000, input: '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18"}}\n' });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(JSON.parse(r.stdout).result.serverInfo.name, "harnessify");
});

test("search: exactly one file with the right command; old paths are renewed; off takes it away", () => {
  const h = home();
  ok(h, "on", "search", "--yes");
  assert.deepEqual(readdirSync(join(h.claude, "skills"), { recursive: true }).map(String).sort().length, 3);
  const made = JSON.parse(readFileSync(manifest(h), "utf8"));
  assert.deepEqual(made.mcpServers, { hfy: { command: process.execPath, args: [join(ROOT, "bin/hfy.mjs"), "mcp"] } });
  // An intact file of ours from another Node, without a fingerprint as an older version wrote it.
  put(h.claude, { "skills/hfy-search/.claude-plugin/plugin.json": JSON.stringify({ description: "Made by `hfy on search`, removed by `hfy off search`.", mcpServers: { hfy: { command: "/old/node", args: [] } } }) });
  assert.match(ok(h, "features"), /search +off/);
  assert.ok(ok(h, "on", "search", "--yes").includes(`change: ${manifest(h)}`));
  assert.equal(JSON.parse(readFileSync(manifest(h), "utf8")).mcpServers.hfy.command, process.execPath);
  assert.match(ok(h, "off", "search", "--yes"), /started anew/);
  assert.ok(!existsSync(join(h.claude, "skills/hfy-search")));
});

test("search: a foreign or changed file, or a link, in its place is refused and stays; a linked Claude folder works", () => {
  const h = home();
  put(h.claude, { "skills/hfy-search/.claude-plugin/plugin.json": "{}" });
  const before = everything(h);
  const r = launch(h, "hfy", "on", "search", "--yes");
  assert.equal(r.status, 2);
  assert.ok(r.stderr.includes(manifest(h)), r.stderr);
  assert.ok(ok(h, "off", "search", "--yes").includes(`stays, it is yours: ${manifest(h)} (Claude Code still loads it until you delete it)`));
  assert.deepEqual(everything(h), before);
  if (process.platform === "win32") return;
  rmSync(join(h.claude, "skills/hfy-search"), { recursive: true });
  symlinkSync(tmp(), join(h.claude, "skills/hfy-search"));
  assert.equal(launch(h, "hfy", "on", "search", "--yes").status, 2);
  rmSync(join(h.claude, "skills/hfy-search"));
  const kept = join(h.dir, "kept");
  renameSync(join(h.claude, "skills"), kept);
  symlinkSync(kept, join(h.claude, "skills"));
  ok(h, "on", "search", "--yes");
  ok(h, "off", "search", "--yes");
  assert.ok(lstatSync(join(h.claude, "skills")).isSymbolicLink());
});

test("on and off: the plan names what changes; only a yes goes on; the second time changes nothing", async () => {
  const h = keyed();
  const run = async (args: string[], answer: string | null): Promise<{ code: number; out: string[]; asked: number }> => {
    const out: string[] = [];
    let asked = 0;
    const ask = answer === null ? null : async (q: string) => (assert.equal(q, "Go on? [y/N]"), asked++, answer);
    const code = await inside(h, () => main(args, { out: (t) => out.push(t), err: (t) => out.push(t), ask, npm: assert.fail }));
    return { code, out, asked };
  };
  for (const id of ["limit", "search", "lean"])
    for (const word of ["on", "off"]) {
      const before = everything(h);
      for (const answer of ["", "n", "x"]) assert.equal((await run([word, id], answer)).code, 1);
      const no = await run([word, id], null);
      assert.deepEqual([no.code, no.out.at(-1)], [1, "Nothing was changed. Add --yes to do it."]);
      assert.deepEqual(everything(h), before);
      await matches(h, async () => {
        const yes = await run([word, id], "YES");
        assert.equal(yes.code, 0, yes.out.join("\n"));
        return yes.out;
      });
      const after = everything(h, true);
      for (const [answer, extra] of [["y", []], [null, ["--yes"]], [null, []]] as const) {
        const again = await run([word, id, ...extra], answer);
        assert.deepEqual([again.code, again.asked], [0, 0]);
        assert.ok(again.out.includes("There is nothing to do."), again.out.join("\n"));
      }
      assert.deepEqual(everything(h, true), after);
    }
});

test("off limit with old task records: nothing to do, also without a terminal or key", () => {
  const h = keyed();
  ok(h, "on", "limit", "--yes");
  assert.equal(launch(h, "hfy-limit", "start", "--task", "t").status, 0);
  ok(h, "off", "limit", "--yes");
  delete h.env.HFY_LIMIT_HOST_KEY;
  const records = join(h.env.XDG_STATE_HOME as string, "hfy-limit");
  const folder = join(records, readdirSync(records).find((f) => f.length === 16) as string);
  for (const open of [false, true]) {
    if (open) put(folder, { "tasks/u.json": '{"closed":false}' });
    const before = everything(h, true);
    for (const args of [[], ["--yes"]]) assert.match(ok(h, "off", "limit", ...args), /nothing to do/);
    assert.match(ok(h, "remove"), /nothing to switch off/i);
    assert.deepEqual(everything(h, true), before);
  }
});

test("off limit without key or terminal: the limit's own sentence, and nothing changed, also no copy", () => {
  const h = keyed();
  ok(h, "on", "limit", "--yes");
  delete h.env.HFY_LIMIT_HOST_KEY;
  const before = everything(h, true);
  for (const args of [["off", "limit", "--yes"], ["remove", "--data", "--yes"]]) {
    const r = launch(h, "hfy", ...args);
    assert.equal(r.status, 2);
    assert.match(r.stderr, /^This command is for the person or the host\./);
    if (args[0] === "remove") assert.match(r.stderr, /Nothing was changed.*ordinary terminal/);
    assert.deepEqual(everything(h, true), before);
  }
});

test("the copy holds the old bytes, key order stays, and a renewed plugin leaves the settings alone", () => {
  const h = home();
  const old = `{"refuse_at":"budget",\n "host_key":"${KEY}"}`;
  put(h.dir, { "config/hfy-limit/config.json": old });
  assert.match(ok(h, "on", "limit", "--yes"), /make: .*config\.json\.before-hfy-<date-time>/);
  const copies = (): string[] => readdirSync(join(settings(h), "..")).filter((f) => f.includes(".before-hfy-"));
  assert.equal(copies().length, 1);
  assert.equal(readFileSync(join(settings(h), "..", copies()[0] as string), "utf8"), old);
  assert.deepEqual(Object.keys(JSON.parse(readFileSync(settings(h), "utf8"))), ["refuse_at", "host_key", "repos"]);
  const time = statSync(settings(h)).mtimeMs;
  rmSync(join(h.claude, "skills/hfy-limit/hooks"), { recursive: true });
  assert.doesNotMatch(ok(h, "on", "limit", "--yes"), /before-hfy/);
  assert.deepEqual([statSync(settings(h)).mtimeMs, copies().length], [time, 1]);
});

test("settings that are gone: a plugin of an older version is renewed, and one that is left over goes, also with an open task", async () => {
  const h = keyed();
  ok(h, "on", "limit", "--yes");
  assert.equal(launch(h, "hfy-limit", "start", "--task", "t").status, 0);
  rmSync(join(settings(h), ".."), { recursive: true });
  const { host } = await import("../limit/task.ts");
  const run = async (word: string): Promise<string[]> => {
    const out: string[] = [];
    assert.equal(await inside(h, () => main([word, "limit", "--yes"], { out: (t) => out.push(...t.split("\n")), err: (t) => out.push(t), ask: null, npm: assert.fail })), 0, out.join("\n"));
    return out;
  };
  host.here = true; // stands for the person at a terminal, since the key is gone with the settings
  try {
    await matches(h, () => run("off"));
  } finally {
    host.here = false;
  }
  assert.ok(!existsSync(join(h.claude, "skills/hfy-limit")));
  rmSync(join(settings(h), ".."), { recursive: true });
  const hooks = "skills/hfy-limit/hooks/hooks.json";
  put(h.claude, { [hooks]: JSON.stringify({ description: "Made by `hfy-limit on`, removed by `hfy-limit off`." }) });
  assert.ok((await run("on")).includes(`change: ${join(h.claude, hooks)}`));
  assert.match(ok(h, "features"), /^limit +on/);
});

test("settings that are no JSON stop on, off and remove with their path, and nothing changes", () => {
  const h = home();
  put(h.dir, { "config/hfy-limit/config.json": "{ no" });
  const before = everything(h, true);
  for (const args of [["on", "limit"], ["off", "limit"], ["remove"], ["remove", "--data"], ["features"]]) {
    const r = launch(h, "hfy", ...args, ...(args[0] === "features" ? [] : ["--yes"]));
    assert.deepEqual([r.status, r.stderr], [2, `${settings(h)} is not readable JSON\n`]);
  }
  assert.deepEqual(everything(h, true), before);
});

test("usage mistakes are one sentence and exit 2; an unknown id lists the known ones", () => {
  const h = home();
  for (const args of [["on"], ["on", "limit", "x"], ["off", "limit", "--data"], ["features", "--yes"], ["on", "nope"]]) {
    const r = launch(h, "hfy", ...args);
    assert.deepEqual([r.status, r.stderr.trim().split("\n").length], [2, 1], args.join(" "));
  }
  assert.match(launch(h, "hfy", "on", "nope").stderr, /limit, search/);
});

test("hfy stats loads nothing from src/setup", () => {
  const h = home();
  const log = preload(`import { registerHooks } from "node:module"; registerHooks({ resolve(s, c, next) { const r = next(s, c); process.stderr.write("loaded " + r.url + "\\n"); return r; } });`);
  const stats = node(h, log, "stats");
  assert.equal(stats.status, 0, stats.stderr);
  assert.match(stats.stderr, /loaded .*src\/index\.ts/);
  assert.doesNotMatch(stats.stderr, /src\/setup\//);
  assert.match(node(h, log, "features").stderr, /src\/setup\/main\.ts/);
});

test("no settings file of Claude Code is opened, with CLAUDE_CONFIG_DIR set and unset", () => {
  const spy = preload(`import fs from "node:fs"; import { syncBuiltinESMExports } from "node:module";
    for (const name of ["readFileSync", "openSync", "writeFileSync", "copyFileSync", "renameSync", "rmSync", "cpSync"]) {
      const real = fs[name]; fs[name] = (path, ...rest) => { process.stderr.write("opened " + path + "\\n"); return real(path, ...rest); };
    }
    syncBuiltinESMExports();`);
  for (const set of [true, false]) {
    const h = keyed();
    const claude = set ? h.claude : join(h.env.HOME as string, ".claude");
    if (!set) delete h.env.CLAUDE_CONFIG_DIR;
    mkdirSync(claude, { recursive: true });
    put(claude, { "settings.json": "{}", "settings.local.json": "{}" });
    let seen = "";
    for (const args of [["features"], ["on", "limit"], ["on", "search"], ["off", "limit"], ["off", "search"], ["on", "limit"], ["remove", "--data"]]) {
      const r = node(h, spy, ...args, ...(args[0] === "features" ? [] : ["--yes"]));
      assert.equal(r.status, 0, r.stderr);
      seen += r.stderr;
    }
    assert.match(seen, /opened .*config\.json/);
    assert.doesNotMatch(seen, /opened .*settings[^/\\]*\.json/);
  }
});

test("a kill during on leaves no half manifest, and off removes what is left", () => {
  const h = home();
  const kill = preload(`import fs from "node:fs"; import { syncBuiltinESMExports } from "node:module";
    const real = fs.renameSync; fs.renameSync = (a, b) => { if (String(b).endsWith("plugin.json")) { process.stderr.write("from " + a + "\\n"); process.kill(process.pid, "SIGKILL"); } real(a, b); };
    syncBuiltinESMExports();`);
  const r = node(h, kill, "on", "search", "--yes");
  assert.match(r.stderr, /from .*plugin\.json\.\d+\.tmp/);
  assert.ok(!existsSync(manifest(h)));
  ok(h, "off", "search", "--yes");
  assert.ok(!existsSync(join(h.claude, "skills/hfy-search")));
});

test("every test file here that starts commands takes its home from the testkit (AC24)", () => {
  const here = join(ROOT, "src/setup");
  for (const file of readdirSync(here).filter((f) => f.endsWith(".test.ts"))) assert.match(readFileSync(join(here, file), "utf8"), /home.*from "\.\/testkit\.ts"/s, pathToFileURL(file).href);
});

test("off search leaves no folder that on made, and leaves an empty one that was there", () => {
  for (const [there, claude] of [[[], true], [["skills"], true], [[], false]] as const) {
    const h = home();
    if (!claude) rmSync(h.claude, { recursive: true });
    for (const f of there) mkdirSync(join(h.claude, f));
    const before = everything(h);
    ok(h, "on", "search", "--yes");
    ok(h, "on", "search", "--yes"); // the second time forgets nothing
    const said = ok(h, "off", "search", "--yes");
    assert.deepEqual(everything(h), before, said);
  }
});
