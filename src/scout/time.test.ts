// Where the time of a question goes, and that hfy does not wait longer for the scout's program than it must.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { back, config } from "./back.ts";
import { timeLine } from "./find.ts";
import { GOOD, WIDE, program, project } from "./findkit.ts";
import { HfyIndex, SCHEMA_VERSION } from "../index.ts";
import { desk } from "./testkit.ts";

const wrap = (body: string): string => `const say = console.log; console.log = (t) => say(JSON.stringify({ result: t, total_cost_usd: 0, duration_api_ms: 40, usage: { output_tokens: 90, output_tokens_details: { thinking_tokens: 60 } } }));${body}`;
const open = (body: string): ReturnType<typeof desk> => {
  const d = desk(project());
  program(d, body);
  assert.equal(d.hfy("scout", "on", "--yes").status, 0);
  return d;
};

test("--verbose has one line about the time before the last, --json holds it, and without them nothing is said", () => {
  const d = open(wrap(GOOD));
  const usual = d.hfy("find", WIDE);
  assert.match(usual.stdout, /scout=used/);
  assert.doesNotMatch(usual.stdout + usual.stderr, /^time:/m);
  const loud = d.hfy("find", `${WIDE} again`, "--verbose").stdout.trimEnd().split("\n");
  assert.equal(loud.filter((l) => l.startsWith("time: ")).length, 1);
  assert.match(loud.at(-2) as string, /^time: \d+\.\d s in all; plain code \d+\.\d s; scout \d+\.\d s, calls: 2: \d+\.\d s \(model 0\.0 s, start and end \d+\.\d s, 90 tokens written, 60 of them thinking\); /);
  assert.match(loud.at(-3) as string, /^picks: \d+ given by the cheap model, 0 refused$/);
  const { time, picks } = JSON.parse(d.hfy("find", `${WIDE} once more`, "--json").stdout);
  assert.ok(picks.given > 0 && picks.refused === 0);
  assert.equal(time.calls.length, 2);
  assert.deepEqual(time.calls[0].model, { ms: 40, out: 90, thinking: 60 });
  assert.equal(time.all, time.plain + time.scout);
  assert.equal(time.scout, time.calls[0].ms + time.calls[1].ms);
  assert.ok(time.plain > 0 && time.scout > 0);
  assert.match(d.hfy("find", WIDE, "--verbose").stdout, /^time: .*; scout 0\.0 s, calls: 0\nsearched [^\n]*\n$/m, "a known answer asks nobody");
});

test("a version that does not say how much was thinking: the line says nothing of it, one start or two", () => {
  const silent = open(wrap(GOOD).replace(/, output_tokens_details: \{[^}]*\}/, ""));
  const r = silent.hfy("find", WIDE, "--verbose").stdout;
  assert.match(r, /90 tokens written\); /);
  assert.doesNotMatch(r, /thinking/);
  assert.equal(JSON.parse(silent.hfy("find", `${WIDE} again`, "--json").stdout).time.calls[0].model.thinking, null);
  const model = { ms: 40, out: 90 };
  assert.match(timeLine({ all: 50, plain: 0, scout: 50, calls: [{ ms: 50, model: { ...model, thinking: 0 } }] }), /90 tokens written, 0 of them thinking\)/, "a version that says 0 is passed on");
});

/** Every second counts as a thousand, so that any update takes long. */
const LONG = "--import data:text/javascript,const%20now=performance.now.bind(performance);performance.now=()=>now()*1000";
test("an index that takes longer than a second to build or renew says so once and why, on stderr alone", async () => {
  const d = desk(project());
  const plain = d.hfy("find", WIDE, "--json");
  assert.equal(plain.stderr, "", "a quick one says nothing");
  const slow = { ...d.env, NODE_OPTIONS: LONG };
  const go = (...args: string[]): Promise<{ stdout: string; stderr: string }> =>
    new Promise((done) => {
      const p = spawn(process.execPath, ["--no-warnings", join(import.meta.dirname, "../cli.ts"), ...args], { cwd: d.dir, env: slow });
      const out = { stdout: "", stderr: "" };
      for (const k of ["stdout", "stderr"] as const) p[k].on("data", (b) => (out[k] += b));
      p.on("close", () => done(out));
    });
  const answered = (text: string): object => ({ ...JSON.parse(text), time: null });
  const index = join(d.dir, ".hfy");
  const of: [() => void, RegExp][] = [
    [() => rmSync(index, { recursive: true }), /^hfy: building the index of this project, which has none yet\. [^\n]*\n$/],
    [() => d.put({ "src/lone/lone0.js": "export const other = 1;\n" }), /^hfy: (?:renewing the index: files of this project are new or have changed|looking through \d+ files for changes)[^\n]*\n$/],
    [() => {
      const ix = new HfyIndex(d.dir);
      ix.db.exec(`UPDATE meta SET v = '${Number(SCHEMA_VERSION) - 1}' WHERE k = 'schema'`);
      ix.close();
    }, /^hfy: building the index of this project anew: the one that is there was made by another version of hfy\. [^\n]*\n$/],
  ];
  for (const [make, said] of of) {
    make();
    const r = await go("find", WIDE, "--json");
    assert.match(r.stderr, said);
    assert.deepEqual(answered(r.stdout), answered(d.hfy("find", WIDE, "--json").stdout), "the answer is the same");
  }
  assert.equal((await go("find", WIDE, "--no-update")).stderr, "");
});

test("while another hfy holds the index, find says that it waits", async () => {
  const d = desk(project());
  const ix = new HfyIndex(d.dir);
  try {
    ix.db.exec("BEGIN IMMEDIATE");
    const p = d.later("find", WIDE);
    await new Promise((ok) => setTimeout(ok, 5000));
    ix.db.exec("COMMIT");
    const r = await p;
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stderr, "hfy: waiting: another hfy is building or renewing the index of this project now.\n");
  } finally {
    ix.close();
  }
});

test("a call that fails is counted, and one that tells nothing of its model has no such part", () => {
  const d = open("process.exit(3);");
  assert.match(d.hfy("find", WIDE, "--verbose").stdout, /scout=failed[^]*\ntime: .* calls: 1: \d+\.\d s\nsearched [^\n]*\n$/);
  assert.equal(timeLine({ all: 1500, plain: 1500, scout: 0, calls: [] }), "time: 1.5 s in all; plain code 1.5 s; scout 0.0 s, calls: 0\n");
});

test("a whole answer does not wait for what the program left behind with its output open", async () => {
  const d = desk();
  const file = join(d.base, "leaves.cjs");
  // the helper holds the same output for 6 s; it runs outside the test's folder, which Windows could not take away while the helper stands in it
  writeFileSync(file, `const { spawn } = require("child_process"); process.stdin.resume().on("end", () => {
  spawn(process.execPath, ["-e", "setTimeout(() => {}, 6000)"], { stdio: ["ignore", "inherit", "ignore"], detached: true, cwd: ${JSON.stringify(tmpdir())} }).unref();
  process.stdout.write(JSON.stringify({ result: "x".repeat(200000), total_cost_usd: 0 }), () => process.exit(0));
});`);
  const t = performance.now();
  const a = await back({ ...config("/none"), command: [process.execPath, file] }, d.dir)("PROMPT", 20_000);
  assert.equal(a.text.length, 200_000, "nothing of a long answer is lost");
  assert.ok(performance.now() - t < 5000, `${performance.now() - t}`);
});

test("how long a .cmd file takes beside the program itself", { skip: process.platform !== "win32" }, async (t) => {
  const d = desk();
  const folder = join(d.base, "npm");
  mkdirSync(folder);
  const file = join(folder, "answer.cjs");
  writeFileSync(file, 'process.stdin.resume().on("end", () => console.log("hello"));');
  writeFileSync(join(folder, "scout.cmd"), `@ECHO off\r\n"${process.execPath}" "${file}" %*\r\n`);
  const ways = { "the program itself": [process.execPath, file], "through cmd.exe": [join(folder, "scout.cmd")] };
  const took: Record<string, number[]> = {};
  for (let i = 0; i < 7; i++) for (const [name, command] of Object.entries(ways)) {
    const from = performance.now();
    assert.equal((await back({ ...config("/none"), command }, d.dir)("PROMPT", 20_000)).text.trim(), "hello");
    (took[name] ??= []).push(performance.now() - from);
  }
  for (const [name, all] of Object.entries(took)) t.diagnostic(`${name}: median ${Math.round(all.sort((a, b) => a - b)[3] as number)} ms, slowest ${Math.round(all[6] as number)} ms`);
});
