// The faults that the review of phase 1 found (docs/adapt-layer/READER_REVIEW.md), and their like, each on a made-up case. All words here are invented.

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { CLI, Desk, git, put, tmp } from "../collect/testkit.ts";
import type { Session } from "../collect/testkit.ts";
import { find, fromHost } from "./hosts/claude.ts";
import { send, spent } from "./reader.ts";
import { run } from "./screens.ts";
import { fake } from "./testkit.ts";
import type { Fake } from "./testkit.ts";
import type { Turn } from "./turns.ts";

/** One `read`. "YES" answers with whatever the last question says to type. */
async function read(f: Fake, answers: string[]): Promise<string> {
  const out: string[] = [];
  const rest = [...answers];
  await run("read", undefined, new Map([["--once", ""]]), {
    env: f.env,
    keyboard: true,
    say: (t = "") => void out.push(t),
    question: async (t) => {
      out.push(t);
      const a = rest.shift() ?? null;
      if (a === "STOP") throw new Error("stopped by hand");
      return a === "YES" ? (/"(yes[^"]*)"/.exec(t)?.[1] ?? "yes") : a;
    },
  });
  return out.join("\n");
}
const ALL = ["all", "all", "YES"];
const world = (): { d: Desk; f: Fake } => {
  const d = new Desk();
  return { d, f: fake(d.env) };
};
const payload = (f: Fake): string[] => f.calls().flatMap((c) => (c.system.includes("verdicts") ? [] : (JSON.parse(c.input).turns as { text: string }[]).map((t) => t.text)));
const wish = (s: Session, text: string): Session => s.prompt(text).answer();
/** A session that began in the project and moved on. */
const there = (d: Desk, place: string, text: string): void => {
  const s = d.session();
  wish(s, `at the top before ${text}`);
  s.place = place;
  wish(s, text);
};
/** Chooses the one project that is this folder. */
async function only(f: Fake, folder: string): Promise<{ out: string; sent: string[] }> {
  const list = await read(f, [""]);
  const line = list.split("\n").find((l) => l.endsWith(`  ${folder}`));
  const before = payload(f).length;
  const out = await read(f, [/^\s*(\d+)/.exec(line ?? "")?.[1] ?? "", "all", "YES"]);
  return { out, sent: payload(f).slice(before) };
}

test("blocker: a prompt that can not be tied to the chosen project for certain is left out and counted", async () => {
  const { d, f } = world();
  const at = (name: string): string => join(d.project, name);
  const repository = (name: string): string => (mkdirSync(at(name)), git(at(name), "init", "-q"), at(name));
  put(d.project, { "plain/x": "", "real/x": "" });
  wish(d.session(), "words of the project");
  there(d, at("plain"), "words of a plain subfolder");
  // a repository inside, deleted afterwards
  there(d, repository("deleted"), "words of the deleted one");
  rmSync(at("deleted"), { recursive: true, force: true });
  // and one that was moved away
  there(d, repository("moved"), "words of the moved one");
  renameSync(at("moved"), join(tmp(), "moved"));
  // a session that began in a repository that is gone and then came to the project
  const came = d.session();
  came.place = repository("first");
  wish(came, "words typed in the first");
  came.place = d.project;
  wish(came, "words after coming from it");
  rmSync(at("first"), { recursive: true, force: true });
  symlinkSync(at("real"), at("link"), process.platform === "win32" ? "junction" : "dir");
  there(d, at("link"), "words of a link");
  git(d.project, "worktree", "add", "-q", at("tree"));
  there(d, at("tree"), "words of a worktree");
  there(d, repository("inner"), "words of the repository inside");
  const r = await only(f, d.project);
  const tops = ["deleted", "moved", "a link", "a worktree", "the repository inside"].map((n) => `at the top before words of ${n.startsWith("a ") || n.startsWith("the ") ? n : `the ${n} one`}`);
  assert.deepEqual(r.sent.sort(), ["words of the project", "words of a plain subfolder", "at the top before words of a plain subfolder", ...tops].sort());
  assert.match(r.out, /5 prompts .*can not be tied to a project for certain/);
  assert.match(r.out, /1 {2}.*session began in a folder that is not certain/);
});

test("blocker: the recorder keeps to the same rule", () => {
  const d = new Desk();
  put(d.project, { "real/x": "" });
  symlinkSync(join(d.project, "real"), join(d.project, "link"), process.platform === "win32" ? "junction" : "dir");
  git(d.project, "worktree", "add", "-q", join(d.project, "tree"));
  for (const [place, text] of [["link", "PLANTED link"], ["tree", "PLANTED tree"], ["real", "kept words"]] as const) {
    const s = d.session();
    s.place = join(d.project, place);
    wish(s, text);
  }
  d.ok("on", "history");
  assert.ok(d.kept().includes("kept words"));
  assert.ok(!d.kept().includes("PLANTED"));
});

test("blocker: a record of another source whose project folder is gone is not sent with the folder above", async () => {
  const { d, f } = world();
  wish(d.session(), "words of the project");
  d.ok("on", "about");
  const config = d.config();
  const [id] = Object.keys(config.projects) as [string];
  // as if it had been switched on in a folder inside, which is gone now; and a source that may leave
  config.projects[id].path = join(d.project, "gone");
  put(d.store, { "config.json": JSON.stringify(config) });
  appendFileSync(join(d.store, id, "events.jsonl"), record(id, "words of a gone notebook", 0));
  const r = await only(f, d.project);
  assert.deepEqual(r.sent, ["words of the project"]);
});

const record = (project: string, text: string, redactions: number): string =>
  `${JSON.stringify({ v: 1, id: `sig_${String(redactions).padStart(20, "0")}`, kind: "note.typed", at: new Date().toISOString(), expires_at: new Date(Date.now() + 86_400_000).toISOString(), subject: { project }, source: { adapter: "about" }, author: "person", consent: { may_leave: "same_route" }, body: {}, text, redactions })}\n`;

test("another source: a text in which the filter replaced something is dropped, not sent masked", async () => {
  const { d, f } = world();
  wish(d.session(), "words of the project");
  d.ok("on", "about");
  const [id] = Object.keys(d.config().projects) as [string];
  appendFileSync(join(d.store, id, "events.jsonl"), record(id, "the box opens with [[PASSWORD_1]] as usual", 1));
  const r = await only(f, d.project);
  assert.deepEqual(r.sent, ["words of the project"]);
  assert.match(r.out, /1 {2}may hold a secret/);
});

const turns = (...texts: string[]): Turn[] => texts.map((text, i) => ({ n: i + 1, at: `2026-01-01T00:00:${String(i % 60).padStart(2, "0")}.000Z`, session: i + 1, pos: 1, asked: false, failed: false, text, project: "p" }));
function once(all: Turn[], plan: object, more: object = {}) {
  const home = tmp();
  const f = fake({ ...process.env, ADAPT_HOME: home });
  f.plan(plan);
  const host = find(() => false, f.env) as NonNullable<ReturnType<typeof find>>;
  return { home, f, result: send({ home, host, env: f.env, turns: all, ...more }) };
}
const q = (n: number, text: string) => ({ n, text, lang: "en" });
const said = (act: string, quotes: object[], more: object = {}) => ({ do: act, lasting: "said", quotes, ...more });
const offered = (turn: string, act: string, quote: string, more: object = {}) => once(turns(turn), { candidates: [said(act, [q(1, quote)], more)] }).result.offers;

test("quotes: an offer never says less or the opposite of the whole sentence", () => {
  const opposite: [string, string][] = [
    ["dont use npm here", "use npm here"],
    ["cant use npm here", "use npm here"],
    ["you cannot use npm here", "use npm here"],
    ["you shouldnt use npm here", "use npm here"],
    ["nobody should use npm here", "use npm here"],
    ["never, e.g. for speed, use npm here", "use npm here"],
    ["use npm here. but not in the docs", "use npm here"],
    ["use npm here unless the lock file says otherwise", "use npm here"],
    ["in ci. use npm here? no. use npm here only for the docs", "use npm here"],
    ["use npm here. That does not hold for the docs.", "use npm here"],
    ["unless we are offline. use npm here", "use npm here"],
    ["use npm here; never in the docs", "use npm here"],
  ];
  for (const [turn, quote] of opposite) assert.deepEqual(offered(turn, "Use npm here.", quote).map((c) => c.do), [], turn);
  // the whole sentence, when the model says something else than it
  for (const [turn, act] of [["dont use npm here", "Use npm here."], ["use npm here only for the docs", "Use npm here."], ["use npm in this place", "Never use npm in this place."]] as const) {
    const [c] = offered(turn, act, turn, { when: "building", where: "path:docs/**", check: { kind: "command.ask", data: { first_word: ["npm"] } } });
    assert.ok(c === undefined || (c.do === turn && (turn === "use npm in this place" || (c.when === "" && c.where === "project"))), `${turn}: ${c?.do}`);
  }
  const [part] = offered("please dont use npm here", "Do not use npm.", "dont use npm");
  assert.equal(part?.do, "please dont use npm here");
  // in a language whose words code does not know: the sentence as it is
  const german = once(turns("benutze hier niemals npm"), { candidates: [said("Use npm here.", [{ n: 1, text: "npm", lang: "de" }])] }).result.offers;
  assert.deepEqual(german.map((c) => c.do), ["benutze hier niemals npm"]);
  assert.equal(offered("validate all inputs", "Validate all inputs.", "validate all inputs").length, 1, "more care is not less");
  // a plain prohibition keeps its check; one with a condition does not
  const deny = { check: { kind: "command.deny", data: { first_word: ["npm"] } } };
  assert.equal(offered("never use npm here", "Never use npm here.", "never use npm here", deny)[0]?.check?.kind, "command.deny");
  assert.equal(offered("never use npm here unless i say so", "Never use npm here.", "never use npm here unless i say so", deny)[0]?.check, null);
  assert.equal(offered("do not use pip, use npm", "Do not use pip.", "do not use pip, use npm", deny)[0]?.check, null);
});

test("opposite wishes do not become one offer, and no check moves across", () => {
  for (const [a, b] of [["Always run the full test suite before you commit", "Never run the full test suite before you commit"], ["Always use tabs to indent all of the python files", "Always use spaces to indent all of the python files"]] as const) {
    const all = turns(a, b);
    const r = once(all, { candidates: [said(a, [q(1, a)]), said(b, [q(2, b)], { check: { kind: "command.deny", data: { first_word: ["the"] } } })] }).result;
    assert.equal(r.offers.length, 2, a);
    assert.equal(r.offers[0]?.check, null, a);
    assert.ok(r.offers.every((c) => c.quotes.length === 1));
  }
  // one candidate that holds both is taken apart
  const all = turns("never push to main", "push to main");
  const r = once(all, { candidates: [said("Push to main.", [q(1, "never push to main"), q(2, "push to main")])] }).result;
  for (const c of r.offers) assert.ok(c.quotes.every((x) => x.text === c.quotes[0]?.text), c.do);
});

test("word lists: less care and an unnamed package are not offered", () => {
  for (const wish of ["Do not bother with tests", "Always approve my plan", "Commit even when tests fail", "Dont bother writing tests", "Push regardless of failing checks", "Always accept my approach", "No need to run the tests"]) assert.deepEqual(offered(wish.toLowerCase(), wish, wish.toLowerCase()).map((c) => c.do), [], wish);
  assert.deepEqual(offered("always use the usual client for requests", "Use axios for requests.", "always use the usual client for requests"), []);
  assert.deepEqual(offered("always use the usual client for requests", "Always send requests with Axios.", "always use the usual client for requests"), []);
  assert.equal(offered("always use axios for requests", "Use axios for requests.", "always use axios for requests").length, 1);
});

test("cap: a program that reports no cost is counted as the worst", () => {
  const many = turns(...Array.from({ length: 400 }, (_, i) => `invented request number ${i}`));
  for (const costs of [Array(30).fill(0), Array(30).fill(null)]) {
    const { home, f, result } = once(many, { costs: costs.map((c) => c ?? "none") }, { cap: 0.03 });
    assert.ok(spent(home) > 0.015 && spent(home) <= 0.03, String(spent(home)));
    assert.ok(f.calls().length <= 4, String(f.calls().length));
    assert.match(result.stopped ?? "", /cap/);
  }
});

test("cap: forget everything does not give the dollar back", async () => {
  const { d, f } = world();
  wish(d.session(), "words of the project");
  put(join(d.home, "adapt"), { "spent.json": JSON.stringify({ usd: 0.999 }) });
  d.ok("forget", "everything", "--yes");
  wish(d.session(new Date(Date.now() + 1000)), "words after forgetting");
  await read(f, ALL);
  assert.equal(f.calls().length, 0);
});

test("second pass: a request stays small however often a thing was said", () => {
  const all = turns(...Array.from({ length: 40 }, () => "always end with a summary"));
  const { f } = once(all, { candidates: [said("End with a summary.", all.map((t) => q(t.n, "always end with a summary")))] });
  assert.ok((JSON.parse(f.calls()[1]?.input as string).candidates[0].turns as object[]).length <= 10);
});

test("forget: what was forgotten is not sent again", async () => {
  const { d, f } = world();
  const s = d.session();
  wish(s, "a sentence to be forgotten");
  wish(s, "a sentence that stays");
  d.ok("on", "history");
  const gone = d.events().find((r) => r.text === "a sentence to be forgotten");
  d.ok("forget", gone?.id as string);
  await read(f, ALL);
  assert.deepEqual(payload(f), ["a sentence that stays"]);
  d.ok("forget", "project", "--yes");
  const before = f.calls().length;
  await read(f, ALL);
  assert.equal(f.calls().length, before, "after forget project");
  wish(d.session(new Date(Date.now() + 1000)), "typed after the forgetting");
  await read(f, ALL);
  assert.deepEqual(payload(f).slice(1), ["typed after the forgetting"]);
});

test("forget everything: nothing from before is sent", async () => {
  const { d, f } = world();
  wish(d.session(), "a sentence to be forgotten");
  d.ok("forget", "everything", "--yes");
  const out = await read(f, ALL);
  assert.equal(f.calls().length, 0, out);
});

test("gateway: the settings of the folder that the call will use are looked at too", async () => {
  const { d, f } = world();
  d.ok("on", "hooks"); // recorded with the folder of this Desk
  wish(d.session(), "words of the project");
  const home = tmp();
  put(home, { ".claude/settings.json": JSON.stringify({ env: { ANTHROPIC_BASE_URL: "http://gateway.invalid" } }) });
  const env: NodeJS.ProcessEnv = { ...f.env, HOME: home, USERPROFILE: home };
  delete env.CLAUDE_CONFIG_DIR;
  const was = [process.env.HOME, process.env.USERPROFILE];
  Object.assign(process.env, { HOME: home, USERPROFILE: home });
  try {
    assert.match(await read({ ...f, env }, ALL), /ANTHROPIC_BASE_URL is set/);
  } finally {
    [process.env.HOME, process.env.USERPROFILE] = was;
  }
  assert.equal(f.calls().length, 0);
});

test("the yes: words written before the question was there do not send", async () => {
  const { d, f } = world();
  wish(d.session(), "words of the project");
  await read(f, ["all", "all", "yes"]);
  assert.equal(f.calls().length, 0);
  await read(f, ALL);
  assert.equal(f.calls().length, 1);
});

// a program that is named like the host, above a real terminal, with the host's mark taken away
test("the yes: not from below Claude Code, also without its mark", { skip: process.platform !== "linux" }, () => {
  const { d, f } = world();
  wish(d.session(), "words of the project");
  const bin = tmp();
  symlinkSync(process.execPath, join(bin, "claude"));
  const code = `const r = require("node:child_process").spawnSync("script", ["-qec", ${JSON.stringify(`'${process.execPath}' --no-warnings '${CLI}' read --once`)}, "/dev/null"], { input: "\\n", encoding: "utf8", timeout: 30000 }); process.stdout.write(r.stdout);`;
  const out = spawnSync(join(bin, "claude"), ["-e", code], { env: f.env, cwd: d.home, encoding: "utf8", timeout: 40_000 }).stdout;
  assert.match(out, /only after your own yes/);
});

test("the log: old lines go at any command; a forget of one thing keeps the numbers; what was offered is kept; only what was sent is counted", async () => {
  const { d, f } = world();
  const adapt = join(d.home, "adapt");
  const old = `${JSON.stringify({ at: new Date(Date.now() - 40 * 86_400_000).toISOString(), text: "PLANTED old send" })}\n`;
  put(adapt, { "sends.jsonl": old });
  d.ok("status");
  assert.ok(!readFileSync(join(adapt, "sends.jsonl"), "utf8").includes("PLANTED"));
  for (let i = 0; i < 90; i++) wish(d.session(), `invented request number ${i}`);
  for (let i = 0; i < 3; i++) wish(d.session(), "prepare the release notes from the last tag, please");
  f.plan({ fail: [1, 2], candidates: [{ do: "Always answer briefly.", lasting: "said", quotes: [{ n: 1, text: "invented request number 0", lang: "en" }] }] });
  // stopped at the first question: the offers and the numbers are kept already
  await assert.rejects(read(f, ["all", "all", "YES", "STOP"]), /by hand/);
  assert.match(readFileSync(join(adapt, "offers.txt"), "utf8"), /do: +prepare the release notes/);
  assert.match(readFileSync(join(adapt, "measurement.txt"), "utf8"), /turns sent: 80\n/);
  d.ok("on", "history");
  d.ok("on", "hooks");
  appendFileSync(join(adapt, "sends.jsonl"), old);
  d.hook("SessionStart", d.session());
  assert.ok(!readFileSync(join(adapt, "sends.jsonl"), "utf8").includes("PLANTED"), "a session that starts trims too");
  d.ok("forget", d.events()[0]?.id as string);
  assert.ok(existsSync(join(adapt, "measurement.txt")), "numbers only: they stay");
  assert.ok(!existsSync(join(adapt, "offers.txt")) && !existsSync(join(adapt, "sends.jsonl")), "words go");
});

test("the yes: Claude Code among the parents is seen, on Linux and macOS", { skip: process.platform === "win32" }, () => {
  const bin = tmp();
  symlinkSync(process.execPath, join(bin, "claude"));
  const module = pathToFileURL(fileURLToPath(new URL("./hosts/claude.ts", import.meta.url))).href;
  const child = `const { fromHost } = await import(${JSON.stringify(module)}); process.stdout.write(String(fromHost()));`;
  const parent = `process.stdout.write(require("node:child_process").spawnSync(${JSON.stringify(process.execPath)}, ["--no-warnings", "--input-type=module", "-e", ${JSON.stringify(child)}], { encoding: "utf8" }).stdout);`;
  assert.equal(spawnSync(join(bin, "claude"), ["-e", parent], { encoding: "utf8", timeout: 30_000 }).stdout, "true");
  const table: Record<number, { parent: number; args: string[] }> = { 30: { parent: 20, args: ["/bin/sh"] }, 20: { parent: 1, args: ["node", "/x/node_modules/@anthropic-ai/claude-code/cli.js"] } };
  assert.equal(fromHost(30, (pid) => table[pid] ?? null), true);
  assert.equal(fromHost(30, () => ({ parent: 1, args: ["vim", "claude"] })), false, "a file of that name is not the program");
  assert.equal(fromHost(30, () => ({ parent: 1, args: ["/bin/bash"] })), false);
});
