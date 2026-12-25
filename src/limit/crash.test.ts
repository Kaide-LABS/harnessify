// A command may be killed at any step. The next one must find the baseline, or say that the start was cut short; it must never write a ledger line twice or lose one.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, utimesSync } from "node:fs";
import { join } from "node:path";
import { desk, later, print, put, together } from "./testkit.ts";
import type { Desk, Ran } from "./testkit.ts";

const AHEAD = "60000"; // a killed command keeps its lock for half a minute
const parse = (r: Ran): Record<string, any> => {
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(r.stdout);
};
/** Runs `story` for a kill before and after each step, until the command gets through. Four at a time. */
async function atEveryStep(story: (kill: Record<string, string>) => Promise<boolean>): Promise<number> {
  let through = false;
  let steps = 0;
  for (let at = 1; !through; at += 2) {
    assert.ok(at < 60, "the command never ends");
    const ran = await Promise.all([at, at + 1].flatMap((k) => [{ KILL_AT: String(k) }, { KILL_AT: String(k), KILL_AFTER: "1" }]).map(story));
    through = ran.some((r) => r);
    steps += ran.filter((r) => !r).length;
  }
  return steps;
}
const ledger = (d: Desk): any[] => readFileSync(join(d.records(), "ledger.jsonl"), "utf8").split("\n").flatMap((l) => (l === "" ? [] : [JSON.parse(l)]));

test("start, killed at every step: the next start works, and says so when the first had begun", async () => {
  const steps = await atEveryStep(async (kill) => {
    const d = desk({ "a.ts": "a();\n" }, { mode: "show" });
    put(d.dir, { "b.ts": "b();\n" });
    const before = print(d.dir);
    const killed = await later(d, ["start", "--task", "t"], kill);
    const recorded = existsSync(join(d.home, "state")) && existsSync(join(d.records(), "tasks/t.json"));
    assert.deepEqual(print(d.dir), before);
    put(d.dir, { "b.ts": "b();\nc();\n" });
    const { notes } = parse(await later(d, ["start", "--task", "t"], { AHEAD }));
    const m = parse(await later(d, ["close"], { AHEAD }));
    if (notes.includes("resumed")) assert.equal(m.counted, 4);
    else assert.deepEqual([m.counted, notes], [0, recorded ? ["start-interrupted"] : []]);
    if (recorded && m.counted === 0) assert.match(m.summary, /interrupted once/);
    assert.equal(ledger(d).length, 1);
    return killed.status === 0;
  });
  assert.ok(steps >= 16, String(steps));
});

test("close, killed at every step: the count is kept, and the ledger gets one line", async () => {
  const steps = await atEveryStep(async (kill) => {
    const d = desk({ "a.ts": "a();\n" }, { mode: "show" });
    put(d.dir, { "b.ts": "b();\n" });
    d.json("start", "--task", "t");
    put(d.dir, { "a.ts": "a();\nc();\n" });
    const before = print(d.dir);
    const killed = await later(d, ["close", "--task", "t"], kill);
    // The host may ask again, or go on to the next task.
    const again = kill.KILL_AFTER === undefined ? parse(await later(d, ["close", "--task", "t"], { AHEAD })) : null;
    if (again !== null) assert.equal(again.counted, 4);
    const next = parse(await later(d, ["start", "--task", "u"], { AHEAD }));
    assert.ok(!next.notes.includes("ledger-changed"), next.notes.join());
    assert.equal(parse(await later(d, ["close", "--task", "t"], { AHEAD })).counted, 4);
    assert.deepEqual(ledger(d).map((l) => [l.task, l.counted]), [["t", 4]]);
    assert.deepEqual(readdirSync(join(d.records(), "base")), ["u"]);
    assert.deepEqual(print(d.dir), before);
    return killed.status === 0;
  });
  assert.ok(steps >= 16, String(steps));
});

test("plan and raise, killed at every step: the record is the old one or the new one, never half", async () => {
  const key = "0123456789abcdef";
  const steps = await atEveryStep(async (kill) => {
    const d = desk({ "a.ts": "a();\n" }, { host_key: key, reference_rate: 0 });
    d.env.HFY_LIMIT_HOST_KEY = key;
    d.json("start", "--task", "t");
    const planned = await later(d, ["plan", "--units", "4000"], kill);
    const between = parse(await later(d, ["status", "--json"], { AHEAD }));
    assert.ok([null, 4000].includes(between.first_cap), String(between.first_cap));
    parse(await later(d, ["plan", "--units", "4000", "--json"], { AHEAD }));
    await later(d, ["raise", "--units", "1000", "--reason", "more was asked for"], kill);
    const now = parse(await later(d, ["close"], { AHEAD }));
    assert.deepEqual([[4000, 2000, 2600], [5000, 2500, 3250]].filter((want) => JSON.stringify(want) === JSON.stringify([now.first_cap, now.budget, now.refuse_above])).length, 1);
    return planned.status === 0;
  });
  assert.ok(steps >= 8, String(steps));
});

test("a lock left behind stops others for a while, with a clear message, and then no longer", async () => {
  const d = desk(undefined, { mode: "show" });
  d.json("start", "--task", "t");
  put(d.records(), { lock: "someone" });
  const r = await later(d, ["status"]);
  assert.deepEqual([r.status, r.stderr], [2, "hfy-limit: another hfy-limit command is at work or was stopped; try again in half a minute\n"]);
  // Many find the old lock at once: each still gets its turn, one after the other.
  utimesSync(join(d.records(), "lock"), 1, 1);
  const all = await together(d, Array.from({ length: 12 }, (_, i) => ["start", "--task", `n${i}`]));
  assert.deepEqual(all.map((x) => x.stderr).filter((e) => e !== ""), []);
  assert.equal(readdirSync(join(d.records(), "tasks")).length, 13);
});
