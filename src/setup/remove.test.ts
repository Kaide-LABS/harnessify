// `hfy remove`: everything off, only our files go, the saved data on request, and the uninstall last.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, lstatSync, readFileSync, rmSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { ROOT, git, put, repo } from "../limit/testkit.ts";
import type { Io } from "./main.ts";
import { main } from "./main.ts";
import { KEY, everything, home, inside, install, launch, matches } from "./testkit.ts";
import type { Home, Ran } from "./testkit.ts";

function keyed(): Home {
  const h = home();
  put(h.dir, { "config/hfy-limit/config.json": JSON.stringify({ host_key: KEY }) });
  h.env.HFY_LIMIT_HOST_KEY = KEY;
  return h;
}
const good = (r: Ran): string => (assert.equal(r.status, 0, `${r.stdout}${r.stderr}`), r.stdout);
const ok = (h: Home, ...args: string[]): string => good(launch(h, "hfy", ...args));
const both = (h: Home): void => void [ok(h, "on", "limit", "--yes"), ok(h, "on", "search", "--yes")];
const HEX = "0123456789abcdef";

test("the person's Claude folder keeps its bytes through on, off and remove", () => {
  const h = keyed();
  put(h.claude, { "settings.json": '{ "hooks": {} }\r\n', "hooks/mine.sh": "x", "skills/mine/.claude-plugin/plugin.json": "{}", "CLAUDE.md": "mine" });
  const mine = (): [string, string][] => [...everything(h)].filter(([p]) => p.startsWith(h.claude));
  const before = mine();
  both(h);
  ok(h, "off", "limit", "--yes");
  ok(h, "off", "search", "--yes");
  both(h);
  ok(h, "remove", "--data", "--yes");
  assert.deepEqual(mine(), before);
});

test("two folders on, one deleted, and the search: all off afterwards", () => {
  const h = keyed();
  const two = repo();
  both(h);
  good(launch(h, "hfy-limit", "on", "--repo", two));
  rmSync(two, { recursive: true });
  const said = ok(h, "remove", "--yes");
  assert.match(ok(h, "features"), /limit +off[^\n]*\n.*search +off/);
  const settings = JSON.parse(readFileSync(join(h.dir, "config/hfy-limit/config.json"), "utf8"));
  assert.deepEqual(Object.values(settings.repos), [{ enabled: false }, { enabled: false }]);
  assert.ok(!existsSync(join(h.claude, "skills/hfy-limit")) && !existsSync(join(h.claude, "skills/hfy-search")), said);
});

for (const data of [[], ["--data"]])
  test(`an added and a changed file in each plugin folder survive and are named ${data.join(" ")}`, () => {
    const h = keyed();
    both(h);
    const manifest = "skills/hfy-search/.claude-plugin/plugin.json";
    put(h.claude, { "skills/hfy-limit/mine": "x", "skills/hfy-limit/lib/hook.mjs": `${readFileSync(join(h.claude, "skills/hfy-limit/lib/hook.mjs"), "utf8")}//`, "skills/hfy-search/mine": "x", [manifest]: `${readFileSync(join(h.claude, manifest), "utf8")} ` });
    const said = ok(h, "remove", ...data, "--yes");
    for (const p of ["skills/hfy-limit/mine", "skills/hfy-limit/lib/hook.mjs", "skills/hfy-search/mine", manifest]) {
      assert.ok(existsSync(join(h.claude, p)), p);
      assert.ok(said.includes(`Left where it is, because it is yours: ${join(h.claude, p)}`), `${p}: ${said}`);
    }
    assert.match(said, /Claude Code still loads it/);
  });

/** One file of each kind of saved data beyond what `on limit` makes. */
const PLANTED = [`state/harnessify/index/${HEX}.db`, `state/harnessify/index/${HEX}.db-wal`, "home/.adapt/check-skills.json"];
const FOREIGN = ["config/hfy-limit/mine", "state/hfy-limit/mine", "state/harnessify/index/mine", "home/.adapt/mine"];

test("without --data all saved data stays and is named, with what it can hold", () => {
  const h = keyed();
  both(h);
  put(h.dir, Object.fromEntries(PLANTED.map((p) => [p, "x"])));
  const said = ok(h, "remove", "--yes");
  for (const p of PLANTED) assert.ok(existsSync(join(h.dir, p)), p);
  for (const folder of ["config/hfy-limit", "state/harnessify", "home/.adapt"]) assert.ok(said.includes(join(h.dir, folder)), folder);
  assert.match(said, /records of the writing limit can hold copies of project files/);
  assert.match(said, /can hold the host key\. `hfy remove --data` deletes them/);
  assert.match(said, /`\.hfy` folders inside projects are not tracked/);
  assert.ok(said.includes(`can be deleted: ${join(ROOT, ".").replace(/[\\/]$/, "")}`), said);
  const again = ok(h, "remove");
  assert.match(again, /nothing to switch off/i);
  assert.match(again, /can hold the host key/);
  assert.doesNotMatch(again, /Go on/);
});

test("with --data exactly the saved files go, a foreign one beside each survives, and the plan matches", async () => {
  const h = keyed();
  both(h);
  good(launch(h, "hfy-limit", "start", "--task", "t"));
  put(h.dir, Object.fromEntries([...PLANTED, ...FOREIGN].map((p) => [p, "x"])));
  await matches(h, async () => ok(h, "remove", "--data", "--yes").split("\n"));
  for (const p of PLANTED) assert.ok(!existsSync(join(h.dir, p)), p);
  for (const p of FOREIGN) assert.ok(existsSync(join(h.dir, p)), p);
  assert.ok(!existsSync(join(h.dir, "config/hfy-limit/config.json")));
});

test("with --data the plan also names the records folders that switching off makes and that then go", () => {
  const h = keyed();
  ok(h, "on", "limit", "--yes");
  assert.ok(!existsSync(join(h.dir, "state/hfy-limit")));
  const lines = ok(h, "remove", "--data", "--yes").split("\n");
  const made = lines.flatMap((l) => (l.startsWith("make: ") && l.includes(join(h.dir, "state")) ? [l.slice(6)] : []));
  assert.equal(made.length, 3);
  for (const p of made) assert.ok(!existsSync(p) && lines.includes(`delete: ${p}`), p);
  assert.ok(existsSync(join(h.dir, "state")) && !lines.includes(`delete: ${join(h.dir, "state")}`));
});

test("only what is there is said to be kept; settings that are a link are", { skip: process.platform === "win32" }, () => {
  const h = home();
  put(h.dir, { "home/.adapt/mine": "x", "state/hfy-limit/mine": "x" });
  const said = ok(h, "remove");
  assert.doesNotMatch(said, /^Kept|can hold/m);
  assert.ok(said.includes(`yours: ${join(h.dir, "home/.adapt/mine")}`), said);
  put(h.dir, { "dots.json": "{}", "config/hfy-limit/x": "" });
  symlinkSync(join(h.dir, "dots.json"), join(h.dir, "config/hfy-limit/config.json"));
  assert.match(ok(h, "remove"), /^Kept: the settings.*\n.*can hold the host key/m);
});

test("a saved file that cannot be deleted: the others go, it is named, exit 1", () => {
  const h = home();
  const [stuck, other] = PLANTED.map((p) => join(h.dir, p)) as [string, string];
  put(h.dir, Object.fromEntries(PLANTED.map((p) => [p, "x"])));
  const hold = `data:text/javascript,${encodeURIComponent(`import fs from "node:fs"; import { syncBuiltinESMExports } from "node:module";
    const real = fs.rmSync; fs.rmSync = (p, o) => { if (p === ${JSON.stringify(stuck)}) throw new Error("held"); real(p, o); }; syncBuiltinESMExports();`)}`;
  const r = spawnSync(process.execPath, ["--import", hold, join(ROOT, "bin/hfy.mjs"), "remove", "--data", "--yes"], { cwd: h.project, env: h.env, encoding: "utf8", timeout: 120_000 });
  assert.equal(r.status, 1, r.stderr);
  assert.ok(r.stderr.includes(`${stuck} could not be deleted; it has to be deleted by hand.`), r.stderr);
  assert.ok(existsSync(stuck) && !existsSync(other) && !existsSync(join(h.dir, PLANTED[2] as string)));
});

test("a refusal by the limit leaves the search and the data alone", async () => {
  const h = keyed();
  both(h);
  delete h.env.HFY_LIMIT_HOST_KEY;
  const before = everything(h);
  const r = launch(h, "hfy", "remove", "--data", "--yes");
  assert.equal(r.status, 2);
  assert.deepEqual(everything(h), before);
  assert.equal(await inside(h, () => main(["remove"], { out: () => {}, err: assert.fail, ask: async () => "no", npm: assert.fail })), 1);
});

test("an installed copy removes itself; a failing npm, another prefix and no answer are said", { timeout: 300_000 }, async () => {
  const h = keyed();
  const copy = install(h);
  const commands = ["hfy", "hfy-limit", "adapt"].map((n) => (process.platform === "win32" ? join(copy.prefix, `${n}.cmd`) : join(copy.prefix, "bin", n)));
  // The installed code, run here with an npm that is made up.
  await import(pathToFileURL(join(copy.root, "bin/hook.mjs")).href);
  const installed = (await import(pathToFileURL(join(copy.root, "src/setup/main.ts")).href)) as { main: typeof main };
  const run = async (npm: Io["npm"]): Promise<[number, string]> => {
    const said: string[] = [];
    const code = await inside(h, () => installed.main(["remove", "--yes"], { out: (t) => said.push(t), err: (t) => said.push(t), ask: null, npm }));
    return [code, said.join("\n")];
  };
  const modules = join(copy.root, "..");
  const failing: Io["npm"] = (c) => {
    if (c === "root -g") return `${modules}\n`;
    throw new Error("no");
  };
  for (const [npm, code] of [[failing, 1], [(c) => (c === "root -g" ? modules : ""), 1], [() => h.dir, 0], [() => assert.fail("no answer"), 0]] as [Io["npm"], number][]) {
    const [status, said] = await run(npm);
    assert.equal(status, code, said);
    assert.match(said, /npm uninstall -g harnessify/);
    assert.ok(existsSync(copy.root));
  }
  good(copy.run(h, "hfy", "on", "limit", "--yes"));
  good(copy.run(h, "hfy", "on", "search", "--yes"));
  const said = good(copy.run(h, "hfy", "remove", "--yes"));
  assert.match(said, /Harnessify is uninstalled\./);
  for (const path of [copy.root, ...commands]) {
    assert.ok(said.includes(`delete: ${path}`), `${path}: ${said}`);
    assert.throws(() => lstatSync(path), { code: "ENOENT" });
  }
  assert.ok(!existsSync(join(h.claude, "skills/hfy-limit")) && !existsSync(join(h.claude, "skills/hfy-search")));
});

test("while the scout is on in a project, remove changes nothing and names the folder; afterwards the log and what the scout kept go with --data", () => {
  const h = keyed();
  git(h.project, "init", "-q");
  put(h.project, { "a.js": "export const one = 1;\n" });
  both(h);
  ok(h, "scout", "on", "--yes");
  ok(h, "find", "one");
  const before = everything(h);
  for (const args of [["remove", "--yes"], ["remove", "--data", "--yes"]]) {
    const r = launch(h, "hfy", ...args);
    assert.equal(r.status, 2);
    assert.ok(r.stderr.includes(`The scout is still on in ${h.project}. Type \`hfy scout off\``), r.stderr);
  }
  assert.deepEqual(everything(h), before);
  ok(h, "scout", "off");
  assert.match(ok(h, "remove", "--yes"), /Kept: the log of the search[^]*Kept: what the scout keeps/);
  ok(h, "remove", "--data", "--yes");
  assert.deepEqual([existsSync(join(h.dir, "state/harnessify")), existsSync(join(h.dir, "state/hfy"))], [false, false]);
});

test("while the recorder of adapt is on, remove changes nothing and says how to stop it: its copy in Claude Code would go on without a command", () => {
  const h = keyed();
  git(h.project, "init", "-q");
  const plugin = join(h.claude, "skills/harnessify-adapt");
  good(launch(h, "adapt", "on", "hooks"));
  assert.ok(existsSync(plugin));
  const before = everything(h);
  for (const args of [["remove", "--yes"], ["remove", "--data", "--yes"]]) {
    const r = launch(h, "hfy", ...args);
    assert.equal(r.status, 2, r.stdout + r.stderr);
    assert.ok(r.stderr.includes(`\`adapt off\` in each of these folders first: ${h.project}. Or type \`adapt forget everything\``), r.stderr);
  }
  assert.deepEqual(everything(h), before);
  put(h.dir, { "home/.adapt/collect/config.json": "damaged" });
  assert.match(launch(h, "hfy", "remove", "--yes").stderr, /is still on\. Type `adapt forget everything` first/);
  put(h.dir, { "home/.adapt/collect/config.json": before.get(join(h.dir, "home/.adapt/collect/config.json")) as string });
  good(launch(h, "adapt", "off"));
  assert.ok(!existsSync(plugin));
  ok(h, "on", "search", "--yes");
  assert.match(ok(h, "remove", "--data", "--yes"), /What `adapt` recorded is not deleted by this[^]*This copy runs from a folder/);
});
