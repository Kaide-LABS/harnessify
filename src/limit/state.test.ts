// Baseline, records and ledger: R-M11, R-M12, R-S1 to R-S4 and R-S8 to R-S10 of docs/writing-limit/SPEC.md section 10, through the command itself.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync, readFileSync, readdirSync, statSync, utimesSync } from "node:fs";
import { join } from "node:path";
import { alone } from "./state.ts";
import { desk, git, print, put, tmp, together } from "./testkit.ts";
import { DEADLINE } from "./tree.ts";

const posix = process.platform !== "win32";
const show = { mode: "show" };
const lines = (dir: string): Record<string, any>[] => readFileSync(join(dir, "ledger.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));

test("in a hook the lock is not waited for longer than the hook has, and a second at the least", () => {
  const dir = tmp();
  put(dir, { lock: "another" });
  try {
    for (const [left, least, most] of [[2000, 1900, 4000], [-1000, 900, 3000]] as const) {
      DEADLINE.at = Date.now() + left;
      const from = Date.now();
      assert.throws(() => alone(dir, () => 0), /another hfy-limit command is at work/);
      const took = Date.now() - from;
      assert.ok(took >= least && took < most, `${left}: ${took}`);
    }
  } finally {
    DEADLINE.at = Infinity;
  }
});

test("a command that waits in a queue that moves gets its turn, though it takes longer than one stuck lock is waited for", async () => {
  const dir = tmp();
  // others take the lock one after the other for 6.5 seconds
  const others = spawn(process.execPath, ["-e", `const fs = require("fs"); const lock = process.argv[1]; const from = Date.now();
    const next = () => { fs.rmSync(lock, { force: true }); if (Date.now() - from > 6500) return; fs.writeFileSync(lock, "another", { flag: "wx" }); if (Date.now() - from < 100) console.log("on"); setTimeout(next, 400); }; next();`, join(dir, "lock")], { stdio: ["ignore", "pipe", "ignore"] });
  await once(others.stdout, "data");
  assert.equal(alone(dir, () => "mine"), "mine");
  others.kill();
});

test("R-M11: a file not changed since the start adds 0, whether it was clean, dirty or untracked", () => {
  const d = desk({ "clean.ts": "a();\n", "dirty.ts": "b();\n", "gone.ts": "c();\n" }, show);
  put(d.dir, { "dirty.ts": "b();\nmine(1);\n", "untracked ü.ts": "new_one();\n", "gone.ts": null });
  d.json("start", "--task", "t");
  const m = d.json("status", "--json");
  assert.deepEqual([m.counted, m.files, m.notes], [0, [], []]);
  // Each of them is still watched.
  put(d.dir, { "clean.ts": "a();\nx();\n", "dirty.ts": "b();\nmine(1);\ny();\n", "untracked ü.ts": "new_one();\nz();\n", "gone.ts": "c();\n" });
  const files = d.json("status", "--json").files.map((f: any) => [f.path, f.added]);
  assert.deepEqual(files, [["clean.ts", 4], ["dirty.ts", 4], ["gone.ts", 4], ["untracked ü.ts", 4]]);
});

test("R-M12 and R-S2: no command changes a file in the tree or in .git, or adds a ref", () => {
  const key = "0123456789abcdef";
  const d = desk({ "a.ts": "a();\n", "b.ts": "b();\n" }, { host_key: key });
  d.env.HFY_LIMIT_HOST_KEY = key;
  put(d.dir, { "a.ts": "c();\n", "n.ts": "d();\n" });
  utimesSync(join(d.dir, "b.ts"), 1, 1); // git would like to write down the new time
  const all = (): unknown => [print(d.dir), git(d.dir, "for-each-ref")];
  const before = all();
  const why = ["--reason", "a reason of twenty characters"];
  for (const args of [["start", "--task", "t"], ["plan", "--units", "400"], ["replan", "--units", "400", ...why], ["except", ...why], ["raise", "--units", "9", ...why], ["forgive", "--paths", "x"], ["status"], ["status", "--json"], ["check"], ["close"]]) {
    assert.equal(d.run(...args).status, 0);
    assert.deepEqual(all(), before, args.join(" "));
  }
});

test("R-S1: with the feature off every command says so and creates nothing", () => {
  const d = desk();
  d.env.HFY_LIMIT = "";
  for (const args of [["start", "--task", "t"], ["status"], ["close"]]) assert.deepEqual([d.run(...args).stdout, readdirSync(d.home)], ['{"v":1,"enabled":false}\n', ["config"]]);
  d.settings({ enabled: true });
  assert.equal(d.run("start", "--task", "t").status, 0);
  d.env.HFY_LIMIT = "0"; // the environment wins
  assert.equal(d.run("status").stdout, '{"v":1,"enabled":false}\n');
});

test("R-S3: after a task is closed no record holds what a file said", () => {
  const d = desk({ "a.ts": "MARKER_one();\n" }, show);
  put(d.dir, { "a.ts": "MARKER_two();\n", "b.ts": "MARKER_three();\n" });
  d.env.MARKER_env = "MARKER_env";
  d.json("start", "--task", "t");
  put(d.dir, { "b.ts": "// TODO MARKER_four\n", "package.json": '{"x":"MARKER"}' });
  d.json("status", "--json");
  d.json("close");
  const files = Object.keys(print(d.home));
  assert.ok(files.length >= 3);
  for (const f of files) assert.ok(!readFileSync(f, "utf8").includes("MARKER"), f);
});

test("R-S4: only the owner can read the records", { skip: !posix }, () => {
  const d = desk({ "a.ts": "a();\n" }, show);
  put(d.dir, { "b.ts": "b();\n" });
  for (const args of [["start", "--task", "t"], ["close"], ["start", "--task", "u"]]) {
    d.json(...args);
    let n = 0;
    for (const e of readdirSync(join(d.home, "state"), { recursive: true, withFileTypes: true })) {
      assert.equal(statSync(join(e.parentPath, e.name)).mode & 0o777, e.isDirectory() ? 0o700 : 0o600, e.name);
      n++;
    }
    assert.ok(n >= 5);
  }
});

test("R-S8: twenty commands at the same moment lose nothing", async () => {
  const d = desk({ "a.ts": "a();\n" }, show);
  const started = await together(d, Array.from({ length: 20 }, (_, i) => ["start", "--task", `t${i}`]));
  assert.deepEqual(started.map((r) => r.stderr).filter((e) => e !== ""), []);
  const dir = d.records();
  const tasks = readdirSync(join(dir, "tasks")).map((f) => JSON.parse(readFileSync(join(dir, "tasks", f), "utf8")));
  assert.equal(tasks.length, 20);
  // Each start wrote a note into the record of every other task that was there.
  assert.ok(tasks.every((t) => t.notes.includes("shared-tree") && t.starting === null && t.baseline !== null));
  const closed = await together(d, Array.from({ length: 20 }, (_, i) => ["close", "--task", `t${i % 10}`]));
  assert.ok(closed.every((r) => r.status === 0), closed.map((r) => r.stderr).join(""));
  assert.deepEqual(lines(dir).map((l) => l.task).sort(), Array.from({ length: 10 }, (_, i) => `t${i}`));
  assert.ok(!d.json("start", "--task", "after").notes.includes("ledger-changed"));
  assert.deepEqual(readdirSync(dir).sort(), ["base", "ledger.jsonl", "ledger.last", "tasks"]);
});

test("one task started twenty times at once is started once, and its baseline is that of the first", async () => {
  const d = desk({ "a.ts": "a();\n" }, show);
  const all = await together(d, Array.from({ length: 20 }, () => ["start", "--task", "t"]));
  const fresh = all.filter((r) => r.status === 0 && !JSON.parse(r.stdout).notes.includes("resumed"));
  assert.equal(fresh.length, 1);
  for (const r of all) assert.ok(r.status === 0 || /is being started/.test(r.stderr), r.stderr);
  put(d.dir, { "a.ts": "a();\nb();\n" });
  assert.deepEqual(d.json("start", "--task", "t").notes, ["resumed"]);
  assert.equal(d.json("status", "--json").counted, 4);
});

test("R-S9: a setting that is unknown, of the wrong kind or out of range stops every command and is named", () => {
  const bad: [object, string][] = [[{ shares: 1 }, "shares"], [{ mode: "off" }, "mode"], [{ share_large: 0.2 }, "share_large"], [{ ceilings: { fixes: 500 } }, "ceilings"], [{ repos: { "/x": { slack_units: -1 } } }, "slack_units"], [{ share_large: 0.9 }, "share_large"], [{ counted_paths: ["../x"] }, "counted_paths"]];
  for (const [settings, key] of bad) {
    const d = desk(undefined, settings);
    for (const args of [["start", "--task", "t"], ["status"], ["close"]]) {
      const r = d.run(...args);
      assert.deepEqual([r.status, r.stdout, r.stderr.includes(`"${key}"`), r.stderr.trim().split("\n").length], [2, "", true, 1], r.stderr);
    }
  }
  const d = desk();
  put(d.home, { "config/hfy-limit/config.json": "{" });
  assert.match(d.run("status").stderr, /not readable JSON/);
});

test("settings: those for one folder win there, and a task keeps those it started with", () => {
  const d = desk({ "legacy/a.ts": "a();\n" }, show);
  d.settings({ mode: "show", uncounted_paths: ["other"], repos: { [d.dir]: { uncounted_paths: ["legacy"] } } });
  d.json("start", "--task", "t");
  d.settings({ mode: "show" });
  put(d.dir, { "legacy/a.ts": "b();\n", "other/a.ts": "c();\n" });
  const m = d.json("close");
  assert.deepEqual([m.counted, m.size.uncounted.added], [4, 4]);
});

test("R-S10: close writes one line and deletes the copies; closing twice writes nothing", () => {
  const d = desk({ "a.ts": "a();\n" }, show);
  put(d.dir, { "b.ts": "b();\n" });
  d.json("start", "--task", "t");
  const dir = d.records();
  assert.ok(readdirSync(join(dir, "base/t")).length > 0);
  put(d.dir, { "a.ts": "a();\nc();\n" });
  const first = d.json("close");
  put(d.dir, { "a.ts": "a();\nc();\nd();\n" });
  assert.deepEqual(d.json("close", "--task", "t"), first);
  assert.deepEqual(d.json("status", "--task", "t", "--json").counted, 4);
  assert.deepEqual([lines(dir).length, existsSync(join(dir, "base/t"))], [1, false]);
  const [line] = lines(dir);
  for (const key of ["v", "task", "enabled", "mode", "verdict", "counted", "code_nc", "comments", "fetched", "size", "charges", "findings", "new_dependencies", "notes", "closed_at", "agent", "agent_version", "counter", "duration_s"]) assert.ok(key in (line as object), key);
  for (const key of ["files", "message", "summary"]) assert.ok(!(key in (line as object)), key);
  assert.match(d.run("start", "--task", "t").stderr, /is closed/);
});

test("mode show from start to end, and the errors around it", () => {
  const d = desk({ "a.ts": "a();\n" }, show);
  assert.deepEqual([d.run("status").status, d.run("status").stderr], [2, "hfy-limit: no open task\n"]);
  assert.equal(d.json("start", "--task", "t").message, "This project measures how much code each task adds. Nothing is limited.");
  put(d.dir, { "a.ts": "a();\nb();\n", "a.test.ts": "it('x');\n", "r.md": "one two\n", "x.csv": "1,2\n" });
  assert.equal(d.run("status").stdout, "Size so far: 4 units of code. Nothing is limited.\n");
  assert.equal(d.json("close").summary, "hfy-limit: 4 units of code. Nothing was limited. Not limited: 7 units in tests, 2 in docs, 3 in data and config. Findings: none.");
  for (const args of [["start"], ["start", "--task", ".."], ["start", "--task", "a/b"], ["start", "--task", "con"], ["start", "--task", "a."], ["start", "--task", "x", "--foo", "1"], ["close"], ["close", "--task"], ["nope"]]) {
    const r = d.run(...args);
    assert.deepEqual([r.status, r.stdout, r.stderr.trim().split("\n").length], [2, "", 1], args.join(" "));
  }
});

test("limits of the baseline: too many files, large files and files with secrets", () => {
  const many = desk({ "a.ts": "a();\n" }, show);
  put(many.dir, Object.fromEntries(Array.from({ length: 2001 }, (_, i) => [`f${i}.ts`, "x\n"])));
  const s = many.json("start", "--task", "t");
  assert.deepEqual([s.notes, /did not run \(more than 2000 files/.test(s.message)], [["count-failed:more than 2000 files or 50 MB are not committed", "unmeasured"], true]);
  assert.match(readFileSync(join(many.records(), "errors.log"), "utf8"), /task t: more than 2000 files/);
  const v = many.json("close");
  assert.deepEqual([v.verdict, v.counted, v.notes, v.summary], ["pass", null, s.notes, "hfy-limit: the size of this task is not known: not measured. The count failed: more than 2000 files or 50 MB are not committed."]);

  const d = desk({ "a.ts": "a();\n" }, show);
  put(d.dir, { ".env.local": "KEY=hunter2\n", "sub/id_rsa": "hunter2\n", "big.ts": Buffer.alloc(5_000_001, "x ") });
  assert.deepEqual(d.json("start", "--task", "t").notes.sort(), ["skipped:.env.local", "skipped:big.ts", "skipped:sub/id_rsa"]);
  for (const f of Object.keys(print(d.home))) assert.ok(!readFileSync(f, "utf8").includes("hunter2"));
  put(d.dir, { ".env.local": "KEY=other\n" });
  assert.equal(d.json("status", "--json").counted, 0);
});

test("a plain folder is measured by its files, and folders of tools are passed over", () => {
  const d = desk(null, show);
  put(d.dir, { "a.ts": "a();\n", "node_modules/x/i.js": "x();\n", "sub/b.ts": "b();\n" });
  d.json("start", "--task", "t");
  put(d.dir, { "a.ts": "a();\nc();\n", "node_modules/x/j.js": "y();\n", "sub/b.ts": null, "n.ts": "d();\n" });
  const m = d.json("status", "--json");
  assert.deepEqual([m.counted, m.size.code.removed], [8, 4]);
  // Git arriving during the task changes nothing.
  git(d.dir, "init", "-q");
  assert.equal(d.json("close").counted, 8);
});
