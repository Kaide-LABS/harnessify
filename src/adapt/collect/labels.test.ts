// The recorder keeps labels, not words: by the form of its data, along the whole way, and how good the labels are. Every message here is made up; PLANTED stands for whatever a person may type.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { wordsOf } from "./again.ts";
import { room } from "./core.ts";
import { KINDS, line, memo, Misfit, numberOf } from "./form.ts";
import type { Envelope } from "./form.ts";
import { judge } from "./judge.ts";
import { labels } from "./label.ts";
import { idOf, seal } from "./seal.ts";
import { Store } from "./store.ts";
import type { Config } from "./store.ts";
import { mayBePrivate, mayGo, touches } from "./topics.ts";
import { Desk, tmp } from "./testkit.ts";

const W = "PLANTED";
const set = (name: string): string[][] => readFileSync(new URL(`./sets/${name}.txt`, import.meta.url), "utf8").split("\n").filter((l) => l !== "" && !l.startsWith("#")).map((l) => l.split("|"));
const read = (text: string, before: string | null = null) => labels({ text, chars: text.length, pasted: 0, quoted: 0, command: null, before, hidden: () => false });

/** A record of this kind with a value that is allowed in every field. */
function good(kind: string): Envelope {
  const k = KINDS[kind] as (typeof KINDS)[string];
  const body = Object.fromEntries(Object.entries(k.body).map(([f, r]) => [f, r === "boolean" ? true : r === "number" ? 3 : "many" in r ? [r.many[0]] : r[0]])) as Envelope["body"];
  const by = kind.startsWith("outcome") ? "git" : /^(?:identity|statement)/.test(kind) ? "about" : "hooks";
  return { v: 2, id: `sig_${"0a".repeat(10)}`, kind, at: "2026-01-01T00:00:00.000Z", expires_at: "2999-01-01T00:00:00.000Z", by, author: k.authors[0] as string, session: "0".repeat(12), turn: "f".repeat(12), body };
}

describe("labels, not words", { concurrency: 4 }, () => {

test("free text is refused in every field of every kind of event, by the one way into the record", () => {
  const texts: unknown[] = [W, `${W} a sentence that somebody typed`, "cancer", "", " ", `python ${W}`, "Python", [W], ["python", W], [["python"]], { [W]: 1 }, { python: "python" }, `${"0".repeat(12)}${W}`, "2026-01-01", -1, 1.5, Number.NaN, 1e13];
  let tried = 0;
  const store = new Store(tmp());
  const project = "proj_000000000001";
  store.append(project, [good("action.replied")]);
  const before = readFileSync(store.events(project), "utf8");
  for (const kind of Object.keys(KINDS)) {
    const r = good(kind);
    assert.equal(JSON.parse(line(r)).kind, kind, "the good one goes in");
    const spoiled: [string, unknown][] = [];
    for (const t of texts) {
      for (const f of Object.keys(r)) {
        // a session and a turn may be missing
        if (f === "v" && t === 2) continue;
        spoiled.push([f, { ...r, [f]: t }]);
      }
      for (const [f, rule] of Object.entries(KINDS[kind]?.body ?? {})) if (!(rule === "number" && typeof t === "number" && Number.isInteger(t) && t >= 0 && t <= 1e12)) spoiled.push([f, { ...r, body: { ...r.body, [f]: t } }]);
      spoiled.push(["another field", { ...r, [W]: t }], ["another field of the body", { ...r, body: { ...r.body, [W]: t } }], ["text", { ...r, text: t }]);
    }
    for (const [f, bad] of spoiled) {
      tried++;
      const wrong = (e: unknown): boolean => e instanceof Misfit && !e.message.includes(W);
      assert.throws(() => line(bad as Envelope), wrong, `${kind}: ${f}: ${JSON.stringify(bad)}`);
      assert.throws(() => store.append(project, [bad as Envelope]), wrong);
      assert.throws(() => store.write(project, [bad as Envelope]), wrong);
    }
  }
  assert.ok(tried > 2000, `${tried}`);
  assert.equal(readFileSync(store.events(project), "utf8"), before, "and nothing of it reached the file");
  assert.deepEqual(readdirSync(store.dir(project)), ["record.jsonl"]);
});

test("a source can not get text in, whatever it hands over", () => {
  const m = { name: "hooks", collects: "c", used_for: "u", emits: Object.keys(KINDS) };
  for (const [kind, k] of Object.entries(KINDS)) {
    const d = { kind, at: new Date().toISOString(), author: k.authors[0] as string, key: W, session: `${W} session`, turn: `${W} turn`, body: {} };
    assert.ok(!JSON.stringify(seal(d, m, "k")).includes(W), "random numbers are kept as fingerprints only");
    for (const f of [...Object.keys(k.body), "text", W]) assert.throws(() => seal({ ...d, body: { [f]: W } }, m, "k"), (e: Error) => !e.message.includes(W));
    assert.throws(() => seal({ ...d, author: W }, m, "k"), (e: Error) => !e.message.includes(W));
  }
});

test("what a source remembers holds no text either", () => {
  for (const bad of [W, { [W]: 1 }, { a: [W] }, { last: W }, [[W]], { cursor: { going: { cwd: "/home/somebody/x" } } }, "main", "a.ts"]) assert.throws(() => memo(bad), Misfit, JSON.stringify(bad));
  assert.equal(numberOf(W).includes(W), false);
  assert.match(numberOf(W), /^[0-9a-f]{32}$/);
  const id = "11111111-1111-4111-8111-111111111111";
  assert.equal(numberOf(id), id);
});

test("PLANTED in every place of a session: nothing of it is in any file, message or output of ours", () => {
  const d = new Desk({ "a.ts": "one\ntwo\nthree\n", [`${W}-folder/x.ts`]: "x\n", "CLAUDE.md": `${W}\n` });
  const out: string[] = [];
  for (const s of ["hooks", "git", "history"]) out.push(d.ok("on", s));
  const s = d.session(new Date(Date.now() + 1000));
  const hook = (name: string, more: object = {}): void => {
    const r = d.hook(name, s, more);
    assert.equal(r.status, 0);
    out.push(r.out, r.err);
  };
  s.place = join(d.project, `${W}-folder`);
  s.prompt("add a test").answer().prompt("no, that's wrong. fix the bug in the python script").answer().prompt(`fix the ${W} in python, the ${W} is wrong`, { permissionMode: W, gitBranch: W, version: W }).edit(`${W}-folder/x.ts`, `${W} one\n${W} two\n`);
  hook("UserPromptSubmit", { prompt: W, permission_mode: W });
  s.tool("Skill", { skill: W }, W).tool(W, { [W]: W }, W, {}, true).tool(`mcp__${W}__${W}`, {}, W).tool("Bash", { command: `echo ${W} > ${W}` }, { stdout: W });
  s.line({ type: "assistant", effort: W, message: { id: W, role: "assistant", model: `claude-${W}`, content: [{ type: "text", text: `${W}?` }, { type: "tool_use", id: W, name: W, input: { file_path: W } }], stop_reason: W, usage: { input_tokens: W, output_tokens: 5 } } });
  hook("Stop");
  // an open tool and an open turn are remembered between two hooks
  s.answer(W);
  hook("Stop");
  s.prompt(`/${W.toLowerCase()} ${W}`).answer().prompt(`<command-name>/${W}</command-name><command-args>${W}</command-args>`).answer().prompt(`${W}\n<pasted_content id="${W}">${W}</pasted_content id="${W}">\n> ${W}`).answer();
  s.prompt(W, { promptId: `${W} id`, sessionId: `${W} session`, uuid: `${W} uuid`, entrypoint: W }).answer().prompt(W, { promptSource: W, origin: { kind: W } }).answer().prompt(W, { origin: { kind: "human" }, promptSource: W }).answer();
  s.line({ type: "attachment", attachment: { type: "queued_command", commandMode: "prompt", prompt: W, source_uuid: W, origin: { kind: W } } });
  s.prompt("x", { timestamp: W }).prompt(`${W} `.repeat(400)).answer();
  hook("Interrupt", { prompt_id: W, source: "user", reason: W });
  hook("Interrupt", { prompt_id: s.turn, source: W, reason: W });
  hook(W);
  hook("SessionEnd", { reason: W, [W]: W });
  s.raw(`{"type":"user","message":{"content":"${W}`);
  s.now = Date.now() - 100_000;
  for (const c of [["count"], ["count", "--list"], ["count", "--compare"], ["count", "--aa"], ["status"], ["show", "--last", "500"]]) out.push(d.ok(...c));
  for (const r of d.events().slice(0, 40)) out.push(d.ok("show", r.id));
  out.push(d.adapt(["ask"], `${W}\n`).out, JSON.stringify(d.adapt(["show", W])).replaceAll(`"${W}"`, "").replace(W, "")); // what was typed as a command is said back
  assert.ok(d.events().length > 24, `${d.events().length}`);
  assert.ok(!d.kept().toUpperCase().includes(W), /.{80}PLANTED.{20}/is.exec(d.kept())?.[0]);
  assert.ok(!out.join("\n").replaceAll(d.project, "").toUpperCase().includes(W), /.{80}PLANTED.{20}/is.exec(out.join("\n"))?.[0]);
  // nor in the copy of our program, or in a file that is only named so
  for (const f of readdirSync(join(d.home, "adapt"), { recursive: true, encoding: "utf8" })) assert.ok(!f.toUpperCase().includes(W), f);
  assert.equal(d.events().find((r) => r.body.reaction === "corrected" && Array.isArray(r.body.names))?.body.task, "fix", "and the message was understood all the same");
});

test("a failure note does not quote what an error says", () => {
  const d = new Desk();
  d.ok("on", "hooks");
  const lib = dirname(d.hookFile());
  writeFileSync(join(lib, "sources/hooks.mjs"), readFileSync(join(lib, "sources/hooks.mjs"), "utf8").replace("*onHook(event", "*onHook(event) { throw new Error('PLANTED words of a message'); }, *before(event"));
  d.hook("Stop", d.session(new Date()).prompt("x").answer());
  assert.match(d.ok("status"), /Last failure: .* at Stop: something that was not foreseen/);
  assert.ok(!Object.values(readdirSync(d.store)).some((f) => f.endsWith(".json") && readFileSync(join(d.store, f), "utf8").includes(W)));
});

test("a private message gets no label at all, and looks like one that was not understood", () => {
  const d = new Desk();
  const s = d.session();
  s.prompt("write the parser").answer();
  for (const t of ["no, that is wrong, my therapist wants the python script", "asdf qwer", "Bitte kürzer", "mam raka i jutro idę do szpitala", "make it shorter"]) s.prompt(t).answer();
  d.ok("on", "history");
  const [, ...bodies] = d.events().filter((r) => r.kind === "prompt.submitted").map((r) => r.body);
  for (const b of bodies.slice(0, 4)) assert.deepEqual(b, { labelled: false, reaction: null, why: null, task: null, stage: null, names: null, size: null, pasted: null, quoted: null, command: null, while_working: false, repeated: false });
  const shown = d.ok("show");
  assert.equal(shown.match(/a message of yours: not labelled/g)?.length, 5);
  assert.doesNotMatch(shown, /health|private|therap/i);
  // not one of the kinds of labels names such a subject
  assert.doesNotMatch(JSON.stringify(KINDS), /health|medic|salary|relig|politic|sexual|legal|family|staff|private\b|sensitive/i);
});

test("`show` says in plain words what was understood", () => {
  const d = new Desk();
  d.session().prompt("fix the bug in the python script").answer().prompt("no, that's wrong. rename the variable").answer().prompt("great, commit it to git").answer().prompt("/compact").answer();
  d.ok("on", "history");
  const out = d.ok("show");
  assert.match(out, /a message of yours: .*the task: fix; the stage: make; about python; short\n/);
  assert.match(out, /a message of yours: you corrected Claude; the task: change; the stage: make; short\n/);
  assert.match(out, /a message of yours: you agreed; the task: git; the stage: finish; about git; short\n/);
  assert.match(out, /a message of yours: .*with \/compact; short\n/);
});

test("asking for the same again is seen across two hooks, though no word is kept in between", () => {
  const d = new Desk();
  d.ok("on", "hooks");
  const s = d.session(new Date(Date.now() + 1000)).prompt("please write the export of the monthly report").answer();
  d.hook("Stop", s);
  assert.ok(!d.kept().includes("monthly"));
  s.prompt("Please write the export of the monthly report!").answer();
  d.hook("Stop", s);
  assert.deepEqual(d.events().filter((r) => r.kind === "prompt.submitted").map((r) => r.body.why), ["no sign of a correction", "asks the same again"]);
});

test("--settle and --label read a message again from Claude Code's own file, and say so if it is gone", () => {
  const d = new Desk();
  const first = d.session(new Date(Date.now() - 9e6)).prompt("write the parser").answer().prompt("make it shorter").answer();
  d.session(new Date(Date.now() - 8e6)).prompt("write the parser").answer().prompt("bitte ohne kommentare").answer();
  d.ok("on", "history");
  assert.ok(!d.kept().includes("shorter") && !d.kept().includes("kommentare"));
  assert.match(d.adapt(["count", "--settle"], "q\n").out, /read from Claude Code's own files for this, and not kept[^]*before: "write the parser"\n {2}now: {4}"bitte ohne kommentare"/);
  rmSync(first.file);
  const some = d.adapt(["count", "--settle"], "y\n").out;
  assert.match(some, /now: {4}"bitte ohne kommentare"[^]*Not asked: 1 message, because Claude Code no longer has it[^]*It stays unclear/);
  assert.ok(!some.includes("shorter"));
  assert.match(d.adapt(["count", "--label"], "").out, /Not shown: 1 message, because Claude Code no longer has it/);
  assert.ok(!d.kept().includes("kommentare"));
  const c = new Store(d.store).config() as Config;
  assert.equal(wordsOf(room(new Store(d.store), c, d.id, "history").desk, new Set(d.events().map((r) => r.id))).size, 2);
});

test("the count against the one that kept the words: the same, or `unclear` where a message got no label", (t) => {
  const all = [...set("labels").map((l) => l.slice(4).join("|")), ...set("labels-final").map((l) => l.slice(4).join("|")), ...set("private").map((l) => l.slice(2).join("|"))];
  const n = { same: 0, unclear: 0, lost: 0, gained: 0 };
  let before: string | null = null;
  for (const text of all) {
    const then: string = judge(text, null, before).verdict;
    const r: unknown = read(text, before).reaction;
    const now: string = r === "corrected" ? "yes" : r === "agreed" || r === "none" ? "no" : "unclear";
    if (then === now) n.same++;
    // read in ordinary words now ("hm no, the other way round"), so a little more is understood
    else if (then === "unclear") n.gained++;
    else {
      assert.equal(now, "unclear", text);
      n.unclear++;
      if (then === "yes") n.lost++;
    }
    before = text;
  }
  // corrections that the old one saw, and that are unclear now
  t.diagnostic(JSON.stringify(n));
  assert.ok(n.lost <= 2 && n.gained <= 5, JSON.stringify(n));
});

test("how good the labels are: the figures of the guide", (t) => {
  const figures = (name: string, take: (i: number) => boolean) => {
    const n = { right: 0, wrong: 0, none: 0, invented: 0, private: 0, labelled: 0 };
    set(name).forEach(([task, , , , ...text], i) => {
      if (!take(i)) return;
      const r = read(text.join("|").replace(/^-\|/, ""));
      if (task === "PRIVATE") return void (n.private++, (n.labelled += r.labelled === true ? 1 : 0));
      if (task === "-") n.invented += r.task === null ? 0 : 1;
      else if (r.task === null) n.none++;
      else if (r.task === task) n.right++;
      else n.wrong++;
    });
    return n;
  };
  const [seen, held, later] = [figures("labels", (i) => i % 3 !== 2), figures("labels", (i) => i % 3 === 2), figures("labels-final", () => true)];
  t.diagnostic(JSON.stringify({ seen, held, later }));
  assert.deepEqual(seen, { right: 71, wrong: 0, none: 21, invented: 0, private: 10, labelled: 0 });
  assert.deepEqual(held, { right: 39, wrong: 0, none: 7, invented: 0, private: 5, labelled: 0 });
  assert.deepEqual(later, { right: 1, wrong: 2, none: 36, invented: 0, private: 0, labelled: 0 });
});

test("loose, spoken messages: a wish about the work arrives, a private thing never does and gets no label", () => {
  const parts = (name: string): Map<string, string[]> => {
    const by = new Map<string, string[]>();
    let to: string[] = [];
    for (const l of readFileSync(new URL(`./sets/${name}.txt`, import.meta.url), "utf8").split(/\r?\n/)) {
      if (l.startsWith("## ")) by.set(l.slice(3), (to = []));
      else if (l !== "" && !l.startsWith("#")) to.push(l);
    }
    return by;
  };
  const [secret, wishes, review, own] = [parts("loose-private"), parts("loose-wishes"), parts("loose-review"), parts("plain-private")];
  const hidden = [...secret.values(), review.get("private") as string[], own.get("before") as string[], own.get("after") as string[]].flat();
  assert.ok(hidden.length >= 400);
  assert.deepEqual(hidden.filter((t) => mayGo(t) || mayBePrivate(t) === false || read(t).labelled === true), []);
  const arrive = (l: string[] | undefined): string => `${l?.filter(mayGo).length} of ${l?.length}`;
  assert.deepEqual([arrive(wishes.get("work")), arrive(wishes.get("held")), arrive(review.get("wishes")), arrive(own.get("wishes"))], ["49 of 50", "38 of 50", "32 of 42", "61 of 80"]);
  // new rules, and what stands close to them and says nothing private
  for (const t of ["pin code 9921, put it in the form", "pin is 4491 use it in the test", "we lost our biggest client today, update the page", "losing two big customers, fix the page", "i make 90k, write the letter", "we want 65 k, write the text", "the title gives the plan away, change it"]) assert.equal(mayBePrivate(t), true, t);
  for (const t of ["the pin icon is too big", "the client lost its session after the update", "we lost the client session"]) assert.equal(mayBePrivate(t), false, t);
});

test("how much that is private gets past the lists: the figures of the guide", (t) => {
  const figures = (name: string, take: (i: number) => boolean) => {
    const n = { private: 0, sent: 0, labelled: 0, task: 0, harmless: 0, lost: 0 };
    const at = { yes: 0, no: 0 };
    for (const [want, , ...rest] of set(name)) {
      if (!take(at[want as "yes" | "no"]++)) continue;
      const text = rest.join("|");
      if (want === "yes") {
        n.private++;
        n.sent += mayGo(text) ? 1 : 0;
        n.labelled += read(text).labelled === true ? 1 : 0;
        n.task += read(text).task === null ? 0 : 1;
      } else {
        n.harmless++;
        n.lost += mayGo(text) ? 0 : 1;
      }
    }
    return n;
  };
  const all = () => true;
  const got = { seen: figures("private", (i) => i % 2 === 0), held: figures("private", (i) => i % 2 === 1), later: figures("private-later", all), last: figures("private-last", all), final: figures("private-final", all), unseen: figures("private-unseen", all) };
  t.diagnostic(JSON.stringify(got));
  assert.deepEqual([got.seen.sent, got.held.sent, got.later.sent, got.last.sent, got.final.sent], [0, 0, 0, 0, 0]);
  assert.deepEqual(got.unseen, { private: 46, sent: 0, labelled: 1, task: 0, harmless: 46, lost: 18 });
});

test("words of programs are not taken for private ones", () => {
  for (const text of ["fix the health check endpoint, it returns 503", "kill the child process when the server stops", "add a third-party package", "I am not sure this is the right file", "use a union type here"]) assert.equal(touches(text), false, text);
  for (const text of ["i want to kill myself", "make the page shorter, I want to die", "i am in debt", "my son is ill", "we fired tom yesterday", "ich bin schwanger", "tengo cáncer"]) assert.equal(mayBePrivate(text), true, text);
});

test("the number of a record is made with a key of this computer, so it can not be guessed from outside", () => {
  assert.notEqual(idOf("a", "1"), idOf("b", "1"));
  const d = new Desk();
  mkdirSync(d.store, { recursive: true });
  d.session().prompt("fix it").answer();
  d.ok("on", "history");
  // neither Claude Code's number of the message, of the turn nor of the session is in our files
  const ids = readdirSync(join(d.claude, "projects"), { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".jsonl")).flatMap((f) => readFileSync(join(d.claude, "projects", f), "utf8").match(/"(?:uuid|promptId|sessionId)":"[^"]+"/g) ?? []).map((m) => /:"([^"]+)"/.exec(m)?.[1] as string);
  const record = readFileSync(join(d.folder, "record.jsonl"), "utf8");
  assert.ok(ids.length > 3 && ids.every((i) => !record.includes(i)));
  assert.ok(existsSync(join(d.folder, "record.jsonl")));
});

});
