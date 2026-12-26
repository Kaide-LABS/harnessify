// Who wrote a message, window by window: the terminal, VS Code, the SDK, `claude -p`. The shapes are those that Claude Code 2.1.358 writes, tried out with a listener in place of the model;
// the mark `origin: human` of VS Code is as seen on a real computer. Every word here is made up.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { admit, history, PRIVATE, projects } from "../layer/turns.ts";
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
  d.session().prompt("my file in the terminal").answer();
  const v = d.session().prompt("", beside("my file in VS Code")).answer().prompt("no, my file is wrong", vscode).answer();
  queued(v, "my file while it works", "claude-vscode").answer();
  v.prompt("a notice", { ...vscode, promptSource: "system", origin: { kind: "task-notification" } }).answer();
  d.session().prompt("my file in the app", { ...vscode, entrypoint: "claude-desktop" }).answer();
  SCRIPTS.forEach((more, i) => d.session().prompt(`of script ${i}`, more).answer());
  queued(d.session().prompt("of a script", SCRIPTS[1] as object), "queued by a script", "sdk-ts").answer();
  d.session().prompt("of a schedule in VS Code", { ...vscode, turnOrigin: "scheduled", scheduledTaskId: "made-up" }).answer();
}
const MINE = ["my file in VS Code", "my file in the app", "my file in the terminal", "my file while it works", "no, my file is wrong"];
const persons = (d: Desk): string[] => d.events().filter((r) => r.kind === "prompt.submitted" && r.author === "person").map((r) => r.text as string).sort();
describe("who wrote it", { concurrency: 4 }, () => {

test("the recorder: a window in which a person types counts, a script and a schedule do not", () => {
  const d = new Desk();
  windows(d);
  d.ok("on", "history");
  assert.deepEqual(persons(d), MINE);
  assert.ok(!d.kept().includes("made up lines") && !d.kept().includes("made up reminder"));
  assert.ok(!d.kept().includes("of script") && !d.kept().includes("of a schedule"));
  assert.match(d.ok("count"), /4 answers to prompts that you typed/);
  assert.match(d.ok("show", "history"), /a message of yours, while Claude was working/);
});

test("the hooks record a message of VS Code as the person's", () => {
  const d = new Desk();
  d.ok("on", "hooks");
  const s = d.session(new Date()).prompt("my file in VS Code", vscode).answer();
  d.hook("Stop", s);
  assert.deepEqual(persons(d), ["my file in VS Code"]);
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
  assert.doesNotMatch(d.kept().replace("Zebulon Quarrie\n", ""), /Zebulon|hunter2/);
  const read = admit(history(d.claude, projects([]), () => false), new Set([d.project]), "", ["Zebulon Quarrie"]);
  assert.deepEqual([read.turns.length, read.left[PRIVATE]], [0, 1]);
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

test("answers without any message are not said to have had 0 messages left out", () => {
  const d = new Desk();
  d.session().prompt("one").answer();
  d.ok("on", "history");
  const file = join(d.folder, "record.jsonl");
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
