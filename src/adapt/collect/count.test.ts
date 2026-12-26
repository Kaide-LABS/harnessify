// The count: the rules, the turns, the A/A check, the hand labels.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { countTurns, random, rateOf, splitAA } from "./count.ts";
import type { Turn } from "./count.ts";
import { judge } from "./judge.ts";
import { Desk } from "./testkit.ts";

const readText = (f: string): string => readFileSync(f, "utf8");
const verdict = (text: string, before: string | null = "please write the export of the monthly report"): string => judge(text, null, before).verdict;

test("the rules for a prompt: yes, no, and unclear", () => {
  for (const t of ["No, shorter.", "no not like that", "Nope", "That's wrong", "that is not what I asked", "it still doesn't work", "This doesn't compile", "undo that", "Please revert the last change", "You forgot the tests", "I said no comments", "still failing", "wrong file", "you didn't run it", "ok, but that's not right", "try again", "I meant the other one", "Stop", "Don\u2019t do that", "you broke the login", "please write the export of the monthly report", "Please write the export of the monthly report!"]) assert.equal(verdict(t), "yes", t);
  for (const t of ["add a button", "yes", "ok go on", "Thanks, now write the tests", "commit it", "no problem, continue", "No worries, go on", "what is in this file?", "explain the second part", "great, next one please", "notify the user when it is done", "make a node script", "knock the wall down in the game and update the score"]) assert.equal(verdict(t), "no", t);
  for (const t of ["make it shorter", "use a map instead", "why did you do that?", "are you sure?", "there is an error in the log", "but keep the name", "no need to change the tests", "stop at the first match", "please write the export of the weekly report", "Bitte kürzer", "日本語で", "asdf", "actually use tabs", "do not touch the config"]) assert.equal(verdict(t), "unclear", t);
  assert.equal(judge(null, null, null).verdict, "unclear");
  assert.equal(judge("no", "/deploy", null).verdict, "no");
  // a short routine prompt twice is no complaint
  assert.equal(verdict("run the tests", "run the tests"), "no");
});

const counted = (d: Desk) => countTurns(d.events());
const verdicts = (d: Desk): string => counted(d).turns.map((t) => t.verdict).join(" ");

describe("turns", { concurrency: 4 }, () => {

test("each turn counts once; each sign names its event", () => {
  const d = new Desk();
  const s = d.session();
  s.prompt("write it").answer().prompt("no, that's wrong").answer().prompt("make it shorter").tool("Read", {}, {}).queued("no, the other file").interrupt().prompt("good, commit it").answer();
  d.ok("on", "history");
  const c = counted(d);
  assert.equal(verdicts(d), "yes unclear yes no");
  assert.deepEqual(c.turns[2]?.signs.map((x) => [x.kind, x.verdict]), [["prompt.submitted", "yes"], ["action.interrupted", "yes"]]);
  const byId = new Map(d.events().map((r) => [r.id, r]));
  for (const t of c.turns) for (const x of t.signs) assert.equal(byId.get(x.event)?.kind, x.kind);
  assert.equal(byId.get(c.turns[0]?.signs[0]?.event as string)?.text, "no, that's wrong");
  const r = rateOf(c.turns);
  assert.deepEqual([r.yes, r.no, r.unclear, r.rate, r.low, r.high].map((n) => Math.round(n as number)), [2, 1, 1, 67, 50, 75]);
  const list = d.ok("count", "--list");
  assert.equal(list.match(/CORRECTION/g)?.length, 2);
  assert.ok(list.includes(c.turns[0]?.signs[0]?.event as string));
});

test("what is not a turn of the person's: automation, an error of the service, a prompt taken back", () => {
  const d = new Desk();
  const s = d.session();
  s.prompt("first").answer();
  s.prompt("No, that is wrong", { origin: undefined, isMeta: true, promptSource: "system" }).answer();
  s.prompt("no, wrong").answer(); // it follows the turn of the automation, which nobody typed
  s.prompt("please add this").interrupt();
  s.prompt("please add this button").line({ type: "assistant", isApiErrorMessage: true, message: { content: [{ type: "text", text: "API Error" }], stop_reason: "stop_sequence" } });
  s.prompt("no, wrong again").answer();
  d.ok("on", "history");
  const c = counted(d);
  assert.deepEqual([c.turns.length, c.unanswered, c.others], [3, 2, 1]);
  assert.equal(verdicts(d), "no no no");
  assert.match(d.ok("count"), /Left out: 2 prompts without an answer[^]*Left out: 1 answer to something that you did not type/);
});

test("a message sent into a turn whose beginning we did not see does not make it the person's", () => {
  const d = new Desk();
  const s = d.session();
  s.turn = "11111111-1111-4111-8111-111111111111";
  s.tool("Bash", { command: "ls" }, {}).tool("Bash", { command: "ls" }, {}).queued("add a button").answer();
  d.ok("on", "history");
  const c = counted(d);
  assert.deepEqual([c.turns.length, c.others], [0, 1]);
});

test("stopped by something else than the person: no correction. A refused step: unclear", () => {
  const d = new Desk();
  d.ok("on", "hooks");
  const s = d.session(new Date());
  s.prompt("add one").tool("Bash", {}, {}).interrupt();
  d.hook("Interrupt", s, { prompt_id: s.turn, source: "system", reason: "other" });
  s.prompt("add two").tool("Bash", {}, "User rejected tool use", { toolDenialKind: "user-rejected" }, true).answer();
  d.hook("Stop", s);
  assert.equal(verdicts(d), "no unclear");
});

test("a new session starts afresh; a session in two files is one", () => {
  const d = new Desk();
  d.session(new Date(Date.now() - 9e6)).prompt("one").answer();
  d.session().prompt("no, wrong").answer();
  d.ok("on", "history");
  assert.equal(verdicts(d), "no no");
});

test("a forked session copies its beginning: each event counts once", () => {
  const d = new Desk();
  const s = d.session().prompt("one").answer().prompt("no, wrong").answer();
  const copy = d.session();
  s.raw("");
  for (const l of readText(s.file).split("\n").filter((l) => l !== "")) copy.raw(l);
  d.ok("on", "history");
  assert.equal(verdicts(d), "yes no");
});

test("nothing yet, and nothing clear: the command says so", () => {
  const d = new Desk();
  assert.match(d.adapt(["count"]).err, /Nothing is recorded: no source is switched on/);
  d.ok("on", "history");
  assert.match(d.ok("count"), /nothing to count/);
  assert.match(d.ok("count", "--aa"), /Too little to check/);
  d.session().prompt("one").answer().prompt("make it shorter").interrupt();
  assert.match(d.ok("count"), /somewhere from 0\.0 to 100\.0[^]*Without the unclear ones: none/);
});

});


/** Made-up sessions: `rate` of 100 turns corrected, `spread` between sessions. */
function made(sessions: number, seed: number, rate: (session: number, next: () => number) => number): Turn[] {
  const next = random(seed);
  return Array.from({ length: sessions }, (_, s) => {
    const r = rate(s, next);
    return Array.from({ length: 3 + Math.floor(next() * 12) }, (_, i): Turn => ({ id: `${s}.${i}`, session: `s${s}`, at: new Date(1.7e12 + s * 1e6 + i).toISOString(), verdict: next() < 0.1 ? "unclear" : next() < r ? "yes" : "no", signs: [] }));
  }).flat();
}

test("A/A: sessions that differ in nothing show no difference, more often than about 5 times in 100", () => {
  let found = 0;
  for (let i = 0; i < 300; i++) if ((splitAA(made(48, i, (_, next) => 0.1 + 0.3 * next()), i + 1000, 300)?.p ?? 1) <= 0.05) found++;
  assert.ok(found >= 3 && found <= 27, `${found} of 300`);
  assert.equal(splitAA(made(7, 1, () => 0.3), 1), null);
  // sessions with nothing but unclear turns say nothing
  assert.equal(splitAA(made(40, 1, () => 0.3).map((t) => ({ ...t, verdict: "unclear" as const })), 1), null);
});

test("A/A: the same test does see a real difference, so its silence means something", () => {
  // the sessions that this seed puts into the first group are made worse
  const turns = made(60, 5, () => 0.25);
  const base = splitAA(turns, 9);
  assert.ok(base !== null && base.p > 0.05);
  let best = 1;
  // which sessions are in the first group is read from what happens when each one is changed alone
  const first = Array.from({ length: 60 }, (_, s) => s).filter((s) => (splitAA(turns.map((t) => (t.session === `s${s}` ? { ...t, verdict: "yes" as const } : t)), 9, 1)?.a ?? 0) !== base.a);
  assert.equal(first.length, 30);
  best = splitAA(turns.map((t, i) => (first.includes(Number(t.session.slice(1))) && i % 3 === 0 ? { ...t, verdict: "yes" as const } : t)), 9)?.p ?? 1;
  assert.ok(best < 0.01, `${best}`);
});

test("hand labels: drawn once, kept after a stop, compared without showing what the rules think", () => {
  const d = new Desk();
  const s = d.session(new Date(Date.now() - 9e6));
  for (let i = 0; i < 60; i++) s.prompt(`write part ${i} of the new book`).answer().prompt(i % 3 === 0 ? `no, part ${i} is wrong` : `thanks, go on with ${i}`).answer();
  d.ok("on", "history");
  assert.match(d.ok("count", "--compare"), /Nothing is labelled yet/);
  const first = d.adapt(["count", "--label"], "y\nx\nn\nq\n").out;
  assert.match(first, /1 of 100[^]*before: "[^]*now: /);
  assert.ok(!/CORRECTION|unclear\b.*rules think|begins with no/.test(first.split("Labelled:")[0] as string));
  const second = d.adapt(["count", "--label"], "").out;
  assert.match(second, /\n3 of 100\n/);
  // a person who sees it as the rules do, but for five
  const cases = new Map(countTurns(d.events()).cases.map((c) => [c.text, c.verdict]));
  const shown = JSON.parse(readText(`${d.folder}/labels.json`)) as { drawn: string[] };
  const text = new Map(d.events().map((r) => [r.id, r.text as string]));
  const says = shown.drawn.slice(2).map((e, i) => ((cases.get(text.get(e) as string) === "yes") !== i < 5 ? "y" : "n"));
  const last = d.adapt(["count", "--label"], `${says.join("\n")}\n`).out;
  assert.match(last, /Labelled: 100\. The rules agree with you in 9[345] of the 100 that both find clear \(9[345] of 100\)/);
  assert.match(last, /asks for 85 of 100 where both are clear: reached/);
  assert.equal(new Set(shown.drawn).size, 100);
});
