// One test for each fault the review found, with the sum worked out by hand. Made-up records only.
// Prices, dollars per million tokens (input, output, read, stored 5 min, stored 1 h):
// Opus 4, 20, 0.20, 5, 8; Sonnet 2, 10, 0.10, 2.5, 4; Haiku 0.1, 0.5, 0.01, 0.125, 0.2.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { readRecords } from "./cost/records.js";
import { loadPrices } from "./cost/prices.js";
import { report } from "./cost/report.js";
import { summary } from "./cost/text.js";
import { carried } from "./cost/walk.js";
import { resultTokens } from "./cost/blocks.js";
import { answer, call, picture, result, said, write } from "./cost.fixtures.ts";

const prices = loadPrices();
const folder = () => mkdtempSync(join(tmpdir(), "hfy-repair-"));
async function reportOf(records: unknown[]) {
  const root = folder();
  write(root, "p/s1.jsonl", records);
  try {
    return report(await readRecords(root), prices);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}
const near = (actual: number, expected: number, what = "") => assert.ok(Math.abs(actual - expected) < 1e-9, `${what}: ${actual}, expected ${expected}`);
const look = (id: string) => call(id, "Grep", { pattern: id });

const image = (data: string) => ({ type: "image", source: { type: "base64", media_type: "image/png", data } });

test("pictures and files are counted by size, never by the length of their data", () => {
  // 1092 x 1092 is 39 x 39 patches of 28 pixels = 1,521 tokens
  for (const form of ["png", "gif", "jpeg", "webp"] as const) assert.equal(resultTokens([image(picture(form, 1092, 1092))]), 1521, form);
  assert.equal(resultTokens(image(picture("png", 8000, 8000))), 4784); // the most one picture costs
  assert.equal(resultTokens(image("A".repeat(400_000))), 1600); // size cannot be read
  assert.equal(resultTokens({ type: "image", source: { type: "url", url: "u".repeat(9000) } }), 1600);
  assert.equal(resultTokens({ type: "image", mimeType: "image/png", data: picture("png", 280, 280) }), 100); // a tool server's form
  const pdf = Buffer.from(`%PDF /Type /Pages /Type /Page x /Type/Page ${"z".repeat(90_000)}`).toString("base64");
  assert.equal(resultTokens({ type: "document", source: { type: "base64", media_type: "application/pdf", data: pdf } }), 3000);
  assert.equal(resultTokens({ type: "resource", resource: { mimeType: "application/pdf", blob: pdf } }), 3002); // and the word "resource"
  assert.equal(resultTokens({ type: "audio", data: "A".repeat(90_000), mimeType: "audio/wav" }), 1600);
  assert.equal(resultTokens({ type: "document", source: { type: "text", data: "abcd".repeat(100) } }), 100);
});

test("base64 without a media type, or with an empty one, is not counted by its length either", () => {
  const data = "A".repeat(400_000);
  // a tool server's resource: the media type is optional. 1,600 for the data; "file:x" is 6 / 4 and "resource" 8 / 4
  assert.equal(resultTokens({ type: "resource", resource: { uri: "file:x", blob: data } }), 1600 + 2);
  assert.equal(resultTokens({ data, media_type: null }), 1600);
  assert.equal(resultTokens({ data, mimeType: null }), 1600);
});

test("a helper row of two screenshot reads, by hand", async () => {
  // each picture 1,521 tokens; the conversation grows by the 100 written and the picture
  const r = await reportOf([
    said(0, "look"),
    answer("a", 1, { w1: 40000, out: 100 }, [look("t1")]),
    result(2, "t1", [image(picture("png", 1092, 1092))] as any),
    answer("b", 3, { read: 40000, w1: 1621, out: 100 }, [look("t2")]),
    result(4, "t2", [image(picture("png", 1092, 1092))] as any),
    answer("c", 5, { read: 41621, w1: 1621, out: 10 }),
  ]);
  // the row as it was: a 0.322, b 0.022968, storing the last picture 1521 x 8 = 0.012168
  const was = 0.322 + 0.022968 + 0.012168;
  // the task: a's input 0.32, 300 written (0.006) and stored (0.0024), the report stored (0.0016)
  const ask = 0.33;
  // the helper, 4 requests of 10,300 to 13,217.8 tokens: 13,217.8 stored, 33,817.8 read, 240 + 200 written
  const helper = 13217.8 * 0.125e-6 + 33817.8 * 0.01e-6 + 440 * 0.5e-6;
  // then c reads 0.75 x 3,242 - 500 = 1,931.5 tokens less
  near(r.all.helper.likely, was * 0.75 - ask - helper + 1931.5 * 0.2e-6, "helper");
});

test("the helper does not take away a break: the main conversation is stored again after it, by hand", async () => {
  const run = (id: string) => call(id, "Bash", { command: "npm test" });
  const two = (gap: number, second: object) => reportOf([
    said(0, "run the tests"),
    answer("a", 1, { w1: 200000, out: 100 }, [run("t1")]),
    result(2, "t1", "y".repeat(400)),
    answer("b", 1 + gap, second as any, [run("t2")]),
    result(2 + gap, "t2", "y".repeat(400)),
    answer("c", 3 + gap, { read: 200200, w1: 200, out: 10 }),
  ]);
  const ask = 1.6 + 300 * 28e-6 + 200 * 8e-6; // 1.61
  // helper: sizes 10,300 to 10,660: 10,660 stored, 31,260 read, 440 written
  const helper = 10660 * 0.125e-6 + 31260 * 0.01e-6 + 440 * 0.5e-6;
  // c: the helper's world is 200 tokens longer (0.75 x 400 - 500)
  const after = -200 * 0.2e-6;
  const soon = await two(10, { read: 200000, w1: 200, out: 100 });
  near(soon.all.helper.likely, (1.602 + 0.0436 + 0.0008) * 0.75 - ask - helper + after, "10 seconds apart");
  const late = await two(7200, { w1: 200200, out: 100 });
  // the main conversation: 200,500 tokens stored (8) instead of read (0.2); the helper's own 10,660 again (0.125 - 0.01)
  near(late.all.helper.likely, (1.602 + 1.6036 + 0.0008) * 0.75 - ask - 200500 * 7.8e-6 - helper - 10660 * 0.115e-6 + after, "2 hours apart");
  assert.ok(late.all.helper.likely < soon.all.helper.likely);
});

test("typing: a failed try still costs its notes and one more request, by hand", async () => {
  // 10,000 tokens of code; the next request only reads
  const r = await reportOf([
    answer("a", 0, { w1: 40000, out: 10000 }, [call("w", "Write", { content: "x".repeat(40000) })]),
    answer("b", 1, { read: 50000, w1: 10, out: 10 }),
  ]);
  // written less by the strong model: 1 - notes - fails of the code; the conversation: 1 - notes - read back - fails
  // bad: 0.2 -> 0.04; -0.8 -> 8,000 more stored -0.064; 0.3 x 40,000 read -0.0024; cheap -0.0065; b reads more -0.0016
  near(r.all.typist.bad, 0.04 - 0.064 - 0.0024 - 0.0065 - 0.0016, "bad");
  // likely: 0.5 -> 0.1; no change in length; 0.15 x 40,000 read -0.0012; cheap -0.00595
  near(r.all.typist.likely, 0.1 - 0.0012 - 0.00595, "likely");
  // good: 0.75 -> 0.15; 7,500 less stored 0.06; -0.0004; cheap -0.0055; b reads less 0.0015
  near(r.all.typist.good, 0.15 + 0.06 - 0.0004 - 0.0055 + 0.0015, "good");
  // with no request after it, the code would never have been stored: that is not saved
  const last = await reportOf([answer("a", 0, { w1: 40000, out: 10000 }, [call("w", "Write", { content: "x".repeat(40000) })])]);
  near(last.all.typist.good, 0.15 - 0.0004 - 0.0055, "nothing stored after the last request");
});

test("an easy message does not stay easy when a hard one follows with nothing committed, by hand", async () => {
  const r = await reportOf([
    said(0, "fix the typo"),
    answer("a", 1, { w1: 40000, out: 100 }, [call("e", "Edit", { old_string: "a", new_string: "b" })]), // 0.322
    said(10, "now rewrite the password migration and deploy it"),
    answer("b", 11, { read: 40000, w1: 1000, out: 5000 }, [call("r", "Bash", { command: "npm test" })]),
    said(12, "thanks, go on"), // easy words, but the job is the hard one
    answer("c", 13, { read: 41000, w1: 5000, out: 5000 }),
  ]);
  near(r.all.r3.easyCost, 0.322, "only the first");
});

test("what restarts would still save is not called what was saved by not switching, by hand", async () => {
  const r = await reportOf([
    answer("a", 0, { w1: 60000 }), // 0.48
    answer("b", 10, { w1: 60000 }, [], "claude-sonnet-5-6"), // 0.24 stored again; reading it: 0.006
    answer("c", 20, { w1: 60000 }), // 0.48 stored again; reading it: 0.012
  ]);
  near(r.all.noSwitch.reread, 0.234 + 0.468, "read instead");
  near(r.all.noSwitch.repriced, (0.24 - 0.012) + 0.468, "and b at the first model's price");
  const text = summary(r);
  assert.match(text, /restarts would still save, with no model switch/);
  assert.doesNotMatch(text, /if you had never switched/);
  assert.match(text, /all work \$0\.70 to \$0\.70/);
  assert.match(text, /the model was called 3 times/);
});

test("shortening after a break has to store the old conversation again first, by hand", async () => {
  const r = await reportOf([answer("a", 0, { w1: 200000 }), answer("b", 9000, { w1: 201000 })]);
  // as it was: 1.608. Shortened: 200,000 stored again 1.6, then 35,000 stored 0.28, the summary 4,000 written 0.08,
  // two requests to find things again 2 x (34,000 x 0.2 + 400 x 20) = 0.0296
  near(r.all.advice.shorten, 1.608 - (1.6 + 0.28 + 0.08 + 0.0296), "shorten");
  // the restart: free note, or a note that the model writes: 1.6 + 4,000 x 20
  near(r.all.r1.small.saving - r.all.r1.small.noted.saving, 1.68, "the note");
});

test("no restart is charged on a request that the agent had already shortened", async () => {
  const r = await reportOf([answer("a", 0, { w1: 200000 }), answer("b", 7200, { w1: 40000 })]);
  assert.equal(r.all.r1.alreadyShortened, 1);
  assert.equal(r.all.r1.small.saving, 0);
  assert.equal(r.all.advice.shorten, 0);
});

test("what the helper removes is not saved again by the typist, by hand", async () => {
  const r = await reportOf([
    answer("a", 0, { w1: 40000, out: 600 }, [call("w", "Write", { content: "x".repeat(2000) })]), // 500 tokens of code
    answer("b", 1, { read: 40600, w1: 100, out: 10 }, [look("t1")]),
    answer("c", 2, { read: 40710, w1: 100, out: 10 }, [look("t2")]),
    answer("d", 3, { read: 40820, w1: 100, out: 10 }),
  ]);
  // good case: 375 tokens of code leave the conversation; c is done by the helper in 9 cases of 10
  near(r.all.typist.good - r.all.typistAfter.good, 0.9 * 375 * 0.2e-6, "counted once");
  for (const c of ["bad", "likely", "good"]) near(r.all.combined[c], r.all.helper[c] + r.all.typistAfter[c] + r.all.keepAfter[c], c);
});

test("a long unbroken string in a message takes no time", async () => {
  const from = Date.now();
  await reportOf([said(0, "x".repeat(400_000)), answer("a", 1, { w1: 10 })]);
  assert.ok(Date.now() - from < 5000, `${Date.now() - from} ms`);
});

test("with most work on a model without a price, no share and no pass mark is given", async () => {
  const r = await reportOf([answer("a", 0, { w1: 900000 }, [], "claude-opus-9-9"), answer("b", 1, { w1: 1000 })]);
  assert.deepEqual(r.passMarks, { R1: null, R1insideJobs: null, R2: null, R3: null });
  const text = summary(r);
  assert.match(text, /no shares are printed and no target is judged/);
  assert.match(text, /cannot be judged/);
  assert.doesNotMatch(text, /100\.0%  /);
});

test("a byte-order mark, as Windows PowerShell writes it, is no fault", () => {
  const root = folder();
  write(root, "p/s1.jsonl", [`﻿${JSON.stringify(answer("a", 0, { w1: 1000 }))}`]);
  const own = join(root, "prices.json");
  writeFileSync(own, `﻿${readFileSync("src/cost/prices.json", "utf8")}`);
  const out = spawnSync(process.execPath, ["src/cost/run.js", "--records", root, "--prices", own, "--json"], { encoding: "utf8" });
  assert.equal(out.status, 0, out.stderr);
  near(JSON.parse(out.stdout).all.cost, 0.008);
  assert.equal(JSON.parse(out.stdout).records.brokenLines, 0);
  rmSync(root, { recursive: true, force: true });
});

test("storing again within the hour is no break when the conversation is stored for an hour", async () => {
  const r = await reportOf([answer("a", 0, { w1: 1000 }), answer("b", 1800, { w1: 1100 })]);
  assert.equal(r.all.pauses.count, 0);
  assert.equal(r.all.share.storeAgainPause5m, 0);
  near(r.all.share.storeAgainOther, 1000 * 8e-6);
});

test("the reads of keep-saved are also paid in a break that would have cost nothing, by hand", async () => {
  const r = await reportOf([answer("a", 0, { w1: 200000 }), answer("b", 7200, { read: 200000, w1: 100 })]);
  // 2 reads of 200,000 (0.0402 each) in the break, 3 of 200,100 after the last message
  near(r.all.keep.likely, -(2 * 0.0402 + 3 * 0.04022), "likely");
  assert.equal(r.all.keep.good, 0);
});

test("a tool result that stands twice in a file is counted once", async () => {
  // three looks, 1,000 tokens each: 3,000 is below the 4,000 that R2 asks for; counted twice it would be above
  const records = [1, 2, 3].flatMap((n) => [
    answer(`m${n}`, n * 10, { read: 40000 + n * 3000, w1: 3000, out: 10 }, [look(`t${n}`)]),
    result(n * 10 + 1, `t${n}`, "y".repeat(4000)),
    result(n * 10 + 1, `t${n}`, "y".repeat(4000)),
  ]);
  const root = folder();
  write(root, "p/s1.jsonl", [...records, answer("z", 90, { read: 52000, w1: 3000 })]);
  const all = await readRecords(root);
  assert.deepEqual(all.chains[0]!.requests.map((q: { resultTokens: number }) => q.resultTokens), [1000, 1000, 1000, 0]);
  assert.equal(report(all, prices).all.r2.runCost, 0);
  rmSync(root, { recursive: true, force: true });
});

test("a result cannot take more out of the conversation than the conversation grew by", async () => {
  // each result says 2,000 tokens, but the conversation grows by 100: R2 gets 300, not 6,000
  const records = [1, 2, 3].flatMap((n) => [
    answer(`m${n}`, n * 10, { read: 40000 + n * 100, w1: 100, out: 10 }, [look(`t${n}`)]),
    result(n * 10 + 1, `t${n}`, "y".repeat(8000)),
  ]);
  const r = await reportOf([...records, answer("z", 90, { read: 40400, w1: 100 })]);
  assert.equal(r.all.r2.runCost, 0);
});

test("a longer conversation that is stored again costs the storing price", () => {
  const step = (read: number, again: number) => ({ req: { usage: { read } }, again, writePrice: 8e-6, p: { read: 0.2e-6 } });
  near(carried(step(0, 50000), -1000), -0.008);
  near(carried(step(50000, 0), -1000), -0.0002);
});

test("the cheap explorer may have to be done again", async () => {
  const root = folder();
  write(root, "p/s1.jsonl", [answer("a", 0, { w1: 10 })]);
  write(root, "p/s1/subagents/agent-1.jsonl", [answer("e", 1, { w5: 40000, out: 100 }, [look("t")], "claude-opus-5-6", { isSidechain: true, agentId: "1" })]);
  const r = report(await readRecords(root), prices);
  // Opus 0.202; the same tokens on Haiku 40,000 x 0.125 + 100 x 0.5 = 0.00505
  near(r.all.advice.explorer.bad, 0.202 * 0.5 - 0.00505);
  near(r.all.advice.explorer.good, 0.202 * 0.9 - 0.00505);
  rmSync(root, { recursive: true, force: true });
});
