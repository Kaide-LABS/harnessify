// Who wrote a message, window by window: the terminal, VS Code, the SDK, `claude -p`. The shapes are those that Claude Code 2.1.358 writes, tried out with a listener in place of the model;
// the mark `origin: human` of VS Code is as seen on a real computer. Every word here is made up.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { admit, history, projects } from "../layer/turns.ts";
import { readHistory } from "../layer/size.ts";
import { countTurns } from "./count.ts";
import { Desk } from "./testkit.ts";
import type { Session } from "./testkit.ts";

const vscode = { entrypoint: "claude-vscode", userType: "external", promptSource: "sdk", turnOrigin: "human" };
const script = { origin: undefined, promptSource: "sdk", turnOrigin: "sdk" };
const ADDED = "<ide_selection>made up lines of the editor</ide_selection>";
const beside = (words: string) => ({ ...vscode, message: { role: "user", content: [{ type: "text", text: ADDED }, { type: "text", text: "<system-reminder>a made up reminder</system-reminder>" }, { type: "text", text: words }] } });
const SCRIPTS = [{ ...script, entrypoint: "sdk-cli" }, { ...script, entrypoint: "sdk-ts" }, { ...script, entrypoint: "sdk-py" }, { ...script, entrypoint: "claude-vscode" }, { entrypoint: "sdk-ts", promptSource: "sdk", turnOrigin: "human" }, { entrypoint: "a-window-we-do-not-know", promptSource: "sdk" }];
const queued = (s: Session, words: string, entrypoint: string): Session => s.line({ type: "attachment", entrypoint, attachment: { type: "queued_command", prompt: words, source_uuid: `q-${entrypoint}`, commandMode: "prompt", origin: { kind: "human" } } });

/** One session of each window; the person's messages are those that say "mine". */
function windows(d: Desk): void {
  d.session().prompt("mine in the terminal").answer();
  const v = d.session().prompt("", beside("mine in VS Code")).answer().prompt("no, mine is wrong", vscode).answer();
  queued(v, "mine while it worked", "claude-vscode").answer();
  v.prompt("a notice", { ...vscode, promptSource: "system", origin: { kind: "task-notification" } }).answer();
  d.session().prompt("mine in the desktop app", { ...vscode, entrypoint: "claude-desktop" }).answer();
  SCRIPTS.forEach((more, i) => d.session().prompt(`of script ${i}`, more).answer());
  queued(d.session().prompt("of a script", SCRIPTS[1] as object), "queued by a script", "sdk-ts").answer();
  d.session().prompt("of a schedule in VS Code", { ...vscode, turnOrigin: "scheduled", scheduledTaskId: "made-up" }).answer();
}
const MINE = ["mine in VS Code", "mine in the desktop app", "mine in the terminal", "mine while it worked", "no, mine is wrong"];
const persons = (d: Desk): string[] => d.events().filter((r) => r.kind === "prompt.submitted" && r.author === "person").map((r) => r.text as string).sort();
/** What the rule before this one stored: every message that was marked `sdk` as a program's, without words. */
function asBefore(d: Desk): void {
  const file = join(d.folder, "events.jsonl");
  const lines = readFileSync(file, "utf8").split("\n").filter((l) => l !== "").map((l) => {
    const r = JSON.parse(l);
    if (r.kind === "prompt.submitted" && /VS Code|wrong|desktop/.test(r.text ?? "")) Object.assign(r, { author: "automation", text: null, body: { ...r.body, text_left_out: "not-typed" } });
    return JSON.stringify(r);
  });
  writeFileSync(file, `${lines.join("\n")}\n`);
  rmSync(join(d.folder, "all-mend.json"), { force: true });
}

describe("who wrote it", { concurrency: 4 }, () => {

test("the recorder: a window in which a person types counts, a script and a schedule do not", () => {
  const d = new Desk();
  windows(d);
  d.ok("on", "history");
  assert.deepEqual(persons(d), MINE);
  assert.ok(!d.kept().includes("made up lines") && !d.kept().includes("made up reminder"));
  assert.ok(!d.kept().includes("of script") && !d.kept().includes("of a schedule"));
  assert.match(d.ok("count"), /4 answers to prompts that you typed/);
  assert.match(d.ok("show", "history"), /you: "mine in VS Code"/);
});

test("the hooks record a message of VS Code as the person's", () => {
  const d = new Desk();
  d.ok("on", "hooks");
  const s = d.session(new Date()).prompt("mine in VS Code", vscode).answer();
  d.hook("Stop", s);
  assert.deepEqual(persons(d), ["mine in VS Code"]);
});

test("`read` and `sizes` go by the same rule", () => {
  const d = new Desk();
  windows(d);
  const of = projects([]);
  const prompts = history(d.claude, of, () => false);
  assert.deepEqual(prompts.filter((p) => p.person).map((p) => p.text).sort(), MINE);
  assert.deepEqual(admit(prompts, new Set([d.project]), "", []).turns.map((t) => t.text).sort(), MINE);
  const asks = readHistory(d.claude, of).sessions.flat().filter((e) => e.type === "ask");
  assert.equal(asks.length, MINE.length);
});

test("a name and a password typed in VS Code are hidden as those of the terminal are", () => {
  const d = new Desk();
  put(d, "Zebulon Quarrie\n");
  d.session().prompt("tell Zebulon Quarrie the password is hunter2-Xy9 today", vscode).answer();
  d.ok("on", "history");
  assert.equal(persons(d).length, 1);
  assert.doesNotMatch(JSON.stringify(d.events()), /Zebulon|hunter2/);
  const read = admit(history(d.claude, projects([]), () => false), new Set([d.project]), "", ["Zebulon Quarrie"]);
  assert.deepEqual([read.turns.length, read.left["may hold a secret or a personal detail"]], [0, 1]);
});

for (const command of [["on", "history"], ["count"]])
  test(`a project recorded by the older rule is set right by \`${command.join(" ")}\`, and nothing is stored twice`, () => {
    const d = new Desk();
    windows(d);
    d.ok("on", "history");
    const ids = d.events().map((r) => r.id).sort();
    asBefore(d);
    assert.deepEqual(persons(d), ["mine in the terminal", "mine while it worked"]);
    assert.match(d.ok(...command), /3 messages recorded as not typed by you are yours/);
    assert.deepEqual(persons(d), MINE);
    assert.deepEqual(d.events().map((r) => r.id).sort(), ids);
    assert.doesNotMatch(d.ok(...command), /are yours/);
  });

test("set right with `hooks` alone; with both off, one sentence says what to type", () => {
  const d = new Desk();
  d.ok("on", "hooks");
  const s = d.session(new Date()).prompt("mine in VS Code", vscode).answer();
  d.hook("Stop", s);
  asBefore(d);
  d.ok("off", "hooks");
  assert.match(d.ok("count"), /type `adapt on history`\.[^]*no message in them was recognized as yours: 1 message left out/);
  d.ok("on", "hooks");
  assert.deepEqual(persons(d), ["mine in VS Code"]);
});

test("a session was read and no message was recognized: `count` says so, with the number", () => {
  const d = new Desk();
  d.session().prompt("one", SCRIPTS[0] as object).answer().prompt("two", SCRIPTS[0] as object).answer();
  d.ok("on", "history");
  const said = d.ok("count");
  assert.match(said, /were read, but no message in them was recognized as yours: 2 messages left out/);
  assert.doesNotMatch(said, /recorded yet/);
});

test("a long prompt that came three times word for word is no correction, and `count` says how many", () => {
  const d = new Desk();
  const long = "please check the made up build and report what is wrong";
  const huge = "a made up line of a very long scheduled prompt\n".repeat(40);
  const s = d.session();
  for (const words of [long, long, long, huge, huge, huge]) s.prompt(words, vscode).answer();
  d.ok("on", "history");
  const c = countTurns(d.events());
  assert.deepEqual([c.repeated, c.turns.filter((t) => t.verdict !== "no").length], [6, 0]);
  assert.match(d.ok("count"), /Left out: 6 messages of 40 characters or more that came 3 times or more word for word/);
  // twice is still the person asking again
  const two = new Desk();
  two.session().prompt(long).answer().prompt(long).answer();
  two.ok("on", "history");
  assert.deepEqual(countTurns(two.events()).turns.map((t) => t.verdict), ["yes", "no"]);
});

test("what VS Code puts beside the words for a terminal or a browser tab is not stored", () => {
  const d = new Desk();
  const block = (text: string) => ({ type: "text", text });
  const terminal = '<terminal name="made up">made up output </terminal> and more made up output</terminal>';
  const tab = '<browser tabGroupId="1">made up page</browser>';
  const s = d.session();
  s.prompt("", { ...vscode, message: { role: "user", content: [block(terminal), block("why does it fail")] } }).answer();
  s.prompt("", { ...vscode, message: { role: "user", content: [block(tab), block("<browser_instruction>made up rules</browser_instruction>"), block("read the page")] } }).answer();
  s.prompt('<terminal name="x">made up inline output</terminal>\nand this', vscode).answer();
  d.ok("on", "history");
  assert.deepEqual(persons(d), ["and this", "read the page", "why does it fail"]);
  assert.ok(!d.kept().includes("made up output") && !d.kept().includes("made up page") && !d.kept().includes("made up rules") && !d.kept().includes("inline output"));
  assert.deepEqual(history(d.claude, projects([]), () => false).map((p) => p.raw).sort(), ["<terminal name=\"x\">made up inline output</terminal>\nand this", "read the page", "why does it fail"].sort());
});

test("a list of words that can not be read does not stop older records from being set right later", () => {
  const d = new Desk();
  windows(d);
  d.ok("on", "history");
  asBefore(d);
  const list = join(d.store, "never-store.txt");
  mkdirSync(list);
  assert.match(d.adapt(["count"]).out, /Older records could not be set right/);
  rmSync(list, { recursive: true });
  assert.match(d.ok("count"), /3 messages recorded as not typed by you are yours/);
  assert.deepEqual(persons(d), MINE);
});

test("answers without any message are not said to have had 0 messages left out", () => {
  const d = new Desk();
  d.session().prompt("one").answer();
  d.ok("on", "history");
  const file = join(d.folder, "events.jsonl");
  writeFileSync(file, readFileSync(file, "utf8").split("\n").filter((l) => !l.includes('"prompt.submitted"')).join("\n"));
  rmSync(join(d.folder, "history-read.json"), { force: true });
  rmSync(join(d.claude, "projects"), { recursive: true });
  assert.match(d.ok("count"), /No answer of Claude to a prompt of yours is recorded yet/);
});

});

/** The person's list of words that must never be stored. */
function put(d: Desk, text: string): void {
  d.ok("on", "about");
  writeFileSync(join(d.store, "never-store.txt"), text);
}
