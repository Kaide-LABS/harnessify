// Every figure of `hfy cost --json` against a second script (bench/cost_check.py), on made-up records.
import { test } from "node:test";
import assert from "node:assert/strict";
import { appendFileSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { readRecords } from "./cost/records.js";
import { loadPrices } from "./cost/prices.js";
import { report } from "./cost/report.js";
import { answer, call, madeUp, result, said, write } from "./cost.fixtures.ts";

const python = ["python3", "python"].find((name) => /^Python 3/.test(spawnSync(name, ["--version"], { encoding: "utf8" }).stdout ?? ""));

/** Things that madeUp() leaves out: a fork that holds more of an answer, odd usage, signs beyond ASCII, no times. */
function odd(root: string) {
  const s = { sessionId: "odd" };
  const start = [said(0, "naïve \u{1F600} `a` fooBar", s), answer("o1", 1, { w1: 90000, out: 5 }, [call("ot1", "Read", { file_path: "é" })], "claude-opus-5-6", s)];
  write(root, "odd/a.jsonl", [...start, result(2, "ot1", "\u{1F600}é".repeat(3000), s)]);
  const strange: any = answer("o2", 9000, { read: 5, w1: 91000, out: 700 }, [call("ot2", "Write", { content: "ß\u{1F600}".repeat(300) })], "CLAUDE-OPUS-5-6-20261001", s);
  strange.message.usage.cache_creation = { ephemeral_5m_input_tokens: 1000, ephemeral_1h_input_tokens: 20000, new_field: 1 };
  const bad: any = answer("o3", 9100, { read: 92000, out: 9 }, [], "claude-sonnet-5-6[1m]", s);
  bad.message.usage.output_tokens = -4;
  bad.timestamp = "no time";
  write(root, "odd/b.jsonl", [...start, answer("o1", 1, { w1: 90000, out: 400 }, [], "claude-opus-5-6", s), strange, bad], "\r\n");
  appendFileSync(join(root, "odd/b.jsonl"), '{"type":"assistant","mess');
}

test("a second script in Python gets every figure equal, and notices one wrong figure", async (t) => {
  if (python === undefined) {
    assert.ok(!process.env.CI, "the online jobs must have Python");
    return t.skip("no Python 3 here");
  }
  const root = mkdtempSync(join(tmpdir(), "hfy-cost-py-"));
  const compare = (dir: string, r: unknown) => {
    writeFileSync(join(root, "tool.json"), JSON.stringify(r));
    return spawnSync(python, ["bench/cost_check.py", dir, "--compare", join(root, "tool.json")], { encoding: "utf8" });
  };
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const dir = join(root, `r${seed}`);
    madeUp(dir, seed);
    odd(dir);
    const r = report(await readRecords(dir), loadPrices());
    const out = compare(dir, r);
    assert.equal(out.status, 0, `seed ${seed}: ${out.stdout.slice(0, 2000)}${out.stderr}`);
    if (seed > 1) continue;
    r.all.helper.likely += 0.001;
    assert.match(compare(dir, r).stdout, /^\$\.all\.helper\.likely: .*\r?\n$/); // Python on Windows ends lines with \r\n
  }
  rmSync(root, { recursive: true, force: true });
});
