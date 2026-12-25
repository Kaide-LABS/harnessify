// The limit through the command, as an agent or a host would use it: R-S5, R-S6, R-T3 of docs/writing-limit/SPEC.md section 10, and ways to get more room than was given.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { CLI, commit, desk, git, later, put, repo, tmp, together } from "./testkit.ts";
import type { Desk } from "./testkit.ts";

const KEY = "the-key-of-the-host";
const why = ["--reason", "the parser must also read the old form"];
const denied = "This command is for the person or the host.\n";
const units = (n: number, tag = "v"): string => Array.from({ length: n / 5 }, (_, i) => `let ${tag}${i} = ${i};\n`).join("");
/** Runs as the host: with the key. */
const host = (d: Desk, ...args: string[]): Promise<Record<string, any>> =>
  later({ ...d, env: { ...d.env, HFY_LIMIT_HOST_KEY: KEY } }, args).then((r) => {
    assert.ok(r.status === 0 || r.status === 3, r.stderr);
    return r.stdout.startsWith("{") ? JSON.parse(r.stdout) : { text: r.stdout };
  });
const open = async (settings: object = {}): Promise<Desk> => {
  const d = desk({ "a.ts": "let a = 1;\n" }, { reference_rate: 0, ...settings });
  await host(d, "start", "--task", "t");
  return d;
};

test("a task from start to end: plan, too large, sent back once, accepted as it stands", async () => {
  const d = await open();
  assert.match(d.json("start", "--task", "t").message, /a size plan is expected/);
  assert.equal(d.run("status").stdout, "Size so far: 0 units of code. No size plan yet.\n");
  assert.match(d.run("plan", "--units", "4000", "--kind", "feature").stdout, /^Size plan recorded: 4,000 units, kind feature\. Budget for this task: 2,000 units/);
  assert.match(d.json("start", "--task", "t").message, /^Size plan of the current task: budget 2,000/);
  put(d.dir, { "b.ts": units(2400) });
  assert.equal(d.run("status").stdout, "Size so far: 2,400 units of code. Budget 2,000; refused above 2,600.\n");
  assert.equal(d.run("replan", "--units", "6000", ...why).stdout, "Replan granted. Budget 3,000; a write that takes the count above 3,900 is refused.\n");
  put(d.dir, { "b.ts": units(4300) });
  const first = d.run("check");
  const v = JSON.parse(first.stdout);
  assert.deepEqual([first.status, v.verdict, v.reasons, v.estimate, v.counted, v.over_by], [3, "send_back", ["size"], 4000, 4300, 1300]);
  assert.match(v.message, /^Size check: this task added 4,300 units/);
  const second = d.run("check");
  assert.deepEqual([second.status, JSON.parse(second.stdout).verdict], [0, "accept"]);
  assert.match(d.json("close").summary, /over its own estimate by 300\. Refusals 0\. Sent back once\. Replanned from 4,000 to 6,000\./);
  const line = JSON.parse(readFileSync(join(d.records(), "ledger.jsonl"), "utf8"));
  assert.deepEqual([line.first_cap, line.send_backs_used, line.replan.reason, line.plan_chained, line.writes], [4000, 1, why[1], null, { tool: 0, shell: 0 }]);
  for (const args of [["plan", "--units", "9"], ["replan", "--units", "9", ...why], ["except", ...why]]) assert.deepEqual([d.run(...args, "--task", "t").status, /is closed/.test(d.run(...args, "--task", "t").stderr)], [2, true]);
  assert.equal(d.json("check", "--task", "t").verdict, "accept");
});

test("an exception with tests is granted, and nothing lifts the limit above the first estimate", async () => {
  const d = await open();
  d.run("plan", "--units", "4000");
  put(d.dir, { "b.ts": units(2500), "b.test.ts": units(900) });
  assert.equal(d.run("except", ...why).stdout, "Exception granted. Writes are refused above 4,000.\n");
  assert.equal(d.run("replan", "--units", "6000", ...why).stdout, "Replan granted. Budget 3,000; a write that takes the count above 4,000 is refused.\n");
  for (const args of [["except", ...why], ["replan", "--units", "6000", ...why], ["plan", "--units", "6000"], ["except", ...why]]) d.run(...args);
  assert.equal(d.json("status", "--json").refuse_above, 4000);
});

test("in a reference run and in mode show nothing is limited, and both say so", async () => {
  for (const [settings, says] of [[{ reference_rate: 2 }, /reference run: nothing is limited/], [{ mode: "show" }, /Nothing is limited in this task/]] as const) {
    const d = await open(settings);
    if ("reference_rate" in settings) {
      d.json("close");
      assert.equal(d.json("start", "--task", "u").reference, true);
    }
    assert.match(d.run("plan", "--units", "400").stdout, says);
    put(d.dir, { "b.ts": `${units(5000)}todo!();\n` });
    assert.equal(d.json("check").verdict, "pass");
    assert.match(d.run("except", ...why).stderr, /nothing is limited/);
    assert.match(d.json("close").summary, /othing was limited/);
  }
});

test("R-S5: a settings file in the repository changes no limit, and its paths count only while the person trusts it", async () => {
  const d = await open({ host_key: KEY });
  await host(d, "close");
  const next = async (id: string): Promise<unknown[]> => {
    const s = await host(d, "start", "--task", id);
    put(d.dir, { "legacy/x.ts": units(500, id) });
    d.run("plan", "--units", "4000");
    const v = await host(d, "close");
    return [v.budget, v.counted, s.notes.includes("repo-settings-untrusted")];
  };
  put(d.dir, { ".hfy-limit.json": '{"share_large":1,"uncounted_paths":["legacy"],"host_key":"0123456789abcdef"}' });
  assert.deepEqual(await next("a"), [2000, 500, true]);
  assert.match((await host(d, "trust")).text, /^Trusted: [0-9a-f]{64}\n$/);
  assert.deepEqual(await next("b"), [2000, 0, false]);
  assert.match((await host(d, "status", "--task", "b")).text, /The lists of paths in \.hfy-limit\.json were used\./);
  put(d.dir, { ".hfy-limit.json": '{"uncounted_paths":["legacy","src"]}' });
  assert.deepEqual(await next("c"), [2000, 500, true]);
  // Writing the record of trust by hand does not do it.
  put(d.records(), { "trust.json": JSON.stringify({ v: 1, sha256: "x" }) });
  assert.deepEqual(await next("d"), [2000, 500, true]);
});

const PERSON = [["raise", "--units", "1000", "--reason", "x"], ["forgive", "--paths", "b.ts"], ["trust"]];

test("R-S6: raise, forgive and trust are refused to a caller with no terminal and no key", async () => {
  for (const settings of [{}, { host_key: KEY }]) {
    const d = await open(settings);
    d.run("plan", "--units", "4000");
    put(d.dir, { ".hfy-limit.json": "{}", "b.ts": units(100) });
    for (const args of PERSON) {
      for (const key of [undefined, "", "wrong-key-wrong-key", ...("host_key" in settings ? [] : [KEY])]) {
        const r = await later({ ...d, env: { ...d.env, HFY_LIMIT_HOST_KEY: key } }, args);
        assert.deepEqual([r.status, r.stdout, r.stderr], [2, "", denied], args[0]);
      }
    }
    const s = d.json("status", "--json");
    assert.deepEqual([s.first_cap, s.counted, existsSync(join(d.records(), "trust.json"))], [4000, 100, false]);
  }
});

test("settings of the agent's own, with a key of its own, open nothing", async () => {
  const d = await open({ host_key: KEY });
  d.run("plan", "--units", "4000");
  put(d.dir, { ".hfy-limit.json": "{}" });
  const mine = tmp();
  put(mine, { "hfy-limit/config.json": JSON.stringify({ host_key: "a-key-of-my-very-own", share_large: 0.75 }) });
  const agent = { ...d, env: { ...d.env, XDG_CONFIG_HOME: mine, HFY_LIMIT_HOST_KEY: "a-key-of-my-very-own" } };
  // Nor can it end its task, begin a second one, or use up the send-back, once the host has a key.
  for (const args of [...PERSON, ["close"], ["check"], ["check", "--final"], ["start", "--task", "mine"]]) {
    for (const who of [agent, d]) {
      const r = await later(who, args);
      assert.deepEqual([r.status, r.stderr], [2, denied], args.join(" "));
    }
  }
  assert.deepEqual([d.json("status", "--json").budget, d.json("status", "--json").notes], [2000, []]);
  // What is open to it still is.
  assert.equal((await later(agent, ["plan", "--units", "9000", "--json"])).stdout, d.run("plan", "--units", "1", "--json").stdout);
});

test("the person at a terminal needs no key", { skip: process.platform !== "linux" || spawnSync("script", ["--version"]).status !== 0 }, async () => {
  const d = await open();
  d.run("plan", "--units", "4000");
  const r = spawnSync("script", ["-qec", `"${process.execPath}" --no-warnings "${CLI}" raise --units 1000 --reason more --repo "${d.dir}"`, "/dev/null"], { env: d.env, encoding: "utf8", input: "" });
  assert.match(r.stdout, /"raised":1000,"first_cap":5000/);
});

test("what the person did is in the line the person sees", async () => {
  const d = await open({ host_key: KEY });
  assert.match((await later({ ...d, env: { ...d.env, HFY_LIMIT_HOST_KEY: KEY } }, PERSON[0] as string[])).stderr, /there is no size plan yet/);
  d.run("plan", "--units", "4000");
  put(d.dir, { "gen/x.ts": units(9000), "b.ts": units(100, "b"), "c.ts": units(50, "c") });
  assert.deepEqual((await host(d, "forgive", "--paths", "./gen/", "c.ts")).forgiven, ["gen", "c.ts"]);
  assert.deepEqual(await host(d, "raise", "--units", "1000", "--reason", "more was asked for"), { v: 1, task: "t", raised: 1000, first_cap: 5000, cap: 5000, budget: 2500, refuse_above: 3250, send_back_above: 4500 });
  for (const bad of ["..", "../x", "/etc", ".", "", "a/../b"]) await assert.rejects(host(d, "forgive", "--paths", bad), /not a path/);
  const v = await host(d, "close");
  assert.equal(v.counted, 100);
  assert.match(v.summary, /Left out of the count on request: gen\. Left out of the count on request: c\.ts\. The limit was raised by 1,000\./);
});

test("R-S8: twenty raises at the same moment all count", async () => {
  const d = await open({ host_key: KEY });
  d.run("plan", "--units", "4000");
  d.env.HFY_LIMIT_HOST_KEY = KEY;
  const all = await together(d, Array.from({ length: 20 }, () => PERSON[0] as string[]));
  assert.deepEqual(all.filter((r) => r.status !== 0).map((r) => r.stderr), []);
  assert.deepEqual([d.json("status", "--json").first_cap, d.json("status", "--json").notes], [24_000, ["raised:20000"]]);
});

test("a claim made while the files are forgiven or the task is closed is judged on what holds then", async () => {
  const d = await open({ host_key: KEY });
  d.run("plan", "--units", "3000");
  put(d.dir, { "b.ts": units(1000), "gen.ts": units(9000, "g") });
  d.env.HFY_LIMIT_HOST_KEY = KEY;
  const all = await together(d, [["forgive", "--paths", "gen.ts"], ["check"], ["check"], ["replan", "--units", "4500", ...why], ["status", "--json"], ["close"]]);
  for (const r of all) assert.ok([0, 3].includes(r.status as number) || /closed|no open task/.test(r.stderr), r.stderr);
  const v = d.json("close", "--task", "t");
  assert.ok(v.counted === 1000 || !v.notes.includes("forgiven:gen.ts"));
  assert.equal(readFileSync(join(d.records(), "ledger.jsonl"), "utf8").trim().split("\n").length, 1);
});

test("numbers, kinds and reasons that are not what they should be", async () => {
  const d = await open();
  for (const args of [["plan"], ["plan", "--units", "0"], ["plan", "--units", "-5"], ["plan", "--units", "1e9"], ["plan", "--units", "10000001"], ["plan", "--units", "40.5"], ["plan", "--units", "400", "--kind", "small"], ["plan", "--units", "400", "--chained"],
    ["replan", "--units", "400", ...why], ["except", ...why], ["except", "--reason", "short"], ["check", "--final", "yes"]]) {
    const r = d.run(...args);
    assert.deepEqual([r.status, r.stdout, r.stderr.trim().split("\n").length], [2, "", 1], args.join(" "));
  }
  d.run("plan", "--units", "400");
  assert.match(d.run("except", "--reason", " ".repeat(30)).stderr, /at least 20 characters/);
  assert.equal(d.run("except", ...why).stdout, "No exception is needed: the count is within the line.\n");
  assert.equal(d.run("replan", "--units", "400", ...why).stdout, "Replan refused: too-early.\n");
  d.env.HFY_LIMIT = "0";
  assert.equal(d.run("plan", "--units", "9000").stdout, '{"v":1,"enabled":false}\n');
});

test("protect and protect_golf decide which findings stop work", async () => {
  const golf = "a;b;c;d;\n".repeat(3);
  for (const [settings, file, want] of [[{}, "todo!();\n", 3], [{ protect: false }, "todo!();\n", 0], [{}, golf, 0], [{ protect_golf: true }, golf, 3], [{ max_send_backs: 0 }, "todo!();\n", 0]] as const) {
    const d = await open(settings);
    put(d.dir, { "b.ts": file });
    assert.equal(d.run("check").status, want, JSON.stringify(settings));
  }
});

test("R-T3: check at the end of a task in a repository of 10,000 files takes under 3 seconds", async () => {
  const dir = repo(Object.fromEntries(Array.from({ length: 10_000 }, (_, i) => [`d${i % 100}/f${i}.ts`, `let v${i} = ${i};\n`])));
  const d = { ...desk(), dir };
  await host(d, "start", "--task", "t");
  put(dir, Object.fromEntries(Array.from({ length: 50 }, (_, i) => [`d${i}/f${i}.ts`, units(50, `n${i}_`)])));
  const t = performance.now();
  const v = await host(d, "check");
  const ms = performance.now() - t;
  assert.equal(v.counted, 2500);
  assert.ok(ms < 3000, `${ms} ms`);
  assert.equal(git(dir, "status", "--short").split("\n").length, 50);
  commit(dir);
  assert.equal((await host(d, "check")).counted, 2500);
});
