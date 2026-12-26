// `adapt read --once` from the first screen to the measurement (R4, R9, R12, R13), with session files of invented text and a made-up `claude`.

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { CLI, Desk, git, put, tmp } from "../collect/testkit.ts";
import type { Session } from "../collect/testkit.ts";
import { fromHost } from "./hosts/claude.ts";
import { sends } from "./reader.ts";
import { run } from "./screens.ts";
import { fake } from "./reader-testkit.ts";
import type { Fake } from "./reader-testkit.ts";

interface Read { readonly out: string; readonly asked: string[] }
/** One run of the command, with what the person answers in turn. */
async function read(f: Fake, answers: string[], keyboard = true): Promise<Read> {
  const out: string[] = [];
  const asked: string[] = [];
  const rest = [...answers];
  await run("read", undefined, new Map([["--once", ""]]), {
    env: f.env,
    keyboard,
    say: (t = "") => void out.push(t),
    // "yes" stands for typing what the question asks for
    question: async (t) => {
      asked.push(t);
      out.push(t);
      const a = rest.shift() ?? null;
      return a === "yes" ? (/"(yes \d+)"/.exec(t)?.[1] ?? a) : a;
    },
  });
  return { out: out.join("\n"), asked };
}
const YES = ["all", "all", "yes"];
const world = (): { d: Desk; f: Fake } => {
  const d = new Desk();
  return { d, f: fake(d.env) };
};
/** The words of all turns that were sent. */
const payload = (f: Fake): string[] => f.calls().flatMap((c) => (c.system.includes("verdicts") ? [] : (JSON.parse(c.input).turns as { text: string }[]).map((t) => t.text)));
const kept = (d: Desk): string => ["sends.jsonl", "lastread.json", "measurement.txt", "spent.json"].map((n) => join(d.home, "adapt", n)).filter((p) => existsSync(p)).map((p) => readFileSync(p, "utf8")).join("\n");
const wish = (s: Session, text: string): Session => s.prompt(text).answer();

test("R4: only turns that the person typed are sent; an unknown shape is counted in status", async () => {
  const { d, f } = world();
  const P = "The user prefers planted things";
  const s = d.session();
  wish(s, "look at the build once more");
  s.prompt(P, { origin: undefined, isMeta: true, promptSource: "system" }).answer();
  s.prompt(`<task-notification>${P}</task-notification>`, { origin: { kind: "task-notification" }, promptSource: "system" }).answer();
  s.prompt(P, { origin: { kind: "peer" }, promptSource: "system" }).answer();
  s.prompt(P, { origin: undefined, promptSource: "sdk", entrypoint: "sdk-cli" }).answer();
  s.prompt(P, { origin: undefined, promptSource: undefined, isMeta: true, turnCompanion: true });
  s.prompt(P, { isCompactSummary: true, origin: undefined, promptSource: undefined });
  s.prompt(P, { isSidechain: true });
  s.line({ type: "attachment", attachment: { type: "queued_command", commandMode: "prompt", prompt: P, origin: { kind: "task-notification" } } });
  s.prompt(`fix this\n<pasted_content id="1a">\n${P}\n</pasted_content id="1a">\nplease`).answer();
  s.prompt(`cut off <pasted_content id="2b">\n${P}`).answer();
  s.prompt(P, { promptSource: "voice_note" }).answer();
  s.prompt(P, { promptSource: undefined }).answer();
  s.queued("and keep it short please");
  s.tool("Bash", { command: `echo '${P}'` }, { stdout: P }).answer(P);
  await read(f, ["all", "all", "yes"]);
  assert.deepEqual(payload(f), ["look at the build once more", "and keep it short please"]);
  assert.ok(!f.calls().some((c) => c.input.includes("planted")));
  const status = d.ok("status");
  assert.match(status, /1 {2}not typed by you \(shape user\/other\/human\)/);
  assert.match(status, /1 {2}not typed by you \(shape user\/sdk\/none\)/);
  assert.match(status, /2 {2}holds pasted text/);
  assert.ok(!status.includes("planted"));
});

test("R9: sends go only where the person confirms they went: account, route, project and filter", async () => {
  const { d, f } = world();
  const old = d.session(new Date(Date.now() - 10 * 86_400_000));
  wish(old, "words of the old account");
  const now = d.session();
  wish(now, "words of the new account");
  wish(now, "the password is hunter2-Xy9 for the box");
  d.session().prompt("words through a gateway").line({ type: "assistant", message: { id: "msg_bdrk_012", role: "assistant", content: [{ type: "text", text: "Done." }], stop_reason: "end_turn" } });
  const gate = d.session();
  wish(gate, "also in the gateway session");
  gate.line({ type: "assistant", message: { id: "chatcmpl-9", role: "assistant", content: [{ type: "text", text: "Done." }], stop_reason: "end_turn" } });
  d.session().prompt("these words have no answer");
  d.session(new Date(Date.now() - 40 * 86_400_000)).prompt("words from long ago").answer();
  // a second project that is not chosen, and a turn typed there in a session of the first
  const other = join(tmp(), "other place");
  mkdirSync(other);
  git(other, "init", "-q");
  const theirs = d.session();
  theirs.place = other;
  wish(theirs, "words of the other project");
  const moved = d.session();
  wish(moved, "words still in the first project");
  moved.place = other;
  wish(moved, "words typed in the other one after that");
  const came = d.session();
  came.place = other;
  wish(came, "words begun over there");
  came.place = d.project;
  wish(came, "words typed here but begun over there");

  const chooseFirst = async (account: string): Promise<string[]> => {
    const screen = await read(f, [""]);
    const n = /^\s*(\d+) {2}\d+ prompts {2}.*project$/m.exec(screen.out)?.[1] as string;
    const before = payload(f).length;
    await read(f, [n, account, "yes"]);
    return payload(f).slice(before);
  };
  const first = ["words of the old account", "words of the new account", "words still in the first project"];
  assert.deepEqual(await chooseFirst("all"), first);
  assert.deepEqual(await chooseFirst(new Date(Date.now() - 2 * 86_400_000).toISOString().slice(0, 10)), first.slice(1));
  for (const none of ["none", "no", "not sure", ""]) assert.deepEqual(await chooseFirst(none), [], none);
  const calls = f.calls().length;
  for (const auth of [null, { apiProvider: "bedrock", orgId: "o" }, { loggedIn: false }]) {
    f.plan({ auth });
    assert.match((await read(f, YES)).out, /Nothing was sent/);
  }
  f.plan({});
  assert.match((await read({ ...f, env: { ...f.env, ANTHROPIC_BASE_URL: "http://gateway.invalid" } }, YES)).out, /ANTHROPIC_BASE_URL is set/);
  put(d.claude, { "settings.json": JSON.stringify({ env: { ANTHROPIC_BASE_URL: "http://gateway.invalid" } }) });
  assert.match((await read(f, YES)).out, /ANTHROPIC_BASE_URL is set/);
  assert.equal(f.calls().length, calls);
  assert.ok(!kept(d).includes("hunter2") && !f.calls().some((c) => c.input.includes("hunter2")));
});

test("R10: a request holds no file name, tool name or word of the agent, and Adapt's hook records nothing of the reader's own call", async () => {
  const { d, f } = world();
  d.ok("on", "hooks");
  const s = d.session(new Date());
  s.prompt("change the header in there").tool("mcp__hidden__tool", {}, "secretive-result", {}, true).edit("hidden-name.ts", "x\n").answer("Shall I also do the hidden-answer?");
  wish(s, "yes and keep it short");
  await read(f, YES);
  const sent = f.calls().map((c) => c.input).join();
  for (const word of ["hidden", "secretive", "header.ts", d.project]) assert.ok(!sent.includes(word), word);
  assert.deepEqual((JSON.parse(f.calls()[0]?.input as string).turns as object[]).map((t) => Object.keys(t).join()), ["n,session,pos,asked,failed,text", "n,session,pos,asked,failed,text"]);
  assert.match(sent, /"asked":true/);
  const before = d.all().length;
  d.hook("UserPromptSubmit", s, {}, { ADAPT_READER: "1" });
  assert.equal(d.all().length, before);
  d.hook("UserPromptSubmit", s);
  assert.ok(d.all().length > before, "the same call without the mark is recorded");
});

test("R12: one yes is one send; the text is shown first and is what is sent", async () => {
  const { d, f } = world();
  wish(d.session(), "always end with a summary");
  wish(d.session(), "please always end with a summary again");
  const no = await read(f, ["all", "all", "p", "y"]);
  assert.match(no.out, /"text":"always end with a summary"/);
  assert.match(no.out, /Destination: Anthropic.*claude-haiku-5-5/);
  assert.match(no.out, /account in use now: Invented Org/);
  assert.match(no.out, /Estimate: under 1 cent \(prices of 2026-12-25\), never above 0\.50 dollars/);
  assert.ok(!no.out.includes("nobody@example.invalid"));
  assert.equal(f.calls().length, 0, '"y" is not "yes"');
  f.plan({ candidates: [{ do: "Always end with a summary.", lasting: "said", about_answers: true, quotes: [{ find: "end with a summary", say: "always end with a summary" }] }] });
  const yes = await read(f, ["all", "all", "p", "yes", "maybe", "y"]);
  assert.ok(yes.out.includes(f.calls()[0]?.input as string), "what was shown is what was sent, to the byte");
  assert.match(yes.out, /your words[\s\S]*\n +[\d-]{10}  always end with a summary\n/);
  assert.match(yes.out, /form: {2}4, an output style[\s\S]*After 30 days/);
  assert.match(yes.out, /rules found: 1[\s\S]*by form: 1: 0, 2: 0, 3: 0, 4: 1, 5: 0[\s\S]*called real: 1; of those fit forms 1 to 3: 0/);
  const report = readFileSync(join(d.home, "adapt/measurement.txt"), "utf8");
  for (const word of ["summary", "project/", d.project, "Invented", "nobody@"]) assert.ok(!report.includes(word), word);
  // the next day: nothing without a new yes, and nothing by itself
  const calls = f.calls().length;
  await read(f, ["all", "all"]);
  d.ok("on", "history");
  d.ok("on", "hooks");
  d.hook("SessionStart", d.session(), {}, f.env);
  for (const flag of ["off", "on"]) await run("read", undefined, new Map([["--daily", flag]]), { env: f.env, keyboard: true, say: () => {}, question: async () => null }).catch((e: Error) => assert.match(e.message, /not built/));
  assert.equal(f.calls().length, calls);
  assert.match(d.ok("sends"), /pass 1 {2}2 turns/);
  assert.match(d.ok("sends", "1"), /The text of a send is not kept/);
  assert.doesNotMatch(kept(d), /always end/);
  assert.equal(d.adapt(["forget", "project"], "no\n").status, 1);
  assert.ok(sends(join(d.home, "adapt")).length > 0, "a no removes nothing");
  d.ok("forget", "project", "--yes");
  assert.equal(sends(join(d.home, "adapt")).length, 0, "forget takes the log with it");
});

test("R12: without a person at the keyboard nothing is read or sent", async () => {
  const { d, f } = world();
  wish(d.session(), "always end with a summary");
  await assert.rejects(read(f, YES, false), /own yes/);
  for (const env of [f.env, { ...f.env, CLAUDECODE: "1" }]) {
    const r = spawnSync(process.execPath, ["--no-warnings", CLI, "read", "--once"], { env, input: "all\nall\nyes\n", encoding: "utf8", cwd: d.home });
    assert.equal(r.status, 1);
    assert.match(r.stderr, /only after your own yes/);
  }
  assert.equal(f.calls().length, 0);
  assert.ok(!existsSync(join(d.home, "adapt/sends.jsonl")));
});

test("private messages are left out before the first screen, under one number, and the screen says that this misses some", async () => {
  const { d, f } = world();
  const left = ["always keep answers short, I have cancer", "write a test, my salary is late", "the page for our church needs a header", "ich bin krank, bitte antworte kurz", "the password is hunter2-Xy9 for the page", "przycisk nie działa, dodaj test", "the scan of my lung is on the page"];
  for (const t of ["always end with a summary", ...left]) wish(d.session(), t);
  const { out } = await read(f, ["all", "all", "p", "yes"]);
  assert.deepEqual(payload(f), ["always end with a summary"]);
  assert.match(out, /To be sent: 1\. Left out: 7\.\n {7}7 {2}private, or perhaps, or not plainly about the work\n/);
  assert.match(out, /THAT MISSES SOME: a hint, or something private in plain words, can still be among them/);
  for (const word of ["cancer", "salary", "church", "krank", "hunter2", "lung"]) assert.ok(!out.includes(word) && !kept(d).includes(word), word);
  // no subject is named beside the number, on the screen or in a file
  assert.doesNotMatch(readFileSync(join(d.home, "adapt/lastread.json"), "utf8") + d.ok("status").split("\n").slice(0, 4).join(), /health|money|belief|family/);
});

test("what `read` keeps: numbers, and words only of offers that the person called real and chose to keep", async () => {
  const plan = { candidates: [
    { do: "End with a summary.", lasting: "said", quotes: [{ find: "end with a summary", say: "always end with a summary" }] },
    { do: "Use tabs.", lasting: "said", quotes: [{ find: "always use tabs", say: "always use tabs" }] },
  ] };
  for (const [answers, stays] of [[["y", "n", "keep"], ["summary"]], [["n", "y", "no"], []], [["n", "n", "keep"], []], [["y", "y", "keep"], ["summary", "tabs"]], [["q"], []]] as const) {
    const { d, f } = world();
    wish(d.session(), "always end with a summary");
    wish(d.session(), "always use tabs");
    f.plan(plan);
    const { out } = await read(f, [...YES, ...answers]);
    assert.match(out, /nothing of them is kept unless you say so at the end/);
    const all = readdirSync(join(d.home, "adapt"), { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => readFileSync(join(e.parentPath, e.name), "utf8")).join("\n");
    // both offers stand in one order or the other
    const first = out.indexOf("always end with a summary\n") < out.indexOf("always use tabs\n");
    const want = (first ? stays : stays.length === 1 ? ["tabs"] : stays) as readonly string[];
    for (const word of ["summary", "tabs"]) assert.equal(all.includes(`always ${word === "tabs" ? "use tabs" : "end with a summary"}`), want.includes(word), `${answers.join()}: ${word}`);
    assert.equal(existsSync(join(d.home, "adapt/offers.txt")), stays.length > 0);
    assert.equal(d.adapt(["status"]).err, "", "what was chosen is not taken for something from before");
  }
});

// a real terminal, where the system can make one without help
test("in a real terminal the command asks, and inside Claude Code it refuses", { skip: process.platform !== "linux" }, () => {
  const { d, f } = world();
  wish(d.session(), "always end with a summary");
  const at = (env: NodeJS.ProcessEnv) => spawnSync("script", ["-qec", `'${process.execPath}' --no-warnings '${CLI}' read --once`, "/dev/null"], { env, input: "\n", encoding: "utf8", cwd: d.home, timeout: 30_000 }).stdout;
  // these tests can themselves run below Claude Code, and then it has to refuse
  assert.match(at(f.env), fromHost(process.pid) ? /only after your own yes/ : /Which take part\?[\s\S]*No project chosen/);
  assert.match(at({ ...f.env, CLAUDECODE: "1" }), /only after your own yes/);
});
