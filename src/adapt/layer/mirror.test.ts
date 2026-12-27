// Phase 0, "Mirror": R1 (foreign settings are safe), R2 (undo restores) and R3 (savings are not claimed twice). Every text, name and session here is made up; the session files
// have the shape that Claude Code 2.1.356 gives them. No program of an AI is started.
import { AGENTS } from "../../agent.ts";
import { fromHost } from "./hosts/claude.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, utimesSync } from "node:fs";
import { join } from "node:path";
import { git, put, tmp } from "../collect/testkit.ts";
import { BUILT_IN, CLI, Home, SETTINGS, SKILLS } from "./testkit.ts";
import { entries } from "./hosts/claude-start.ts";
import { adaptHome, apply, ledger, plan, undo } from "./ledger.ts";
import { deadLines, freed, look, overlap } from "./mirror.ts";
import { chosen } from "./mirror-cli.ts";

const saved = (names: string[]) => names.map((name) => ({ name, tokens: 1, why: "made up" }));

test("the start is the first request without the typed words, the middle of the last ten sessions of this project", () => {
  const h = new Home();
  assert.equal(look(h.places).start, null);
  for (let i = 0; i < 12; i++) h.session({ usage: 3000 + i, age: i < 10 ? 1 : 3 });
  h.session({ usage: 90_000, entrypoint: "sdk-cli", age: 0 });
  h.session({ usage: 90_000, cwd: `${h.project}-other`, age: 0 });
  h.session({ usage: 3000, age: 0, id: "msg_1" }); // a copy of the first one
  const m = look(h.places);
  assert.equal(m.measured, 10);
  assert.ok(m.perToken >= 2 && m.perToken <= 6);
  const typed = Math.round("please look at the invented ferns".length / m.perToken);
  assert.ok(Math.abs((m.start as number) - (3004.5 - typed)) <= 2, `${m.start}`);
  assert.equal(m.parts.rules, Math.round(700 / m.perToken));
  assert.equal(m.recent, 12);
  // a long prompt does not make the start larger
  const long = new Home();
  long.session({ usage: 3000 });
  long.session({ usage: 4000, prompt: "p".repeat(3000) });
  const two = look(long.places);
  assert.ok((two.start as number) < 3100, `${two.start}`);
});

test("what can go: unused after twenty sessions, or the less used of two that say the same; calls by the person count too", () => {
  const few = new Home();
  few.session({ calls: ["count-a"] });
  const early = look(few.places);
  assert.deepEqual(early.offers.map((i) => i.name), ["count-b"]);
  assert.deepEqual(early.early.map((i) => i.name).sort(), ["builtin", "prunes", "waters"]);

  const h = new Home().used(["prunes"]);
  h.session({ command: "waters" });
  const m = look(h.places);
  assert.deepEqual(m.offers.map((i) => [i.name, i.builtIn]).sort(), [["builtin", true], ["count-a", false], ["count-b", false]]);
  assert.equal(m.used, 2);
  assert.equal(m.offers.find((i) => i.name === "builtin")?.tokens, Math.round((`- builtin: ${BUILT_IN.builtin}`.length - "- builtin".length) / m.perToken));
  assert.ok(overlap(SKILLS["count-a"] as string, SKILLS["count-b"] as string) >= 0.6);
  assert.ok(overlap(SKILLS.waters as string, SKILLS.prunes as string) < 0.6);
  assert.deepEqual(entries("- a: one\nmore of one\n- a-b\n- c (other): two\n", ["a", "a-b", "c"]).map((s) => [s.name, s.other, s.about]), [["a", null, "one\nmore of one"], ["a-b", null, ""], ["c", "other", "two"]]);
});

test("a call counts for thirty days from when the session was last written, also in a copy of a session and under the other name", () => {
  const h = new Home().used([]);
  const unused = (): string[] => look(h.places).offers.map((i) => i.name);
  h.session({ calls: ["waters"], age: 40 });
  assert.ok(unused().includes("waters"));
  // begun long ago, written yesterday
  const long = h.session({ calls: ["waters"], age: 40 });
  utimesSync(long, new Date(), new Date());
  assert.ok(!unused().includes("waters"));
  const before = look(h.places).recent;
  h.session({ calls: ["prunes"], id: "msg_1" });
  assert.ok(!unused().includes("prunes"));
  assert.equal(look(h.places).recent, before);
  // listed as "folder (name in the header)"
  const two = new Home().used([]);
  for (let i = 0; i < 2; i++) two.session({ age: 0, listing: { "waters (ferns)": SKILLS.waters as string }, calls: ["ferns"] });
  assert.equal(look(two.places).used, 1);
});

test("R3: a skill that is listed by name already, by the person or by the limit of the list, adds nothing", () => {
  const h = new Home().used();
  const all = look(h.places);
  assert.ok(freed(all, all.offers) > 0);
  put(h.claude, { "settings.json": JSON.stringify({ skillOverrides: { builtin: "name-only" } }) });
  h.write(JSON.stringify({ skillOverrides: { waters: "off", "count-a": "user-invocable-only" } }));
  assert.deepEqual(look(h.places).offers.map((i) => i.name), ["count-b"]);
  // cut off by Claude Code: only the name is in the list, though the file has a description
  const cut = new Home();
  cut.used();
  for (let i = 0; i < 20; i++) cut.session({ age: 0, listing: { waters: "", "count-a": SKILLS["count-a"] as string, "account:thing": "x".repeat(300), ...BUILT_IN } });
  const m = look(cut.places);
  assert.ok(!m.offers.some((i) => i.name === "waters"));
  assert.equal(m.elsewhere, 1);
  assert.equal(m.cut, (SKILLS.waters as string).length + 2); // with the colon and space before it
  // the room that is freed would be taken by the cut-off description first: that much is not claimed
  assert.equal(freed(m, m.offers), Math.max(0, Math.round((m.offers.reduce((n, i) => n + i.chars, 0) - m.cut) / m.perToken)));
  assert.equal(freed({ cut: 10_000, perToken: 3 }, m.offers), 0);
});

test("R1: every other key is kept in its place, with the line ends of the file, and git shows nothing new", () => {
  for (const before of [null, '{\r\n\t"zeta": {"b": 1, "a": [2]},\r\n\t"skillOverrides": {"old": "off"},\r\n\t"alpha": "x"\r\n}\r\n', '\uFEFF{\n  "permissions": {}\n}', "{}"]) {
    const h = new Home();
    if (before !== null) h.write(before);
    const status = git(h.project, "status", "--porcelain", "--untracked-files=all");
    apply(adaptHome(h.env), plan(h.project, ["waters", "prunes"]), saved(["waters", "prunes"]), 2);
    const after = h.read() as string;
    const was = JSON.parse((before ?? "{}").replace("\uFEFF", ""));
    const is = JSON.parse(after.replace("\uFEFF", ""));
    assert.deepEqual(Object.keys(is).filter((k) => k !== "skillOverrides"), Object.keys(was).filter((k) => k !== "skillOverrides"));
    assert.deepEqual(is, { ...was, skillOverrides: { ...was.skillOverrides, waters: "name-only", prunes: "name-only" } });
    if (before?.includes("\r\n")) assert.ok(!/[^\r]\n/.test(after) && after.includes("\r\n\t\"zeta\""));
    assert.equal(after.startsWith("\uFEFF"), before?.startsWith("\uFEFF") === true);
    assert.equal(git(h.project, "status", "--porcelain", "--untracked-files=all"), status);
    assert.deepEqual(readdirSync(join(h.project, ".claude")), ["settings.local.json"]);
  }
});

test("R1: not JSON, changed since read, a link, tracked, or not ignored by git: nothing is written and the reason is said", async () => {
  const refused = (h: Home, reason: RegExp, work = () => apply(adaptHome(h.env), plan(h.project, ["waters"]), saved(["waters"]), 1)): void => {
    const before = h.all();
    assert.throws(work, (e: Error) => reason.test(e.message) && !e.message.includes(h.root));
    assert.deepEqual(h.all(), before);
    assert.deepEqual(ledger(adaptHome(h.env)).changes, []);
  };
  for (const [text, reason] of [["{ // mine\n}", /not valid JSON/], ["[1]", /shape/], ['{"skillOverrides": []}', /shape/], ['{"a": 1, "a": 2}', /written anew/], ['{"n": 1.0}', /written anew/]] as const) {
    const h = new Home();
    h.write(text);
    refused(h, reason);
  }
  const changed = new Home();
  changed.write('{"a": 1}\n');
  const planned = plan(changed.project, ["waters"]);
  changed.write('{"a": 2}\n');
  refused(changed, /changed since/, () => apply(adaptHome(changed.env), planned, saved(["waters"]), 1));

  const tracked = new Home();
  tracked.write("{}\n");
  git(tracked.project, "add", "-f", SETTINGS);
  refused(tracked, /tracked/);
  const seen = new Home();
  put(seen.project, { ".git/info/exclude": "" });
  // whatever this computer ignores everywhere must not decide the test
  git(seen.project, "config", "core.excludesFile", join(seen.root, "none"));
  refused(seen, /\*\*\/\.claude\/settings\.local\.json/);

  // Windows lets everybody make a junction, a link to a folder; links to files need a right
  const linked = new Home();
  const elsewhere = tmp();
  symlinkSync(elsewhere, join(linked.project, ".claude"), "junction");
  assert.throws(() => plan(linked.project, ["waters"]), /link/);
  assert.deepEqual(readdirSync(elsewhere), []);
  if (process.platform !== "win32") {
    const file = new Home();
    put(elsewhere, { "real.json": "{}\n" });
    mkdirSync(join(file.project, ".claude"));
    symlinkSync(join(elsewhere, "real.json"), join(file.project, SETTINGS));
    assert.throws(() => plan(file.project, ["waters"]), /link/);
    assert.equal(readFileSync(join(elsewhere, "real.json"), "utf8"), "{}\n");
  }
  // and through the command: the reason reaches the person
  const h = new Home().used();
  h.write("not json");
  const r = await h.adapt(["start"], ["yes", "all", "yes"]);
  assert.equal(r.code, 1);
  assert.match(r.out, /not valid JSON/);
  assert.equal(h.read(), "not json");
});

test("R2: place, undo, and every file and folder is as before, byte for byte", async () => {
  for (const before of [null, "folder", '{\r\n  "env": {"A": "b"}\r\n}', "{}\n\n"]) {
    const h = new Home().used();
    if (before === "folder") mkdirSync(join(h.project, ".claude"));
    else if (before !== null) h.write(before);
    const all = h.all();
    const done = await h.adapt(["start"], ["yes", "all", "yes"]);
    assert.match(done.out, /adapt undo chg_0001/);
    assert.deepEqual(JSON.parse(h.read() as string).skillOverrides, { builtin: "name-only", waters: "name-only", "count-a": "name-only", "count-b": "name-only" });
    const [c] = ledger(adaptHome(h.env)).changes;
    assert.ok(c !== undefined && c.saves > 0 && c.skills.every((s) => s.tokens > 0 && s.why !== ""));
    // what is taken away is not offered again
    assert.match((await h.adapt(["start"], ["yes"])).out, /nothing to take away/);
    assert.match((await h.adapt(["undo", "chg_0001"], ["yes"])).out, /Put back as it was/);
    assert.deepEqual(h.all(), all);
    assert.equal(ledger(adaptHome(h.env)).changes[0]?.ended, "undone");
    assert.match((await h.adapt(["undo", "chg_0001"], ["yes"])).out, /undone already/);
    assert.match((await h.adapt(["undo"])).out, /chg_0001 .*\(undone\)/);
  }
});

test("R2: changed by another hand: nothing is written, the difference is shown, other values are not", async () => {
  const h = new Home();
  h.write('{"env": {"A": "b"}}\n');
  apply(adaptHome(h.env), plan(h.project, ["waters", "prunes"]), saved(["waters", "prunes"]), 2);
  const theirs = JSON.parse(h.read() as string);
  h.write(JSON.stringify({ ...theirs, skillOverrides: { ...theirs.skillOverrides, prunes: "on" }, permissions: { allow: ["Bash(secret-word)"] } }));
  const now = h.read();
  const r = await h.adapt(["undo", "chg_0001"], ["yes"]);
  assert.match(r.out, /Nothing was written/);
  assert.match(r.out, /"waters": still name-only/);
  assert.match(r.out, /"prunes": no longer as Adapt wrote it/);
  assert.match(r.out, /the key "permissions"/);
  assert.doesNotMatch(r.out, /secret-word/);
  assert.equal(h.read(), now);
  assert.equal(ledger(adaptHome(h.env)).changes[0]?.ended, null);
  // gone altogether: it is not made anew
  rmSync(join(h.project, SETTINGS));
  assert.deepEqual(undo(adaptHome(h.env), "chg_0001").differs, ["the file is not there any more"]);
  assert.equal(h.read(), null);

  // of two changes the later one is undone first
  const two = new Home();
  apply(adaptHome(two.env), plan(two.project, ["waters"]), saved(["waters"]), 1);
  apply(adaptHome(two.env), plan(two.project, ["prunes"]), saved(["prunes"]), 1);
  assert.equal(undo(adaptHome(two.env), "chg_0001").done, false);
  assert.equal(undo(adaptHome(two.env), "chg_0002").done, true);
  assert.equal(undo(adaptHome(two.env), "chg_0001").done, true);
  assert.equal(two.read(), null);
});

test("nothing is read without the yes, nothing is written without the second one, and never without a keyboard", async () => {
  const h = new Home().used();
  const all = h.all();
  for (const [answers, keyboard] of [[["yes", "all", "yes"], false], [["no"], true], [[], true], [["yes", ""], true], [["yes", "99"], true], [["yes", "all", "no"], true], [["yes", "all"], true]] as const) {
    const r = await h.adapt(["start"], [...answers], keyboard);
    if (!keyboard) assert.equal(r.asked, 0);
    if (answers[0] === "no") assert.doesNotMatch(r.out, /tokens \(/);
    assert.deepEqual(h.all(), all, answers.join());
    assert.ok(!existsSync(join(h.root, ".adapt", "ledger.jsonl")));
  }
  apply(adaptHome(h.env), plan(h.project, ["waters"]), saved(["waters"]), 1);
  const placed = h.all();
  assert.match((await h.adapt(["undo", "chg_0001"], ["yes"], false)).out, /at the keyboard/);
  await h.adapt(["undo", "chg_0001"], ["no"]);
  assert.deepEqual(h.all(), placed);
  const items = look(h.places).offers;
  assert.deepEqual(chosen("2 1-2, 3", items), items.slice(0, 3));
  for (const bad of ["", "0", "1 x", `${items.length + 1}`, "2-1", "yes"]) assert.deepEqual(chosen(bad, items), [], bad);
});

test("a change that could not be written is marked, and the line with its price is there before the file is", { skip: process.platform === "win32" || process.getuid?.() === 0 ? "needs a folder that can not be written" : false }, () => {
  const h = new Home();
  h.write("{}\n");
  const planned = plan(h.project, ["waters"]);
  chmodSync(join(h.project, ".claude"), 0o500);
  try {
    assert.throws(() => apply(adaptHome(h.env), planned, saved(["waters"]), 7), { code: "EACCES" });
  } finally {
    chmodSync(join(h.project, ".claude"), 0o700);
  }
  const [c] = ledger(adaptHome(h.env)).changes;
  assert.deepEqual([c?.saves, c?.ended], [7, "not-written"]);
  assert.equal(h.read(), "{}\n");
  if (process.platform !== "win32") assert.equal(statSync(join(adaptHome(h.env), "ledger.jsonl")).mode & 0o077, 0);
});

test("the figures to share hold numbers and no name, and writing nothing", async () => {
  const h = new Home().used();
  put(h.project, { "CLAUDE.md": "See `notes/secret-plan.md`.\n" });
  const all = h.all();
  const r = await h.adapt(["start", "--numbers"], [], false);
  assert.equal(r.code, 0);
  for (const word of [...Object.keys(SKILLS), "builtin:", "ferns", "secret", "project", "tester", h.root]) assert.ok(!r.out.includes(word), word);
  assert.match(r.out, /begins with [\d,]+ tokens/);
  assert.match(r.out, /of these built-in: \d+ tokens \(1\); your own: \d+ tokens \(3\)/);
  assert.match(r.out, /at least this goes beyond .*\(1\)/);
  const given = await h.adapt(["start", "--offered", "count-a,/count-b,unknown"], [], false);
  assert.match(given.out, /beyond the 3 names you gave .*\(2\); 2 of the names are among ours/);
  assert.ok(!given.out.includes("count-a"));
  assert.deepEqual(h.all(), all);
  assert.ok(!existsSync(join(h.root, ".adapt")));
});

test("lines of rule files that name a file that is not there are shown, and the file is left alone", async () => {
  const h = new Home().used();
  put(h.project, { "CLAUDE.md": "Run `tools/there.sh` first.\r\nThe plan is in `docs/gone.md:12`.\r\nSee https://example.invalid/a/b.html and `<folder>/x.ts` and `*.ts`.\r\n", "tools/there.sh": "" });
  put(h.claude, { "rules/mine.md": "Read `old/away.py` \u001b[31mnow.\n" });
  assert.deepEqual(deadLines(h.places).map((d) => [d.line, d.names]), [[1, "old/away.py"], [2, "docs/gone.md"]]);
  const all = h.all();
  const r = await h.adapt(["start"], ["yes", ""]);
  assert.match(r.out, /2 lines of your rule files/);
  assert.ok(!r.out.includes("\u001b"));
  assert.deepEqual(h.all(), all);
});

test("a fault never shows a path or a piece of a file", async () => {
  const h = new Home().used();
  mkdirSync(join(h.root, ".adapt", "ledger.jsonl"), { recursive: true });
  const r = await h.adapt(["undo"]);
  assert.equal(r.code, 1);
  assert.match(r.out, /It did not work \(E[A-Z]+\)/);
  assert.ok(!r.out.includes("tester") && !r.out.includes("ledger"));
});

test("the command `adapt`: answers through a pipe change nothing, and the figures come out", () => {
  const h = new Home().used();
  const all = h.all();
  const adapt = (args: string[]) => spawnSync(process.execPath, ["--no-warnings", CLI, ...args, "--project", h.project], { encoding: "utf8", input: "yes\nall\nyes\n", env: { ...process.env, ...h.env } });
  const piped = adapt(["start"]);
  assert.equal(piped.status, 1);
  assert.match(piped.stdout, /at the keyboard/);
  assert.match(adapt(["start", "--numbers"]).stdout, /can go: \d+ tokens/);
  assert.match(adapt(["undo"]).stdout, /No change by `adapt start` is on record/);
  assert.deepEqual(h.all(), all);
});

// `script` of Linux gives the program a terminal; elsewhere the yes is tried with a made-up keyboard above
test("in a terminal, yes, all and yes change the file; inside Claude Code they do not", { skip: process.platform === "linux" ? false : "needs the program script of Linux" }, async () => {
  const { spawn } = await import("node:child_process");
  const h = new Home().used();
  const inTerminal = async (more: NodeJS.ProcessEnv): Promise<string> => {
    const env: NodeJS.ProcessEnv = { ...process.env, ...h.env, ...Object.fromEntries(AGENTS.map((n) => [n, undefined])), ...more };
    const p = spawn("script", ["-qfec", `'${process.execPath}' --no-warnings '${CLI}' start --project '${h.project}'`, "/dev/null"], { env, stdio: ["pipe", "pipe", "ignore"] });
    let out = "";
    const answers = [["Type yes: ", "yes"], ["for none: ", "all"], ["Type yes: ", "yes"]];
    let from = 0;
    p.stdout.on("data", (b: Buffer) => {
      out += b.toString();
      const next = answers[0];
      const at = next === undefined ? -1 : out.indexOf(next[0] as string, from);
      if (at >= 0) (from = out.length), answers.shift(), p.stdin.write(`${next?.[1]}\r`);
    });
    await new Promise((ok) => p.on("exit", ok));
    return out;
  };
  for (const by of ["CLAUDECODE", "GEMINI_CLI", "CODEX_CI"]) assert.match(await inTerminal({ [by]: "1" }), new RegExp(`not inside Claude Code\\.[^]*the variable ${by} is set[^]*open a new terminal window`));
  assert.equal(h.read(), null);
  // these tests can themselves run below Claude Code, and then it has to refuse
  if (fromHost(process.pid)) return void assert.match(await inTerminal({}), /not inside Claude Code/);
  assert.match(await inTerminal({}), /written down as chg_0001/);
  assert.match(h.read() as string, /"waters": "name-only"/);
});
