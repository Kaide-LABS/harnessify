import { test } from "node:test";
import assert from "node:assert/strict";
import { appendFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { readRecords, shellLooksOnly, listFiles, readFile } from "./cost/records.js";
import { loadPrices, printable } from "./cost/prices.js";
import { report } from "./cost/report.js";
import { summary } from "./cost/text.js";
import { helperCost, HELPER } from "./cost/owner.js";
import { watchLine } from "./cost/watch.js";
import { answer, at, call, madeUp, result, said, T0, write } from "./cost.fixtures.ts";

const prices = loadPrices();
const folder = () => mkdtempSync(join(tmpdir(), "hfy-cost-"));
async function reportOf(records: unknown[], end = "\n") {
  const root = folder();
  write(root, "p/s1.jsonl", records, end);
  try {
    return report(await readRecords(root), prices);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}
const near = (actual: number, expected: number, what = "") => assert.ok(Math.abs(actual - expected) < 1e-9, `${what}: ${actual}, expected ${expected}`);

// Four requests, worked out by hand at the list prices (dollars per million tokens: Opus 4/20/0.20/8, Sonnet 2/10/0.10/4).
const four = [
  answer("a", 0, { in: 1000, w1: 30000, out: 500 }), //  0.004 + 0.24 + 0.01                  = 0.254
  answer("b", 60, { read: 31000, w1: 2000, out: 100 }), //  0.0062 + 0.016 + 0.002              = 0.0242
  answer("c", 7260, { w1: 34000, out: 100 }), //  33,000 again 0.264 + 1,000 new 0.008 + 0.002 = 0.274
  answer("d", 7320, { w1: 35000, out: 100 }, [], "claude-sonnet-5-6"), // 34,000 again 0.136 + 0.004 + 0.001 = 0.141
];

test("shares of cost, worked by hand", async () => {
  const r = await reportOf(four);
  near(r.all.cost, 0.6932, "total");
  near(r.all.share.input, 0.004, "input");
  near(r.all.share.storeNew, 0.24 + 0.016 + 0.008 + 0.004, "new");
  near(r.all.share.storeAgainPause1h, 0.264, "pause");
  near(r.all.share.storeAgainModel, 0.136, "model change");
  near(r.all.share.read, 0.0062, "read");
  near(r.all.share.output, 0.015, "output");
  near(r.byModel["claude-sonnet-5-6"].all.cost, 0.141, "per model");
  assert.equal(r.all.requests, 4);
  assert.equal(r.withoutLargest.cost, 0);
});

test("a pause of ten minutes and one of over an hour are told apart", async () => {
  const r = await reportOf([
    answer("a", 0, { w5: 1000 }),
    answer("b", 600, { w5: 1100 }), // 1,000 again after 10 minutes
    answer("c", 4200, { w5: 1200 }), // 1,100 again after exactly 1 hour: still the shorter class
    answer("d", 7801, { w5: 1300 }), // 1,200 again after 1 hour and 1 second
  ]);
  near(r.all.share.storeAgainPause5m, 2100 * 5e-6);
  near(r.all.share.storeAgainPause1h, 1200 * 5e-6);
});

test("several lines of one answer count once, with the last usage; a resumed file counts nothing twice", async () => {
  const root = folder();
  const lines = [
    answer("a", 0, { w1: 1000, out: 1 }, [{ type: "text", text: "one" }]),
    answer("a", 0, { w1: 1000, out: 500 }, [{ type: "text", text: "two" }]),
  ];
  write(root, "p/s1.jsonl", lines);
  write(root, "p/s2.jsonl", [...lines, answer("b", 90, { read: 1000, w1: 600, out: 10 }, [], "claude-opus-5-6", { sessionId: "s2" })]);
  const r = report(await readRecords(root), prices);
  assert.equal(r.all.requests, 2);
  assert.equal(r.all.tokens.output, 510);
  near(r.all.cost, (1000 * 8 + 500 * 20 + 1000 * 0.2 + 600 * 8 + 10 * 20) / 1e6);
  assert.equal(r.all.share.storeAgainOther, 0);
  rmSync(root, { recursive: true, force: true });
});

test("Haiku 5.5 is five times dearer above 100,000; a model without price is listed and not guessed", async () => {
  const r = await reportOf([
    answer("a", 0, { in: 100000, out: 1000 }, [], "claude-haiku-5-5"),
    answer("b", 1, { in: 150000, out: 1000 }, [], "claude-haiku-5-5-20261001"),
    answer("c", 2, { in: 150000, out: 1000 }, [], "claude-opus-9-9"),
    answer("d", 3, { in: 5 }, [], "acme-private-model"),
  ]);
  near(r.all.cost, (100000 * 0.1 + 1000 * 0.5 + 150000 * 0.5 + 1000 * 2.5) / 1e6);
  assert.equal(r.all.unpriced.requests, 2);
  assert.equal(r.all.unpriced.tokens, 151005);
  assert.deepEqual(r.modelsWithoutPrice, ["unnamed-model-1", "claude-opus-9-9"]);
  assert.ok(!JSON.stringify(r).includes("acme"));
  assert.equal(prices.price("constructor"), undefined);
  assert.ok(printable("claude-3-5-sonnet-20241022") && !printable("claude-secretproject"));
});

test("restart, keep-alive and typist replays, worked by hand", async () => {
  const code = "x".repeat(2000); // 500 tokens
  const r = await reportOf([
    answer("a", 0, { w1: 200000 }),
    answer("b", 7200, { w1: 201000, out: 1000 }, [call("t", "Write", { content: code })]),
    answer("c", 7260, { read: 201000, w1: 1000 }),
  ]);
  // at b: kept 201,000 stored = 1.608; restart 41,000 stored 0.328 + 2 extra requests 0.032
  // at c: 160,000 tokens less to read = 0.032
  near(r.all.r1.small.saving, 1.248 + 0.032, "restart");
  near(r.all.r1.small.inside, 1.28);
  near(r.all.r1.large.saving, (1.608 - (53000 * 8e-6 + 2 * (52000 * 0.2e-6 + 0.008))) + 148000 * 0.2e-6, "restart with more brought back");
  // one pause of 2 hours: 2 cheap reads of 200,000 tokens (0.0402 each) instead of 1.56 more for storing
  assert.equal(r.all.pauses.count, 1);
  near(r.all.pauses.cost, 1.6);
  assert.equal(r.pauses[0].reads, 2);
  near(r.all.keep.good, 1.56 - 2 * 0.0402, "keep, good");
  near(r.all.keep.likely, 1.56 - 2 * 0.0402 - 3 * 0.0406, "keep, likely");
  near(r.all.keep.bad, 1.56 - 2 * 0.0402 - 10 * 0.0406, "keep, bad");
  // typist, likely, 500 tokens of code: 1 - 0.35 notes - 0.15 failed = half is not written by the strong model;
  // the conversation stays as long (1 - 0.35 - 0.5 read back - 0.15 = 0); a failed try needs one more request,
  // which reads all 201,000 tokens
  near(r.all.typist.likely, 20e-6 * 0.5 * 500 - 0.15 * 0.2e-6 * 201000 - (6175 * 0.1e-6 + 500 * 0.5e-6), "typist");
  assert.equal(r.all.output.code, 500);
  assert.equal(r.all.output.thinking, 500);
});

test("a break of five hours: too long for three reads, so they are paid for nothing", async () => {
  const r = await reportOf([answer("a", 0, { w1: 200000 }), answer("b", 18000, { w1: 200000 })]);
  const read = 0.0402; // 200,000 tokens and an answer of 10
  assert.equal(r.pauses[0].reads, 5);
  near(r.all.keep.bad, -(5 + 10) * read, "bad: five in the break, ten after the last message");
  near(r.all.keep.likely, -(3 + 3) * read, "likely");
  near(r.all.keep.good, 1.56 - 5 * read, "good");
});

test("the helper: its own cost worked by hand, and a row of two looking steps", async () => {
  // 4 helper requests of 10,300, 10,660, 11,020 and 11,380 tokens at Haiku prices
  near(helperCost(prices, HELPER.likely, 2, 1000, 200), 0.0019623);
  const r = await reportOf([
    said(0, "hello"),
    answer("a", 1, { w1: 40000, out: 100 }, [call("t1", "Grep", { pattern: "a" })]),
    result(2, "t1", "y".repeat(4000)),
    answer("b", 3, { read: 40000, w1: 1100, out: 100 }, [call("t2", "Bash", { command: "npm test" })]),
    result(4, "t2", "y".repeat(8000)),
    answer("c", 5, { read: 41100, w1: 2100, out: 10 }),
  ]);
  assert.equal(r.all.helper.rows, 1);
  assert.equal(r.all.helper.steps, 2);
  const was = (40000 * 8 + 100 * 20 + 40000 * 0.2 + 1100 * 8 + 100 * 20) / 1e6 + 2000 * 8e-6;
  const ask = (40000 * 8 + 300 * 20 + 300 * 8 + 200 * 8) / 1e6; // the task is written, then stored
  const saved = was * 0.75 - ask - helperCost(prices, HELPER.likely, 2, 3000, 200);
  // and the last request reads less afterwards: 0.75 x 3,200 tokens, less the 500 of task and report
  near(r.all.helper.likely, saved + 1900 * 0.2e-6, "helper");
});

test("kinds of step add up to the total, and each step's result is carried", async () => {
  const r = await reportOf([
    answer("a", 0, { w1: 1000, out: 100 }, [call("t", "Read", { file_path: "f" })]),
    answer("b", 1, { read: 1000, w1: 500, out: 10 }),
    answer("c", 2, { read: 1500, w1: 10, out: 10 }),
  ]);
  const k = r.all.kind;
  near(k.look.doing, 100 * 20e-6);
  near(k.look.storing, 500 * 8e-6);
  near(k.look.carrying, 500 * 0.2e-6);
  near(k.start.storing, 1000 * 8e-6);
  near(k.start.carrying, 2000 * 0.2e-6);
  const all = Object.values(k).reduce((n: number, v: any) => n + (v.doing ?? 0) + v.storing + v.carrying, 0);
  near(all, r.all.cost);
});

test("broken, cut-off and unknown lines, empty files, Windows line ends, clocks going backwards", async () => {
  const root = folder();
  write(root, "p/empty.jsonl", []);
  write(root, "p/s1.jsonl", [...four, "{oops", `{"type":"queue-operation","x":{}}`, ""], "\r\n");
  appendFileSync(join(root, "p/s1.jsonl"), '{"type":"assistant","mess');
  write(root, "p/s2.jsonl", [answer("e", 9000, { w1: 10 }, [], "claude-opus-5-6", { sessionId: "s2" }), answer("f", 100, { w1: 20 }, [], "claude-opus-5-6", { sessionId: "s2" })]);
  const r = report(await readRecords(root), prices);
  assert.equal(r.records.files, 3);
  assert.equal(r.records.brokenLines, 1);
  assert.equal(r.records.cutOffLastLines, 1);
  assert.equal(r.all.requests, 6);
  assert.equal(r.all.clockBackwards, 1);
  near(r.all.cost, 0.6932 + 30 * 8e-6);
  near(r.all.share.storeAgainPause1h, 0.264); // the step back in time is not a pause
  rmSync(root, { recursive: true, force: true });
});

test("which shell commands only read", () => {
  for (const c of ["ls -la", "cat a | grep b | head -3", "git log --oneline", "sed -n 1,5p f", "cd x && Get-Content f"]) assert.ok(shellLooksOnly(c), c);
  for (const c of ["npm test", "cat a > b", "git commit -m x", "sed -i s/a/b/ f", "find . -delete", "ls && rm x", ""]) assert.ok(!shellLooksOnly(c), c);
});

test("nothing of the records' words, names or paths comes out, as text or as JSON", async () => {
  const root = folder();
  const marker = "Zq9Secret";
  madeUp(root, 7, marker);
  const run = (...args: string[]) => spawnSync(process.execPath, ["src/cost/run.js", "--records", root, ...args], { encoding: "utf8" });
  for (const out of [run(), run("--json"), run("--replay", "restart")]) {
    assert.equal(out.status, 0, out.stderr);
    assert.ok(out.stdout.length > 1000);
    for (const word of [marker, marker.toLowerCase(), "sess-", "msg_", "tool_", "gateway", "password", "same.ts", "please", "npm test", root, "p/s1", tmpdir()]) {
      assert.ok(!out.stdout.includes(word) && !out.stderr.includes(word), `the output holds ${word}`);
    }
  }
  rmSync(root, { recursive: true, force: true });
});

test("one command, from the source, and through hfy", () => {
  const root = folder();
  write(root, "p/s1.jsonl", four);
  for (const args of [["src/cost/run.js"], ["src/cli.ts", "cost"]]) {
    const out = spawnSync(process.execPath, ["--no-warnings", ...args, "--records", root, "--json"], { encoding: "utf8" });
    assert.equal(out.status, 0, out.stderr);
    near(JSON.parse(out.stdout).all.cost, 0.6932);
  }
  const bad = spawnSync(process.execPath, ["src/cost/run.js", "--records", join(root, "none")], { encoding: "utf8" });
  assert.equal(bad.status, 1);
  assert.ok(!bad.stderr.includes(root));
  write(root, "p/s2.jsonl", ["{a", "{b"]);
  assert.equal(spawnSync(process.execPath, ["src/cost/run.js", "--records", root], { encoding: "utf8" }).status, 1);
  rmSync(root, { recursive: true, force: true });
});

test("watch gives the advice of the rules for the newest conversation", async () => {
  const root = folder();
  write(root, "p/s1.jsonl", [answer("a", 0, { w1: 120000, out: 10 })]);
  const io = { listFiles, readFile };
  assert.match(await watchLine(root, prices, T0 + 10_000, io), /still saved\. A job is finished/);
  assert.match(await watchLine(root, prices, T0 + 7200_000, io), /no longer saved\. The saved conversation has run out/);
  rmSync(root, { recursive: true, force: true });
});
