// The faults that the review of phase 0 found, and others of the same kind next to them. Every text, name and value here is made up.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { git, put, tmp } from "../collect/testkit.ts";
import { described, overrides, ruleFiles, sessions } from "./hosts/claude-start.ts";
import { adaptHome, apply, ledger, plan, undo } from "./ledger.ts";
import { deadLines, freed, look } from "./mirror.ts";
import { BUILT_IN, CLI, Home, hooked, SETTINGS, SKILLS, tool } from "./testkit.ts";
import type { Attached } from "./testkit.ts";

const saved = (names: string[]) => names.map((name) => ({ name, tokens: 1, why: "made up" }));
const near = (got: number | null | undefined, want: number, by = 0.01): void => assert.ok(typeof got === "number" && Math.abs(got - want) <= want * by, `${got} and ${want}`);
/** What the made model counted for the first request of the one session. */
const counted = (file: string): number => {
  const answer = readFileSync(file, "utf8").split("\n").filter((l) => l !== "").map((l) => JSON.parse(l)).find((e) => e.message?.usage !== undefined);
  return answer.message.usage.input_tokens + answer.message.usage.cache_creation_input_tokens;
};

test("characters a token are measured with the tools, which stand in a later snapshot, each once", () => {
  const h = new Home();
  h.session({ rules: 24_000, tools: [tool("Bash", 12_000)], prompt: "p".repeat(400) });
  const m = look(h.places);
  near(m.perToken, 4);
  near(m.parts.rules, 6000);
  near(freed(m, m.early), Math.round(m.early.reduce((n, i) => n + i.chars, 0) / 4));
  assert.equal(m.assumed, false);
  // without a snapshot that has tools, nothing is measured, and it is said
  const old = new Home();
  const file = old.session({ usage: 3000 });
  writeFileSync(file, readFileSync(file, "utf8").split("\n").filter((l) => !l.includes('"tools"')).join("\n"));
  assert.deepEqual([look(old.places).perToken, look(old.places).assumed], [4, true]);
});

test("what SessionStart hooks add is part of the start; what a hook adds to a prompt is not", async () => {
  const h = new Home();
  const file = h.session({ before: hooked("SessionStart", 8000, 2000), after: hooked("UserPromptSubmit", 600, 200) });
  const m = look(h.places);
  near(m.start, counted(file) - (800 + "please look at the invented ferns".length) / 4);
  near(m.parts.hooks, 2500);
  assert.equal(m.startHigh, m.start);
  assert.match((await h.adapt(["start", "--numbers"])).out, /about 2,500 {2}what your SessionStart hooks add/);
});

test("output style and plan mode are there before the first word; text of a kind not known gives a range", async () => {
  const before: Attached[] = [[{ type: "output_style_instructions" }, "o".repeat(1200)], [{ type: "plan_mode" }, "m".repeat(2000)], [{ type: "output_style" }, "o".repeat(120)], [{ type: "auto_mode" }, "a".repeat(600)]];
  const h = new Home();
  const file = h.session({ before, prompt: "go" });
  const m = look(h.places);
  near(m.start, counted(file));
  assert.equal(m.startHigh, m.start);
  const odd = new Home();
  const other = odd.session({ before: [[{ type: "invented_kind_of_tomorrow" }, "u".repeat(4000)]], prompt: "go" });
  const r = look(odd.places);
  near(r.start, counted(other) - 1000);
  near(r.startHigh, counted(other));
  assert.match((await odd.adapt(["start", "--numbers"])).out, /begins with [\d,]+ to [\d,]+ tokens[^]*kind that Adapt does not know/);
});

test("a first message with a picture or a document: that session does not say what the start is", () => {
  const h = new Home();
  h.session({ usage: 90_000, picture: true, age: 0 });
  assert.equal(look(h.places).start, null);
  h.session({ usage: 3000 });
  assert.ok((look(h.places).start as number) <= 3000);
});

test("built-in deferred tools are not what connected servers add; a server's tools and words are, once", () => {
  const h = new Home();
  h.session({ before: [[{ type: "deferred_tools_delta", addedLines: ["WebFetch", "WebSearch"] }, "d".repeat(400)]] });
  assert.equal(look(h.places).parts.mcp, undefined);
  const served = new Home();
  const made = tool("mcp__made__lookup", 400);
  served.session({ tools: [tool("Bash", 5000), made], before: [[{ type: "deferred_tools_delta", addedLines: ["WebFetch", "mcp__made__other"] }, "d"], [{ type: "mcp_instructions_delta", addedBlocks: ["i".repeat(600)] }, "i".repeat(600)]] });
  const m = look(served.places);
  near(m.parts.mcp, Math.round(("mcp__made__other".length + 600 + JSON.stringify(made.schema).length) / m.perToken));
});

test("a list that is given in two pieces is one list; a call that a copy of a session repeats counts once", () => {
  const h = new Home();
  h.session({ after: [[{ type: "skill_listing", content: "- late-one: Invented and late.", names: ["late-one"], isInitial: false }, "x"]] });
  assert.equal(look(h.places).listed, Object.keys(SKILLS).length + Object.keys(BUILT_IN).length + 1);
  const two = new Home();
  two.session({ calls: ["count-a"], callId: "toolu_same" });
  two.session({ calls: ["count-a"], callId: "toolu_same", id: "msg_1" });
  two.session({ calls: ["count-b"] });
  two.session({ calls: ["count-b"] });
  // count-a was called once, count-b twice: count-a is the less used of the two
  assert.deepEqual(look(two.places).offers.map((i) => i.name), ["count-a"]);
});

// as Claude Code 2.1.356 listed each of these files
const WRITTEN: [string, string][] = [
  ["description: >-\n  A folded text about paper ferns\n  over two lines.", "A folded text about paper ferns over two lines."],
  ["description: |\n  Block line one.\n  Block line two.", "Block line one. Block line two."],
  ["description:\n  Begins on the next line\n  and goes on.", "Begins on the next line and goes on."],
  ["description: starts here\n  and goes on # a note", "starts here and goes on"],
  ['description: "Quoted, with \\"marks\\"\n  and more."', 'Quoted, with "marks" and more.'],
  ["description: 'It''s invented'", "It's invented"],
  ["description: >\n  one\n  two\n\n  three\nmodel: haiku", "one two three"],
  ["description: Short text.\nwhen_to_use: Whenever lanterns need it.", "Short text. - Whenever lanterns need it."],
  [`description: ${"word ".repeat(600)}`, "x".repeat(1536)],
  ["name: none", "Heading line"],
];
test("a description is measured as Claude Code lists it, however it is written", () => {
  const at = tmp();
  for (const [header, listed] of WRITTEN)
    for (const end of ["\n", "\r\n"]) {
      writeFileSync(join(at, "SKILL.md"), `---\n${header}\n---\n\n# Heading line\n\nBody.\n`.replaceAll("\n", end));
      assert.equal(described(join(at, "SKILL.md")), listed.length, header);
    }
});

test("cut descriptions of any shape are not claimed as savings; where their length can not be read, a range", async () => {
  const long = "invented words about kites ".repeat(28).trim();
  const skills = Object.fromEntries(Array.from({ length: 6 }, (_, i) => [`kite-${i}`, `>-\n  ${long}`]));
  const h = new Home(true, skills);
  const listing = { ...Object.fromEntries(Object.keys(skills).map((n) => [n, ""])), builtin: BUILT_IN.builtin };
  for (let i = 0; i < 20; i++) h.session({ listing });
  const m = look(h.places);
  assert.equal(m.cut, 6 * (long.length + 2));
  assert.equal(freed(m, m.offers), 0);
  assert.equal(m.unknown, 0);
  // the limit of the list is written nowhere, so what is really saved lies between nothing and all of it
  assert.match((await h.adapt(["start", "--numbers"])).out, /can go: 0 to [\d,]+ tokens/);
  // a cut skill of a plug-in: how long it was is not known
  const p = new Home().used();
  p.session({ age: 0, listing: { "plug:in": "", ...SKILLS, ...BUILT_IN } });
  const r = look(p.places);
  assert.equal(r.unknown, 1);
  assert.equal(freed(r, r.offers), 0);
  const out = (await p.adapt(["start", "--numbers"])).out;
  assert.match(out, /can go: 0 to [\d,]+ tokens/);
  assert.match(out, /length can not be read/);
  // unless another session still listed it in full
  p.session({ age: 3, listing: { "plug:in": "Invented and whole.", ...SKILLS, ...BUILT_IN } });
  assert.deepEqual([look(p.places).unknown, look(p.places).cut], [0, "Invented and whole.".length + 2]);
});

/** `adapt` as a command, with a made-up home. */
const command = (h: Home, args: string[], input = "", more: string[] = []) => spawnSync(process.execPath, ["--no-warnings", ...more, CLI, ...args], { encoding: "utf8", input, cwd: h.project, env: { ...process.env, ...h.env }, timeout: 60_000 });
/** Every file below a folder that holds the word. */
const holding = (at: string, word: string): string[] => (existsSync(at) ? readdirSync(at, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name)).filter((f) => readFileSync(f, "utf8").includes(word)) : []);

test("forget everything removes the ledger with its copies, says so truly, and names what stays", () => {
  const h = new Home();
  h.write('{"env": {"MADE": "made-up-token-zzz"}}\n');
  apply(adaptHome(h.env), plan(h.project, ["waters"]), saved(["waters"]), 1);
  assert.equal(holding(h.env.ADAPT_HOME as string, "made-up-token-zzz").length, 1);
  // not without the yes; undo stays possible
  const no = command(h, ["forget", "everything"], "no\n");
  assert.match(no.stdout, /`adapt undo` can not put .*chg_0001/s);
  assert.equal(ledger(adaptHome(h.env)).changes.length, 1);
  const yes = command(h, ["forget", "everything"], "yes\n");
  assert.equal(yes.status, 0, yes.stderr);
  assert.match(yes.stdout, /Everything is gone/);
  assert.match(yes.stdout, /stays in .*settings\.local\.json[^]*"waters"/);
  assert.deepEqual(holding(h.env.ADAPT_HOME as string, "made-up-token-zzz"), []);
  assert.ok(!existsSync(join(h.env.ADAPT_HOME as string, "ledger.jsonl")));
  assert.match(h.read() as string, /made-up-token-zzz/); // the settings file is the person's, not ours
  // and with no question to answer, what is lost and what stays is still said
  const second = new Home();
  apply(adaptHome(second.env), plan(second.project, ["prunes"]), saved(["prunes"]), 1);
  assert.match(command(second, ["forget", "everything", "--yes"]).stdout, /stays in [^]*"prunes"/);
  assert.ok(!existsSync(join(second.env.ADAPT_HOME as string, "ledger.jsonl")));
});

test("forget project says that the ledger stays, and why", () => {
  const h = new Home();
  assert.equal(command(h, ["on", "git"], "yes\n").status, 0);
  apply(adaptHome(h.env), plan(h.project, ["waters"]), saved(["waters"]), 1);
  const r = command(h, ["forget", "project", "--yes"]);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /ledger\.jsonl[^]*`adapt undo`[^]*`adapt forget everything`/);
  assert.equal(ledger(adaptHome(h.env)).changes.length, 1);
});

test("a settings or rule file of a project that leads out of it, or is no ordinary file, is not read", async () => {
  const h = new Home().used();
  const away = tmp();
  put(away, { "other.json": '{"skillOverrides": {"waters": "off"}}', "rules/secret.md": "Read `nowhere/zzz-outside.md`.\n", "CLAUDE.md": "Read `nowhere/yyy-outside.md`.\n" });
  mkdirSync(join(h.project, ".claude"));
  symlinkSync(join(away, "rules"), join(h.project, ".claude", "rules"), "junction");
  if (process.platform !== "win32") {
    symlinkSync(join(away, "other.json"), join(h.project, ".claude", "settings.json"));
    symlinkSync(join(away, "CLAUDE.md"), join(h.project, "CLAUDE.md"));
    assert.equal(overrides(h.places).size, 0);
  }
  assert.deepEqual(deadLines(h.places), []);
  const r = await h.adapt(["start"], ["yes", ""]);
  assert.equal(r.code, 0, r.out);
  assert.doesNotMatch(r.out, /outside/);
  assert.match(r.out, /not read/);
  // a link that stays inside the project is followed, and the person's own links may lead anywhere
  const own = new Home();
  put(own.project, { "docs/AGENTS.md": "Read `gone/inside.md`.\n" });
  if (process.platform !== "win32") {
    symlinkSync(join(own.project, "docs", "AGENTS.md"), join(own.project, "CLAUDE.md"));
    mkdirSync(own.claude, { recursive: true });
    symlinkSync(join(away, "CLAUDE.md"), join(own.claude, "CLAUDE.md"));
    assert.deepEqual(deadLines(own.places).map((d) => d.names), ["nowhere/yyy-outside.md", "gone/inside.md"]);
  }
  // too large to be a settings file
  const big = new Home();
  big.write(`{"skillOverrides": {"waters": "off"}, "x": "${"y".repeat(3_000_000)}"}`);
  assert.equal(overrides(big.places).size, 0);
  assert.throws(() => plan(big.project, ["waters"]), /not an ordinary file|too large/);
});

test("endless and silent files are never opened", { skip: process.platform === "win32" ? "needs /dev/zero and a named pipe" : false, timeout: 30_000 }, () => {
  const h = new Home().used();
  mkdirSync(join(h.project, ".claude"));
  symlinkSync("/dev/zero", join(h.project, ".claude", "settings.json"));
  assert.equal(spawnSync("mkfifo", [join(h.project, "CLAUDE.md")]).status, 0);
  mkdirSync(h.claude, { recursive: true });
  symlinkSync("/dev/zero", join(h.claude, "settings.json"));
  symlinkSync("/", join(h.claude, "rules"));
  const r = spawnSync(process.execPath, ["--no-warnings", CLI, "start", "--numbers", "--project", h.project], { encoding: "utf8", env: { ...process.env, ...h.env }, timeout: 20_000 });
  assert.equal(r.status, 0, r.stdout);
  assert.ok(ruleFiles(h.places).length < 500);
});

test("undo asks with the change and the project named", async () => {
  const h = new Home();
  apply(adaptHome(h.env), plan(h.project, ["waters"]), saved(["waters"]), 1);
  const elsewhere = new Home();
  let asked = "";
  const { run } = await import("./mirror-cli.ts");
  await run(["undo", "chg_0001", "--project", elsewhere.project], { env: h.env, keyboard: true, say: (t = "") => void (asked += `${t}\n`), ask: async (q) => ((asked += q), "no") });
  assert.ok(asked.includes("chg_0001") && asked.includes(h.project), asked);
  assert.match(asked, /not the folder you are in/);
  assert.match((await h.adapt(["undo", "chg_0009"], ["yes"])).out, /no such change/);
});

test("a command killed just before the rename leaves no copy that git shows", () => {
  const h = new Home();
  h.write('{"env": {"MADE": "made-up-token-zzz"}}\n');
  const preload = join(tmp(), "kill.mjs");
  writeFileSync(preload, `import fs from "node:fs"; import { syncBuiltinESMExports } from "node:module"; const real = fs.renameSync; fs.renameSync = (a, b) => (String(b).endsWith("settings.local.json") ? process.kill(process.pid, "SIGKILL") : real(a, b)); syncBuiltinESMExports();`);
  const status = git(h.project, "status", "--porcelain", "--untracked-files=all");
  const script = join(tmp(), "apply.mjs");
  const at = (file: string): string => pathToFileURL(join(import.meta.dirname, file)).href;
  writeFileSync(script, `import { apply, plan } from ${JSON.stringify(at("ledger.ts"))}; apply(${JSON.stringify(h.env.ADAPT_HOME)}, plan(${JSON.stringify(h.project)}, ["waters"]), [{ name: "waters", tokens: 1, why: "made up" }], 1);`);
  const r = spawnSync(process.execPath, ["--no-warnings", "--import", pathToFileURL(preload).href, script], { encoding: "utf8" });
  assert.ok(r.signal === "SIGKILL" || r.status !== 0, r.stderr);
  assert.equal(git(h.project, "status", "--porcelain", "--untracked-files=all"), status);
  assert.deepEqual(readdirSync(join(h.project, ".claude")), ["settings.local.json"]);
  assert.match(h.read() as string, /made-up-token-zzz/);
  // the copy that was left goes with the next command, and undo does no harm
  assert.equal(holding(join(h.project, ".git"), "made-up-token-zzz").length, 1);
  rmSync(join(h.env.ADAPT_HOME as string, "mirror.lock"), { recursive: true, force: true });
  assert.equal(undo(adaptHome(h.env), "chg_0001").done, true);
  assert.deepEqual(holding(join(h.project, ".git"), "made-up-token-zzz"), []);
});

test("after the made file was deleted by hand, undo takes the made folder along; the ledger has the fields of the plan", () => {
  const h = new Home();
  apply(adaptHome(h.env), plan(h.project, ["waters"]), saved(["waters"]), 1);
  rmSync(join(h.project, SETTINGS));
  assert.equal(undo(adaptHome(h.env), "chg_0001").done, true);
  assert.ok(!existsSync(join(h.project, ".claude")));
  const [c] = ledger(adaptHome(h.env)).changes;
  for (const field of ["id", "rule", "form", "host", "project", "what", "where", "before", "wrote_hash", "why", "accepted_at", "in_effect_from", "undone_at", "by", "adds_chars"]) assert.ok(field in (c as object), field);
  assert.ok(typeof c?.undone_at === "string" && c.wrote_hash.length === 64 && c.why !== "");
  assert.equal(sessions(h.places).sessions.length, 0);
});
