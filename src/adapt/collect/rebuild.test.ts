// Records of an earlier version, which hold words: every command says so, nothing is put beside them, and `adapt rebuild` makes labels of them only after the person's yes. All words are made up.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { appendFileSync, existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { fromHost } from "../layer/hosts/claude.ts";
import { rebuild } from "./rebuild.ts";
import { idOf } from "./seal.ts";
import { Store } from "./store.ts";
import { CLI, Desk, print, put } from "./testkit.ts";

const W = "PLANTED";
/** What the version before wrote, in its own shape: words, names of tools and skills, Claude Code's numbers. */
function asBefore(d: Desk): void {
  const key = d.config().key as string;
  const at = (kind: string, id: string, e: { timestamp: string; sessionId: string }, turn: string, author: string, body: object, text: string | null = null): string =>
    `${JSON.stringify({ v: 1, id: idOf(key, id), kind, schema: `${kind}@1`, at: e.timestamp, span: null, recorded_at: e.timestamp, subject: { person: "p_1", project: d.id, session: e.sessionId, host: "claude-code" }, source: { adapter: "history", adapter_version: "0.1.0", origin: "session file", ref: `turn:${turn}` }, basis: "stated", author, confidence: 1, body, text, redactions: 0, sensitivity: "high", consent: { grant: "g_1", may_leave: "same_route" }, expires_at: new Date(Date.parse(e.timestamp) + 90 * 86_400_000).toISOString(), derived_from: [], exposure: [] })}\n`;
  let out = "";
  for (const f of readdirSync(join(d.claude, "projects"), { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".jsonl"))) {
    let turn = "";
    let replied = "";
    for (const l of readFileSync(join(d.claude, "projects", f), "utf8").split("\n").filter((l) => l.includes('"timestamp"'))) {
      const e = JSON.parse(l);
      if (typeof e.promptId === "string") turn = e.promptId;
      if (e.type === "user" && typeof e.message.content === "string") out += at("prompt.submitted", e.uuid, e, turn, "person", { chars: e.message.content.length, pasted_spans: 0, pasted_chars: 0, quoted_chars: 0, text_left_out: null, command: null, while_working: false }, e.message.content);
      else if (e.type === "assistant" && replied !== turn) (replied = turn), (out += at("action.replied", `${turn}:replied`, e, turn, "agent", {}));
      for (const b of Array.isArray(e.message.content) ? e.message.content : []) if (b.type === "tool_result") out += at("action.tool", `${b.tool_use_id}:tool`, e, turn, "agent", { tool: `mcp__${W}__x`, ok: true, refused_by_person: false, skill: `${W}-skill` }), (out += at("outcome.edit_reverted", `${b.tool_use_id}:edit:lost`, e, turn, "host", { lines: 4, surviving: 0, minutes: 3, back_to_commit: true, unsure: false }));
    }
  }
  rmSync(join(d.folder, "record.jsonl"), { force: true });
  for (const f of readdirSync(d.folder).filter((f) => /^(?:history|hooks|git|all)-/.test(f))) rmSync(join(d.folder, f));
  put(d.folder, { "events.jsonl": out, "about-answers.txt": `Role:\n- ${W} gardener\n`, "hooks-sessions.json": JSON.stringify({ [`/home/${W}/x.jsonl`]: {} }), "git-waiting.json": JSON.stringify([{ path: `/${W}/a.ts`, branch: `refs/heads/${W}` }]) });
  writeFileSync(join(d.store, "config.json"), JSON.stringify({ ...d.config(), v: 1 }));
}
/** A desk with four messages of two sessions, recorded by the version before. */
function old(): Desk {
  const d = new Desk();
  d.session(new Date(Date.now() - 9e6)).prompt(`fix the parser ${W}`).answer().prompt("no, that's wrong. rename the variable").answer();
  d.session(new Date(Date.now() - 8e6)).prompt("write a test for the parser").tool("Edit", {}, {}).answer().prompt("make it shorter").answer();
  d.ok("on", "history");
  asBefore(d);
  return d;
}
interface Told { readonly out: string; readonly done: boolean }
async function run(d: Desk, answer: string | null, before?: () => void): Promise<Told> {
  const out: string[] = [];
  const done = await rebuild(new Store(d.store), { keyboard: true, say: (t = "") => void out.push(t), question: async (t) => (out.push(t), before?.(), answer) });
  return { out: out.join("\n"), done };
}
const prompts = (d: Desk) => d.events().filter((r) => r.kind === "prompt.submitted");
const files = (d: Desk): string => readdirSync(join(d.home, "adapt"), { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => readFileSync(join(e.parentPath, e.name), "utf8")).join("\n");

describe("records from before", { concurrency: 4 }, () => {

test("every command says that words are still there; nothing is put beside them, and none of them removes anything", () => {
  const d = old();
  const words = readFileSync(join(d.folder, "events.jsonl"), "utf8");
  const commands = [["status"], ["on"], ["show"], ["count"], ["count", "--settle"], ["on", "history"], ["ask", "--yes"], ["sends"], ["start", "--numbers"], ["undo"], ["servers", "--numbers"], ["off", "git"], ["--help"]];
  for (const c of commands) {
    const r = d.adapt(c);
    assert.match(r.err, /still hold words that you typed: records of 1 project \([^]*`adapt rebuild`[^]*`adapt forget project`/, c.join(" "));
    assert.ok(!(r.out + r.err).includes(W), c.join(" "));
    if (["show", "count", "on history", "ask --yes"].includes(c.join(" "))) assert.match(r.err, /from an earlier version\. First decide about them/, c.join(" "));
  }
  // the checks of skills are another program
  const checks = spawnSync(process.execPath, ["--no-warnings", join(import.meta.dirname, "../main.ts"), "check-skills", "--no-record"], { env: d.env, cwd: d.project, encoding: "utf8" });
  assert.match(checks.stderr, /still hold words that you typed/);
  assert.match(d.ok("status"), /RECORDS OF AN EARLIER VERSION, WITH YOUR WORDS: \d+ KB/);
  assert.equal(readFileSync(join(d.folder, "events.jsonl"), "utf8"), words);
  assert.equal(existsSync(join(d.folder, "record.jsonl")), false);
  // with nothing from before there is no such sentence
  assert.equal(new Desk().adapt(["status"]).err, "");
});

test("the earlier program in Claude Code is stopped by the first command; a hook of today puts nothing beside the words", () => {
  const d = old();
  d.ok("off");
  const c = d.config();
  c.projects[d.id].on = { hooks: { grant: "g_1", since: new Date(0).toISOString() } };
  writeFileSync(join(d.store, "config.json"), JSON.stringify({ ...c, v: 1 }));
  assert.match(d.adapt(["status"]).err, /The earlier program that Claude Code was running is stopped, because it stored words\. `adapt on hooks`/);
  assert.equal(d.config().v, 2, "which the earlier program does not take");
  assert.ok(!existsSync(join(d.folder, "git-waiting.json")), "names of files that it remembered are gone");
  // today's hook
  const other = new Desk();
  other.ok("on", "hooks");
  const before = print(d.folder);
  const s = d.session(new Date()).prompt("write one more").answer();
  const r = spawnSync(process.execPath, ["--no-warnings", other.hookFile(), d.store], { env: d.env, cwd: d.project, input: d.payload("Stop", s), encoding: "utf8" });
  assert.deepEqual([r.status, r.stdout, r.stderr], [0, "", ""]);
  assert.deepEqual(print(d.folder), before);
});

test("`adapt rebuild` as the very first command stops the earlier program too, before it asks; if it can not, it takes no word out", async () => {
  const running = (d: Desk): void => {
    const c = d.config();
    c.projects[d.id].on = { hooks: { grant: "g_1", since: new Date(0).toISOString() } };
    writeFileSync(join(d.store, "config.json"), JSON.stringify({ ...c, v: 1 }));
  };
  for (const answer of ["no", "yes"]) {
    const d = old();
    running(d);
    const r = await run(d, answer, () => assert.equal(d.config().v, 2, "stopped before the question"));
    assert.match(r.out, /^The earlier program that Claude Code was running is stopped, because it stored words/);
    assert.equal(r.done, answer === "yes");
    assert.equal(d.config().v, 2);
  }
  // nothing recorded yet, but the earlier program runs
  const d = old();
  running(d);
  for (const f of ["events.jsonl", "about-answers.txt"]) rmSync(join(d.folder, f));
  assert.match((await run(d, "yes")).out, /is stopped, because it stored words[^]*There is nothing from an earlier version/);
  // another command holds the settings
  const busy = old();
  running(busy);
  const words = readFileSync(join(busy.folder, "events.jsonl"), "utf8");
  put(busy.store, { [`config.lock/${process.pid}-other-x`]: "" });
  const r = await run(busy, "yes");
  assert.equal(r.done, false);
  assert.match(r.out, /could not be stopped[^]*No record was changed/);
  assert.equal(readFileSync(join(busy.folder, "events.jsonl"), "utf8"), words);
});

test("a no changes nothing; a yes makes labels, says before what is lost, and no word is left", async () => {
  const d = old();
  d.adapt(["status"]);
  const [, gone] = readdirSync(join(d.claude, "projects"), { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".jsonl")).map((f) => join(d.claude, "projects", f)).sort((a, b) => Number(readFileSync(a, "utf8").includes("rename")) - Number(readFileSync(b, "utf8").includes("rename"))) as [string, string];
  // the first session is no longer there
  rmSync(gone);
  const claude = print(d.claude);
  const before = print(join(d.home, "adapt"));
  for (const answer of ["", "y", "no", null]) {
    const r = await run(d, answer);
    assert.equal(r.done, false);
    assert.match(r.out, /No record was changed/);
    assert.deepEqual(print(join(d.home, "adapt")), before);
  }
  const r = await run(d, "yes");
  assert.equal(r.done, true);
  const [asked, after] = r.out.split("Type yes to do it");
  assert.match(asked as string, /From before: 10 events, 4 messages of yours among them\.\n {2}Claude Code still has 2 of these messages: with what belongs to them they become 6 events in labels\.\n {2}LOST: 4 events, 2 messages of yours among them[^]*LOST: what you answered to `adapt ask`[^]*LOST everywhere: the words themselves/);
  assert.match(after as string, /6 events in labels[^]*The words are gone/);
  assert.ok(!r.out.includes(W));
  assert.deepEqual(print(d.claude), claude, "Claude Code's own files are as they were");
  assert.ok(!files(d).includes(W) && !files(d).includes("shorter") && !files(d).includes("parser"));
  assert.deepEqual(readdirSync(d.folder).sort(), ["project.txt", "record.jsonl"]);
  assert.deepEqual(prompts(d).map((e) => [e.text, e.body.task]), [["write a test for the parser", "test"], ["make it shorter", null]]);
  assert.deepEqual(d.events().filter((e) => /outcome|tool/.test(e.kind)).map((e) => [e.kind, e.by, e.body.tool ?? e.body.lines]), [["action.tool", "history", "Edit"], ["outcome.edit_reverted", "git", 4]]);
  assert.equal(d.adapt(["status"]).err, "");
  assert.match(d.ok("count"), /2 answers to prompts that you typed/);
  assert.equal(prompts(d).length, 2, "and nothing comes twice");
  assert.match((await run(d, "yes")).out, /There is nothing from an earlier version/);
});

test("what was forgotten and what was judged stays so", async () => {
  const d = old();
  const events = readFileSync(join(d.folder, "events.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
  const id = (text: string): string => events.find((e) => e.text?.includes(text)).id;
  assert.match(d.ok("forget", id(W)), /The event is gone/);
  assert.ok(!readFileSync(join(d.folder, "events.jsonl"), "utf8").includes(`parser ${W}`));
  put(d.folder, { "labels.json": JSON.stringify({ drawn: [], labels: { [id("shorter")]: "yes" } }) });
  // one more is forgotten while the question is open
  assert.equal((await run(d, "yes", () => void d.ok("forget", id("rename")))).done, true);
  assert.deepEqual(prompts(d).map((e) => e.text), ["write a test for the parser", "make it shorter"]);
  assert.match(d.ok("count"), /You judged 1 of/);
  d.ok("count");
  assert.equal(prompts(d).length, 2);
});

test("a stop at any step loses no label and hides no word: the next command says so, and the same command ends it", async () => {
  // the program is stopped at each call that changes a file, one after the other
  const code = (d: Desk): string => `
    const fs = require("node:fs"); let n = 0;
    for (const f of ["rmSync", "renameSync", "writeFileSync"]) { const real = fs[f]; fs[f] = (...a) => { if (globalThis.armed && String(a[0]).includes("adapt") && n++ === Number(process.env.AT)) process.kill(process.pid, "SIGKILL"); return real(...a); }; }
    require("node:module").syncBuiltinESMExports();
    (async () => { const { rebuild } = await import(${JSON.stringify(pathToFileURL(join(import.meta.dirname, "rebuild.ts")).href)}); const { Store } = await import(${JSON.stringify(pathToFileURL(join(import.meta.dirname, "store.ts")).href)});
    const ok = await rebuild(new Store(${JSON.stringify(d.store)}), { keyboard: true, say() {}, question: async () => ((globalThis.armed = true), "yes") }); process.exit(ok ? 0 : 3); })();`;
  let stops = 0;
  for (let at = 0; at < 30; at++) {
    const d = old();
    d.adapt(["status"]);
    const r = spawnSync(process.execPath, ["--no-warnings", "-e", code(d)], { env: { ...d.env, AT: String(at) }, encoding: "utf8" });
    if (r.status === 0) break;
    assert.equal(r.signal ?? "SIGKILL", "SIGKILL", r.stderr);
    stops++;
    const words = files(d).includes(W) || files(d).includes("make it shorter");
    if (words) assert.match(d.adapt(["status"]).err, /still hold words that you typed/, `stop ${at}`);
    // meanwhile Claude Code threw its files away: what was made is still there
    const made = existsSync(join(d.folder, "record.jsonl"));
    if (made) rmSync(join(d.claude, "projects"), { recursive: true });
    if (words) assert.equal((await run(d, "yes")).done, true);
    assert.ok(!files(d).includes(W) && !files(d).includes("make it shorter"), `stop ${at}`);
    assert.equal(d.all().filter((e) => e.kind === "prompt.submitted").length, 4, `stop ${at}`);
    assert.equal(d.adapt(["status"]).err, "");
  }
  assert.ok(stops >= 4, `${stops} stops`);
});

test("10,000 events, 8 MB: it reads, asks and rewrites in seconds", { timeout: 120_000 }, async () => {
  const d = new Desk();
  const s = d.session(new Date(Date.now() - 9e6));
  let text = "";
  for (let i = 0; i < 5000; i++) {
    const id = (n: number): string => `0000000${n}-0000-4000-8000-${String(i).padStart(12, "0")}`;
    const base = { isSidechain: false, timestamp: new Date(s.now + i * 1000).toISOString(), cwd: d.project, sessionId: s.id };
    text += `${JSON.stringify({ ...base, type: "user", uuid: id(1), promptId: id(2), message: { role: "user", content: `add a test for the parser and explain step ${i} ${"in short words ".repeat(18)}` }, origin: { kind: "human" }, promptSource: "typed" })}\n${JSON.stringify({ ...base, type: "assistant", uuid: id(3), message: { role: "assistant", content: [{ type: "text", text: "Done." }], stop_reason: "end_turn" } })}\n`;
  }
  appendFileSync(s.file, text);
  d.ok("on", "about");
  asBefore(d);
  assert.ok(readFileSync(join(d.folder, "events.jsonl"), "utf8").length > 8_000_000);
  const from = performance.now();
  assert.equal((await run(d, "yes")).done, true);
  assert.ok(performance.now() - from < 30_000, `${performance.now() - from} ms`);
  assert.equal(new Store(d.store).read(d.id).records.length, 10_000);
  assert.ok(!files(d).includes("short words"));
});

test("damaged lines are said to be lost, before the question", async () => {
  const d = old();
  assert.doesNotMatch((await run(d, "no")).out, /damaged/);
  appendFileSync(join(d.folder, "events.jsonl"), `{ half a line of ${W}\n`);
  assert.match((await run(d, "no")).out, /LOST: 1 damaged line\. It can not be read, so nothing can be made of it, and it goes with the words\./);
  appendFileSync(join(d.folder, "events.jsonl"), "{}\n");
  const r = await run(d, "yes");
  assert.match(r.out, /LOST: 2 damaged lines\. They can not be read, so nothing can be made of them, and they go with the words\./);
  assert.ok(r.done && !files(d).includes(W));
});

test("not through a pipe and not inside Claude Code", { timeout: 60_000 }, () => {
  const d = old();
  d.adapt(["status"]);
  const before = print(join(d.home, "adapt"));
  assert.match(d.adapt(["rebuild"], "yes\n").err, /only after your own yes\. Run it yourself in a terminal/);
  assert.match(d.adapt(["rebuild", "--yes"], "yes\n", { CLAUDECODE: "1" }).err, /only after your own yes/);
  if (process.platform === "linux") {
    const at = (env: NodeJS.ProcessEnv): string => spawnSync("script", ["-qec", `'${process.execPath}' --no-warnings '${CLI}' rebuild`, "/dev/null"], { env, input: "no\n", encoding: "utf8", cwd: d.home, timeout: 30_000 }).stdout;
    assert.match(at({ ...d.env, CLAUDECODE: "1" }), /only after your own yes/);
    // these tests can themselves run below Claude Code, and then it has to refuse
    assert.match(at({ ...d.env, CLAUDECODE: undefined }), fromHost(process.pid) ? /only after your own yes/ : /No record was changed/);
  }
  assert.deepEqual(print(join(d.home, "adapt")), before);
});

test("settings that are lost or can not be read: nothing can be made, it says so, and the words can still go", async () => {
  for (const spoil of [(f: string) => rmSync(f), (f: string) => writeFileSync(f, "{ half")]) {
    const d = old();
    assert.equal(d.id.length, 17);
    spoil(join(d.store, "config.json"));
    assert.match(d.adapt(["status"]).err, /still hold words that you typed/);
    const r = await run(d, "yes");
    assert.match(r.out, /Claude Code still has 0 of these messages[^]*LOST: 10 events, 4 messages/);
    assert.equal(r.done, true);
    assert.ok(!files(d).includes(W));
  }
});

test("the log and the offers of the reader: the words go, the numbers stay; offers that were chosen are left alone", async () => {
  const d = new Desk();
  const at = new Date().toISOString();
  put(join(d.home, "adapt"), { "sends.jsonl": `${JSON.stringify({ at, model: "claude-haiku-5-5", pass: 1, turns: 7, system: W, text: `${W} words` })}\n{ half ${W}\n`, "offers.txt": `your words: ${W}\n`, "offers.txt.0b0b0b0b-0000-4000-8000-000000000000.tmp": W });
  assert.match(d.adapt(["status"]).err, /still hold words that you typed: [^]*offers\.txt[^]*sends\.jsonl/);
  assert.match((await run(d, "yes")).out, /From `adapt read`: offers\.txt and sends\.jsonl/);
  assert.ok(!files(d).includes(W));
  assert.deepEqual(JSON.parse(readFileSync(join(d.home, "adapt/sends.jsonl"), "utf8")), { at, model: "claude-haiku-5-5", pass: 1, turns: 7, chars: `${W} words`.length });
  assert.match(d.ok("sends"), /pass 1 {2}7 turns {2}13 characters/);
  put(join(d.home, "adapt"), { "offers.txt": "# You chose to keep these words of yours.\nmine\n" });
  assert.equal(d.adapt(["status"]).err, "");
});

});
