// `hfy log`: numbers only, for a day and a week, off when the person says so, and gone with the rest of the saved data.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { WIDE, project, program, GOOD } from "./findkit.ts";
import { desk } from "./testkit.ts";

const folder = (d: ReturnType<typeof desk>): string => join(d.home, "state/harnessify/log");
const name = (ago: number): string => {
  const d = new Date();
  d.setDate(d.getDate() - ago);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}.jsonl`;
};

test("each question is one line of four numbers: no question, no code, no name", () => {
  const d = desk(project());
  program(d, GOOD, { price: { input: 1, output: 1 } });
  assert.equal(d.hfy("scout", "on", "--yes").status, 0);
  for (const q of [WIDE, WIDE, "renewSession3"]) assert.equal(d.hfy("find", q).status, 0);
  assert.equal(d.hfy("find", "").status, 1, "no question, no line");
  const lines = readFileSync(join(folder(d), name(0)), "utf8").trim().split("\n").map((l) => JSON.parse(l));
  assert.deepEqual(lines.map((l) => l.path), [5, 1, 2]);
  for (const l of lines) {
    assert.deepEqual(Object.keys(l), ["path", "ms", "tokens", "usd"]);
    assert.ok(Object.values(l).every((v) => typeof v === "number"));
  }
  assert.ok(lines[0].usd > 0 && lines[1].usd === 0 && lines[0].tokens > 0);
  const said = d.hfy("scout", "status").stdout;
  assert.match(said, /Today: 3 questions \(known from before: 1, by a name in the question: 1, with the cheap model: 1\)\. [\d.]+ s on average, [\d.]+ s at most\. About \d+ tokens given\. The cheap model cost \$0\.\d{4} for these questions\./);
  assert.ok(said.includes(d.hfy("log").stdout.trim()), "the same lines under hfy log");
});

test("today, the last seven days, what is older; broken lines do no harm; old days go", () => {
  const d = desk();
  const line = '{"path":4,"ms":1000,"tokens":10,"usd":0}\n';
  assert.match(d.hfy("log").stdout, /Today: no question\.\nLast seven days: no question\./);
  assert.ok(!existsSync(folder(d)), "looking writes nothing");
  d.put({ [`../my home/state/harnessify/log/${name(6)}`]: `${line}{"path":\n[]\nnull\n`, [`../my home/state/harnessify/log/${name(7)}`]: line, [`../my home/state/harnessify/log/${name(40)}`]: line });
  assert.match(d.hfy("log").stdout, /Today: no question\.\nLast seven days: 1 question \(by plain code alone: 1\)\. 1\.0 s/);
  d.hfy("find", "a");
  assert.deepEqual(readdirSync(folder(d)).sort(), [name(7), name(6), name(0)]);
});

test("off stops it, on starts it again, another word is refused; a log that can not be written costs no answer", () => {
  const d = desk();
  assert.match(d.hfy("log", "off").stdout, /switched off; nothing new is written down/);
  assert.equal(d.hfy("find", "a").status, 0);
  assert.deepEqual(readdirSync(folder(d)), ["off"]);
  assert.match(d.hfy("log", "on").stdout, /Kept: numbers only/);
  d.hfy("find", "a");
  assert.deepEqual(readdirSync(folder(d)), [name(0)]);
  assert.equal(d.hfy("log", "x").status, 2);
  const e = desk();
  e.put({ "../my home/state/harnessify": "a file in the way" });
  assert.equal(e.hfy("find", "a").status, 0);
});

test("an AI can not switch the scout on by the way: refused where an AI tool set its variable, and nothing is changed", () => {
  const d = desk(project());
  for (const by of ["CLAUDECODE", "AI_AGENT", "OPENCODE", "CURSOR_AGENT"]) {
    d.env[by] = "1";
    const r = d.hfy("scout", "on", "--yes");
    assert.equal(r.status, 2, by);
    assert.match(r.stderr, new RegExp(`only a person switches the scout on, in an ordinary terminal.*${by}.*Nothing was changed`));
    d.env[by] = undefined;
  }
  assert.match(d.hfy("scout", "status").stdout, /is off/);
  assert.ok(!existsSync(join(d.dir, ".claude")));
  writeFileSync(join(d.dir, "x"), "");
  assert.equal(d.hfy("scout", "on", "--yes").status, 0);
});
