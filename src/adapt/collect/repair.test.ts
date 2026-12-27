// The seven blockers of the review, and the same kind of fault in the places next to them. Each of these failed before its repair.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { appendFileSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { spawn, spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Off, take } from "./core.ts";
import { Store } from "./store.ts";
import type { Config } from "./store.ts";
import type { Source } from "./types.ts";
import { CLI, Desk, git, print, put, tmp } from "./testkit.ts";
import type { Session } from "./testkit.ts";

const pause = (ms: number): Promise<void> => new Promise((ok) => setTimeout(ok, ms));
const soon = (): Date => new Date(Date.now() + 1000);
/** A command that runs beside others. */
const beside = (d: Desk, ...args: string[]): Promise<string> =>
  new Promise((ok) => {
    const p = spawn(process.execPath, ["--no-warnings", CLI, ...args, "--project", d.project], { env: d.env, cwd: d.home, stdio: ["pipe", "pipe", "pipe"] });
    let said = "";
    for (const s of [p.stdout, p.stderr]) s.on("data", (b: Buffer) => (said += b.toString("utf8")));
    p.on("close", () => ok(said));
    p.stdin.end();
  });
const at = (d: Desk, project: string, ...args: string[]): { status: number | null; out: string } => {
  const r = spawnSync(process.execPath, ["--no-warnings", CLI, ...args, "--project", project], { env: d.env, cwd: d.home, encoding: "utf8", input: "" });
  return { status: r.status, out: r.stdout + r.stderr };
};
const prompts = (d: Desk): (string | null)[] => d.events().filter((r) => r.kind === "prompt.submitted").map((r) => r.text);
/** Many prompts at once, so that reading them takes a while. */
function many(s: Session, n: number, word: string): void {
  let text = "";
  for (let i = 0; i < n; i++) text += `${JSON.stringify({ type: "user", isSidechain: false, uuid: `u${i}`, timestamp: new Date().toISOString(), cwd: s.desk.project, sessionId: s.id, promptId: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`, message: { role: "user", content: `${word} number ${i} please` }, origin: { kind: "human" }, promptSource: "typed" })}\n`;
  appendFileSync(s.file, text);
}

describe("repairs", { concurrency: 4 }, () => {

test("1: a hook that was killed while it held our lock holds up nobody", async () => {
  const d = new Desk();
  d.ok("on", "hooks");
  const s = d.session(soon()).prompt("hello there").answer();
  for (let i = 0; i < 3; i++) {
    await (await d.hold()).kill();
    if (i === 1) await Promise.all(Array.from({ length: 5 }, () => d.later("Stop", s)));
    else d.hook("SessionEnd", s);
    assert.deepEqual([...new Set(prompts(d))], ["hello there"], `round ${i}`);
    assert.deepEqual(readdirSync(d.store).filter((f) => f.includes(".lock")), [], "no lock is left");
    rmSync(join(d.folder, "record.jsonl"));
    rmSync(join(d.folder, "hooks-sessions.json"));
  }
});

test("2: what is typed in a project that is off is not kept, live or by history", () => {
  const d = new Desk();
  const other = new Desk().project;
  d.ok("on", "hooks");
  const s = d.session(soon()).prompt("mine one").answer();
  d.hook("Stop", s);
  // `/cd` moves the running session; Claude Code still names the first project as the one it was started in
  s.place = other;
  s.prompt("PLANTED elsewhere").answer().queued("PLANTED queued").tool("Bash", { command: "ls" }, {}).interrupt();
  d.hook("Interrupt", s, { cwd: other, prompt_id: s.turn, source: "user", reason: "stop" }, { CLAUDE_PROJECT_DIR: d.project });
  d.hook("Stop", s, { cwd: other }, { CLAUDE_PROJECT_DIR: d.project });
  s.place = d.project;
  s.prompt("mine two").answer();
  d.hook("Stop", s);
  assert.deepEqual(prompts(d), ["mine one", "mine two"]);
  assert.deepEqual([...new Set(d.events().map((r) => r.turn))].length, 2, "nothing of the other turn, not even that Claude answered");
  d.ok("on", "history");
  assert.ok(!d.kept().includes("PLANTED"));
  assert.equal(new Set(d.events().map((r) => r.id)).size, 4);
});

test("2: a session that moves between two projects that are on: each one gets what was typed in it", () => {
  const d = new Desk();
  const other = new Desk().project;
  d.ok("on", "hooks");
  assert.equal(at(d, other, "on", "hooks").status, 0);
  const s = d.session(soon()).prompt("in the first").answer();
  d.hook("Stop", s);
  s.place = other;
  s.prompt("in the second").answer();
  d.hook("Stop", s, { cwd: other }, { CLAUDE_PROJECT_DIR: d.project });
  const [one, two] = Object.keys(d.config().projects).map((id) => readFileSync(join(d.store, id, "record.jsonl"), "utf8"));
  const sigs = [...d.words()].filter(([, t]) => t?.startsWith("in the")).sort((a, b) => ((a[1] as string) < (b[1] as string) ? -1 : 1)).map(([sig]) => sig) as [string, string];
  assert.ok(one?.includes(sigs[0]) && !one.includes(sigs[1]));
  assert.ok(two?.includes(sigs[1]) && !two.includes(sigs[0]));
});

test("2: a repository or a submodule inside the project is another project, and a worktree is left out as well", () => {
  const d = new Desk();
  const inner = join(d.project, "inner");
  mkdirSync(inner);
  git(inner, "init", "-q");
  put(d.project, { "sub/.git": `gitdir: ${join(d.project, ".git/modules/sub")}\n`, "deep/er/x": "" });
  git(d.project, "worktree", "add", "-q", join(d.project, "tree"));
  const s = d.session();
  for (const [place, word] of [["inner", "PLANTED one"], ["sub", "PLANTED two"], ["gone", "PLANTED three"], ["deep/er", "below"], ["tree", "PLANTED in the tree"], [".", "at the top"]] as const) {
    s.place = join(d.project, place);
    s.prompt(word).answer();
  }
  s.line({ type: "user", promptId: "p", cwd: undefined, message: { role: "user", content: "PLANTED four" }, origin: { kind: "human" }, promptSource: "typed" });
  d.ok("on", "history");
  assert.deepEqual(prompts(d), ["below", "at the top"]);
  assert.equal(at(d, inner, "off").status, 1, "off in the inner one does not switch off the outer one");
  assert.match(d.ok("status"), /on: history/);
});

test("2: a home folder that is in git does not switch everything on", () => {
  const d = new Desk();
  const home = tmp();
  git(home, "init", "-q");
  put(home, { "notes/x": "", "diary/x": "" });
  const env = { HOME: home, USERPROFILE: home };
  const on = spawnSync(process.execPath, ["--no-warnings", CLI, "on", "hooks", "--project", join(home, "notes")], { env: { ...d.env, ...env }, encoding: "utf8" });
  assert.ok(on.stdout.startsWith(`hooks is on for ${join(home, "notes")}.`), on.stdout + on.stderr);
  const s = d.session(soon());
  s.place = join(home, "diary");
  s.prompt("PLANTED dear diary").answer();
  d.hook("Stop", s, { cwd: s.place }, { CLAUDE_PROJECT_DIR: s.place });
  assert.ok(!d.kept().includes("PLANTED"));
});

test("3: forget everything while a count reads and hooks run: nothing is left, and nothing comes back", async () => {
  const d = new Desk();
  d.ok("on", "history");
  d.ok("on", "hooks");
  const s = d.session(soon());
  many(s, 40_000, "PLANTED");
  const hook = join(tmp(), "lib");
  cpSync(dirname(d.hookFile()), hook, { recursive: true }); // one that began before `forget` took the program away
  const counting = beside(d, "count");
  await pause(900);
  const forgetting = beside(d, "forget", "everything", "--yes");
  const hooks: Promise<unknown>[] = [];
  for (let i = 0; i < 8; i++) {
    const p = spawn(process.execPath, ["--no-warnings", join(hook, "hook.mjs"), d.store], { env: d.env, stdio: ["pipe", "ignore", "ignore"] });
    hooks.push(new Promise((ok) => p.on("close", ok)));
    p.stdin.end(d.payload("Stop", s));
    await pause(60);
  }
  const said = await forgetting;
  assert.match(said, /Everything is gone/);
  await Promise.all([counting, ...hooks]);
  assert.equal(existsSync(d.store), false, `${existsSync(d.store) ? readdirSync(d.store) : ""}`);
});

test("3: what waits for an answer in another window does not bring a forgotten project back", async () => {
  const d = new Desk();
  d.ok("on", "about");
  d.session().prompt("one").answer().prompt("make it shorter").answer();
  d.ok("on", "history");
  for (const args of [["ask", "--yes"], ["count", "--label"]]) {
    const p = spawn(process.execPath, ["--no-warnings", CLI, ...args, "--project", d.project], { env: d.env, cwd: d.home, stdio: ["pipe", "pipe", "ignore"] });
    let out = "";
    p.stdout.on("data", (b: Buffer) => (out += b.toString("utf8")));
    for (let i = 0; i < 200 && !/> |y\/n/.test(out); i++) await pause(50);
    d.ok("forget", "everything", "--yes");
    p.stdin.end("y\ny\ny\n");
    await new Promise((ok) => p.on("close", ok));
    assert.equal(existsSync(d.store), false, args.join(" "));
    d.ok("on", "about");
    d.ok("on", "history");
  }
});

test("4: a forgotten event is gone from half-written copies and from half a line, too", () => {
  const d = new Desk();
  d.session().prompt("PLANTED secret").answer();
  d.ok("on", "history");
  const file = join(d.folder, "record.jsonl");
  const text = readFileSync(file, "utf8");
  const id = d.events().find((r) => r.text !== null)?.id as string;
  for (const f of ["record.jsonl", "about-answers.txt"]) writeFileSync(join(d.folder, `${f}.0b0b0b0b-0000-4000-8000-000000000000.tmp`), text);
  writeFileSync(file, `${(text.split("\n")[0] as string).slice(0, -20)}\n${text}`); // a kill in the middle of writing, then the same event again
  assert.match(d.ok("forget", id), /The event is gone/);
  assert.ok(!d.kept().includes("PLANTED"));
  // and a damaged line does not outlive the 90 days
  assert.ok(!readFileSync(file, "utf8").includes(id) && !readdirSync(d.folder).some((f) => f.endsWith(".tmp")));
  const old = (text.split("\n")[0] as string).slice(0, -20).replace(/"at":"[^"]+"/, '"at":"2020-01-01T00:00:00.000Z"');
  writeFileSync(file, `${old}\n${readFileSync(file, "utf8")}`);
  d.ok("count");
  assert.ok(!readFileSync(file, "utf8").includes("2020-01-01"));
});

test("5: only what looks like a name or a number gets in as one", () => {
  const d = new Desk();
  d.ok("on", "hooks");
  const s = d.session(soon());
  const word = (n: number): string => `PLANTED${n} contents of a file`;
  s.prompt("go").tool("Skill", { skill: word(1) }, "x", {}, true).tool(word(2), {}, "x", {}, true);
  // one word, but no such tool and no such skill: the call failed
  s.tool("Skill", { skill: "PLANTED3-the-user-prefers-tabs" }, "x", {}, true).tool("PLANTED4_the_user_prefers_tabs", {}, "x", {}, true).tool("mcp__PLANTED5__x", {}, "x", {}, true);
  s.tool("Skill", { skill: "deploy" }, "x").tool("mcp__shop__list", {}, "x").tool("Bash", { command: "ls" }, "x", {}, true).answer();
  s.prompt("two", { promptId: word(6) }).prompt("three", { sessionId: word(7) }).prompt(`<command-name>/${"PLANTED8\u2028now"}</command-name>`).prompt("last").answer();
  d.hook("Interrupt", s, { prompt_id: s.turn, source: "user", reason: word(9) });
  d.hook("Interrupt", s, { prompt_id: word(10), source: "user", reason: "stop" });
  assert.ok(!d.kept().includes("PLANTED"), d.kept().match(/.{80}PLANTED.{20}/)?.[0]);
  assert.deepEqual(d.events().filter((r) => r.kind === "action.tool").map((r) => r.body.tool), ["Skill", "other", "Skill", "other", "connected server", "Skill", "connected server", "Bash"]);
});

test("6: off forgets the names of files at once; so does off hooks while git stays on", () => {
  for (const args of [["off"], ["off", "hooks"], ["off", "git"]]) {
    const d = new Desk();
    d.ok("on", "hooks");
    d.ok("on", "git");
    const s = d.session(soon()).prompt("one").edit("acme-merger-plan.ts", "alpha one\nbeta two\ngamma three\n").answer();
    d.hook("Stop", s);
    // the edit is waited for, by its place in Claude Code's own file, without its name
    assert.match(readFileSync(join(d.folder, "git-waiting.json"), "utf8"), /"place":\{"file":"[0-9a-f-]{36}\.jsonl","at":\d+\}/);
    assert.ok(!d.kept().includes("acme-merger-plan"));
    put(d.folder, { "git-waiting.json.0b0b0b0b-0000-4000-8000-000000000000.tmp": "acme-merger-plan" });
    d.ok(...args);
    assert.ok(!d.kept().includes("acme-merger-plan"), args.join(" "));
    assert.equal(existsSync(join(d.folder, "hooks-sessions.json")), args[1] === "git");
  }
});

test("7: the answers of `ask` go after a year, and one that is forgotten does not come back", () => {
  const d = new Desk();
  d.ok("on", "about");
  d.adapt(["ask", "--yes"], "1\n1 2\n\n");
  d.ok("forget", d.events().find((r) => r.body.choice === "build")?.id as string);
  d.ok("count");
  assert.deepEqual(d.events().map((r) => r.body.choice), ["developer", "fix"]);
  const f = join(d.folder, "about-answers.json");
  writeFileSync(f, JSON.stringify({ ...JSON.parse(readFileSync(f, "utf8")), at: Date.now() - 400 * 86_400_000 }));
  d.ok("count");
  assert.doesNotMatch(readFileSync(f, "utf8"), /developer/);
  // words that somebody writes into the file by hand are not read
  writeFileSync(f, JSON.stringify({ at: Date.now(), "identity.role": ["PLANTED gardener"] }));
  d.ok("count");
  assert.ok(!JSON.stringify(d.events()).includes("PLANTED"));
});

test("off, status and forget work with a source that is broken, and name it", () => {
  const copy = join(tmp(), "copy");
  cpSync(fileURLToPath(new URL("../../", import.meta.url)), join(copy, "src"), { recursive: true });
  const broken = { "helper.ts": "export const helper = 1;\n", "syntax.ts": "export const = ;\n", "throws.mjs": "throw new Error('x');\n" };
  const run = (d: Desk, ...args: string[]) => spawnSync(process.execPath, ["--no-warnings", join(copy, "src/adapt/collect/cli.ts"), ...args, "--project", d.project], { env: d.env, encoding: "utf8", input: "" });
  const d = new Desk();
  const other = new Desk();
  d.session().prompt("PLANTED one").answer().prompt("PLANTED two").answer();
  d.ok("on", "history");
  d.ok("on", "hooks");
  put(join(copy, "src/adapt/collect/sources"), broken);
  const good = (...args: string[]): string => {
    const r = run(d, ...args);
    assert.equal(r.status, 0, `${args.join(" ")}: ${r.stderr}`);
    assert.match(r.stderr, /helper[^]*syntax[^]*throws/);
    return r.stdout;
  };
  assert.match(good("status"), /on: history[^]*hooks/);
  // another project keeps its connection, although the copy is made anew without the broken ones
  assert.equal(spawnSync(process.execPath, ["--no-warnings", join(copy, "src/adapt/collect/cli.ts"), "on", "hooks", "--project", other.project], { env: d.env, encoding: "utf8" }).status, 0);
  assert.match(good("off", "hooks"), /Off for/);
  assert.ok(existsSync(d.hookFile()));
  good("forget", d.events().find((r) => r.text === "PLANTED one")?.id as string);
  assert.deepEqual(prompts(d), ["PLANTED two"]);
  // the source itself of what is on is broken, and has files of its own
  d.ok("on", "about");
  d.adapt(["ask", "--yes"], "\n\n2\n");
  put(join(copy, "src/adapt/collect/sources"), { "about.ts": "broken" });
  good("forget", d.events().find((r) => r.text === "detailed answers")?.id as string);
  assert.ok(!d.kept().includes("detailed answers"));
  good("off", "about");
  good("forget", "project", "--yes");
  assert.ok(!d.kept().includes(d.project));
  good("forget", "everything", "--yes");
  assert.equal(existsSync(d.store), false);
});

test("one broken source does not keep the others from recording", () => {
  const d = new Desk();
  d.ok("on", "hooks");
  d.ok("on", "git");
  writeFileSync(join(dirname(d.hookFile()), "sources/git.mjs"), "broken");
  const s = d.session(soon()).prompt("still here").answer();
  d.hook("Stop", s);
  assert.deepEqual(prompts(d), ["still here"]);
  assert.match(d.ok("status"), /Last failure: .*the source git could not be loaded/);
});

test("off, status and forget work with settings that are broken, newer or gone", () => {
  for (const text of ["{ half", '{"v":3}', "null", '{"v":1,"key":"k","projects":null}', '{"v":1,"person":"p","key":"k","git":null,"claude":"c","projects":{"proj_000000000000":{}}}', undefined]) {
    const d = new Desk();
    d.session().prompt("PLANTED one").answer().prompt("PLANTED two").answer();
    for (const s of ["history", "hooks", "git"]) d.ok("on", s);
    d.hook("Stop", d.session(soon()).prompt("go").edit("acme-merger-plan.ts", "alpha one\nbeta two\n").answer());
    const folder = d.folder;
    const ids = d.events().filter((r) => r.text?.startsWith("PLANTED")).map((r) => r.id);
    if (text === undefined) rmSync(join(d.store, "config.json"));
    else writeFileSync(join(d.store, "config.json"), text);
    d.ok("status");
    d.ok("off");
    assert.equal(existsSync(join(d.claude, "skills/harnessify-adapt")), false, `${text}`);
    assert.ok(!d.kept().includes("acme-merger-plan"), `${text}`);
    d.ok("forget", ids[0] as string);
    assert.ok(d.kept().includes(ids[1] as string) && !readFileSync(join(folder, "record.jsonl"), "utf8").includes(ids[0] as string), `${text}`);
    d.ok("forget", "project", "--yes");
    assert.equal(existsSync(folder), false, `${text}`);
    d.ok("forget", "everything", "--yes");
    assert.equal(existsSync(d.store), false, `${text}`);
  }
});

test("a project that was renamed: the old path does it, and the new place names it", () => {
  const d = new Desk();
  d.session().prompt("PLANTED").answer();
  d.ok("on", "history");
  d.ok("on", "hooks");
  const old = d.project;
  renameSync(old, `${old}2`);
  const there = at(d, `${old}2`, "off");
  assert.equal(there.status, 1);
  assert.ok(there.out.includes(old), there.out);
  assert.match(at(d, old, "status").out, /not there any more/);
  assert.match(at(d, join(old, "sub"), "off", "hooks").out, /Off for/);
  assert.equal(existsSync(d.hookFile()), false);
  assert.match(at(d, old, "off").out, /Off for/);
  assert.equal(at(d, old, "forget", "project", "--yes").status, 0);
  assert.ok(!d.kept().includes("PLANTED"));
  assert.equal(at(d, old, "on", "history").status, 1, "but nothing is switched on for a folder that is not there");
});

test("a project that came to lie inside another repository can still be switched off", () => {
  const d = new Desk({ "a.ts": "x\n" }, false);
  d.ok("on", "history");
  git(dirname(d.project), "init", "-q");
  assert.match(d.ok("off"), /Off for/);
});

test("damaged labels do not stop forget", () => {
  const d = new Desk();
  d.session().prompt("PLANTED").answer();
  d.ok("on", "history");
  put(d.folder, { "labels.json": "{ half" });
  d.ok("forget", d.events()[0]?.id as string);
  assert.ok(!d.kept().includes("PLANTED"));
  d.ok("count");
});

test("forget a project while somebody holds it: it says so, and the next try finds it again", async () => {
  const d = new Desk();
  d.ok("on", "hooks");
  d.session().prompt("PLANTED").answer();
  d.ok("on", "history");
  const h = await d.hold();
  const r = await beside(d, "forget", "project", "--yes");
  assert.match(r, /Run the command again/);
  await h.let();
  d.ok("forget", "project", "--yes");
  assert.ok(!d.kept().includes("PLANTED"));
  assert.ok(!d.kept().includes(d.project));
});


// ---- what nobody would have noticed

test("switched off, or forgotten, while a hook waits for its turn: it stores nothing", async () => {
  for (const change of [(c: any, id: string) => (c.projects[id].on = {}), (c: any, id: string) => delete c.projects[id]]) {
    const d = new Desk();
    d.ok("on", "hooks");
    const s = d.session(soon()).prompt("PLANTED").answer();
    const { folder, id } = d;
    const before = print(folder);
    const h = await d.hold();
    const hook = d.later("Stop", s);
    assert.ok(d.seenWaiting(), "it waits");
    const c = d.config();
    change(c, id);
    writeFileSync(join(d.store, "config.json"), JSON.stringify(c));
    await h.let();
    assert.equal(await hook, 0);
    assert.deepEqual(print(folder), before);
    assert.deepEqual(readdirSync(d.store).filter((f) => /failure|rest/.test(f)), [], "and calls it no failure");
  }
});

test("switched off while a source reads: nothing of what it read is stored", () => {
  const d = new Desk();
  d.ok("on", "about");
  const store = new Store(d.store);
  const c = store.config() as Config;
  const source: Source = { manifest: { name: "about", collects: "c", used_for: "u", emits: ["identity.role"] } };
  const draft = { kind: "identity.role", at: new Date().toISOString(), author: "person", key: "k", body: { choice: "writer" } } as const;
  const read = function* () {
    yield draft;
    d.ok("off");
  };
  assert.throws(() => take(store, c, d.id, source, read(), true), Off);
  assert.equal(d.events().length, 0);
  d.ok("on", "about");
  assert.equal(take(store, store.config() as Config, d.id, source, [draft], true).stored, 1);
});

test("a hook that names a file elsewhere: it is not read", () => {
  const d = new Desk();
  d.ok("on", "hooks");
  const s = d.session(soon()).prompt("PLANTED").answer();
  const text = readFileSync(s.file, "utf8");
  const name = `${s.id}.jsonl`;
  put(d.claude, { [name]: text });
  for (const file of [join(d.claude, name), join(d.claude, "projects", "..", name), join(d.claude, "projects-of-mine", name)]) {
    put(dirname(file), { [file.split(/[\\/]/).at(-1) as string]: text });
    d.hook("Stop", s, { transcript_path: file });
    assert.ok(!d.kept().includes("PLANTED"), file);
  }
  assert.equal(d.events().length, 0);
  d.hook("Stop", s);
  assert.deepEqual(prompts(d), ["PLANTED"], "the same in its own place is read");
});

test("a session file that was cut is read from its beginning again", () => {
  const d = new Desk();
  d.ok("on", "hooks");
  const s = d.session(soon()).prompt("before the cut, and long enough").answer();
  d.hook("Stop", s);
  writeFileSync(s.file, "");
  s.prompt("after").answer();
  d.hook("Stop", s);
  assert.deepEqual(prompts(d), [null, "after"], "of the first there is only the record now");
});

test("the record ends at 50 MB: what still fits is kept, the rest is not, and status says so", () => {
  const d = new Desk();
  d.ok("on", "hooks");
  const file = join(d.folder, "record.jsonl");
  const filler = `${"x".repeat(999_999)}\n`;
  writeFileSync(file, filler.repeat(49));
  appendFileSync(file, `${"x".repeat(998_600)}\n`);
  const s = d.session(soon()).prompt("one").answer().prompt("two").answer().prompt("three").answer();
  assert.equal(d.hook("Stop", s).status, 0);
  const size = statSync(file).size;
  assert.ok(size <= 50_000_000 && size > 49_999_000, `${size}`);
  assert.match(readFileSync(file, "utf8").slice(-3000), /"kind":"prompt.submitted"/);
  assert.match(d.ok("status"), /the record is full \(50 MB\); the rest of that session was not recorded/);
  appendFileSync(file, filler);
  assert.match(d.ok("status"), /THE RECORD IS FULL/);
});

test("a session that was silent for three days is forgotten, also if its last line was never finished", () => {
  const d = new Desk();
  d.ok("on", "hooks");
  const old = d.session(soon()).prompt("old").answer();
  appendFileSync(old.file, '{"type":"user","mess');
  d.hook("Stop", old);
  const f = join(d.folder, "hooks-sessions.json");
  const seen = JSON.parse(readFileSync(f, "utf8"));
  seen[`${old.id}.jsonl`].at -= 4 * 86_400_000;
  writeFileSync(f, JSON.stringify(seen));
  const s = d.session(soon()).prompt("new").answer();
  d.hook("Stop", s);
  assert.deepEqual(Object.keys(JSON.parse(readFileSync(f, "utf8"))), [`${s.id}.jsonl`]);
});

test("a huge session file on a busy machine: each hook gets on a little and ends in time, and nothing is read twice", () => {
  const d = new Desk();
  d.ok("on", "hooks");
  d.ok("on", "git");
  const s = d.session(soon()).prompt("first").answer();
  // a hundred megabytes that say nothing, one line of them longer than we read at all
  const line = `${JSON.stringify({ type: "progress", x: "y".repeat(400_000) })}\n`;
  for (let i = 0; i < 90; i++) appendFileSync(s.file, line);
  appendFileSync(s.file, `${JSON.stringify({ type: "progress", x: "y".repeat(60_000_000) })}\n`);
  s.prompt("last").answer();
  const size = statSync(s.file).size;
  // every read takes 60 ms, so that one time through takes six seconds: longer than a hook may live
  put(d.home, { "slow.cjs": 'const fs = require("node:fs"); const read = fs.readSync; fs.readSync = (...a) => (a[3] === 1 << 20 && Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 60), read(...a)); require("node:module").syncBuiltinESMExports();' });
  const env = { NODE_OPTIONS: `--require ${JSON.stringify(join(d.home, "slow.cjs"))}` };
  const at = (): number => (existsSync(join(d.folder, "hooks-sessions.json")) ? (Object.values(JSON.parse(readFileSync(join(d.folder, "hooks-sessions.json"), "utf8")))[0] as any)?.cursor.offset ?? 0 : 0);
  let rounds = 0;
  for (let before = -1; at() < size; rounds++) {
    assert.ok(at() > before, `it got on: ${at()} of ${size}`);
    before = at();
    const from = performance.now();
    assert.equal(d.hook(rounds % 3 === 2 ? "SessionEnd" : "Stop", s, {}, env).status, 0);
    assert.ok(performance.now() - from < 4500);
  }
  assert.ok(rounds > 2, `${rounds} rounds`);
  assert.deepEqual(prompts(d), ["first", "last"]);
  assert.doesNotMatch(d.ok("status"), /Last failure/);
});

// ---- the small facts

test("the small facts of a turn, live and by history, and none of the names or words behind them", () => {
  const d = new Desk({ "a.ts": "x\n", "CLAUDE.md": "PLANTED instructions\n" });
  git(d.project, "checkout", "-q", "-b", "feature-PLANTED");
  const s = d.session(soon());
  const more = { gitBranch: "feature-PLANTED", version: "2.1.358" };
  const say = (id: string, content: object[], stop: string, usage: number[]): void =>
    void s.line({ ...more, type: "assistant", effort: "high", message: { id, role: "assistant", model: "claude-haiku-4-5-20250929", content, stop_reason: stop, usage: { input_tokens: usage[0], output_tokens: usage[1], cache_read_input_tokens: usage[2], cache_creation_input_tokens: usage[3] } } }, 5);
  s.prompt("go", { ...more, permissionMode: "plan" });
  // two parts of one message repeat its tokens
  say("PLANTED-m1", [{ type: "text", text: "PLANTED one?" }], "tool_use", [10, 20, 30, 40]);
  say("PLANTED-m1", [{ type: "tool_use", id: "t1", name: "Read", input: {} }], "tool_use", [10, 25, 30, 40]);
  for (let i = 0; i < 12; i++) say(`n${i}`, [{ type: "tool_use", id: `u${i}`, name: "Read", input: {} }], "tool_use", [1, 1, 1, 1]);
  say("m2", [{ type: "text", text: "Shall I PLANTED? **" }], "end_turn", [100, 200, 300, 400]);
  s.line({ ...more, type: "system", subtype: "turn_duration", durationMs: 71_600 });
  s.prompt("two", more);
  say("m3", [{ type: "text", text: "Done." }], "end_turn", [1, 2, 3, 4]);
  d.ok("on", "hooks");
  d.hook("UserPromptSubmit", s);
  d.hook("SessionEnd", s);
  const turns = d.all().filter((r) => r.kind === "action.turn");
  assert.deepEqual(turns.map((r) => r.body), [
    { model: "haiku", effort: "high", permission_mode: "plan", input: 120, output: 240, cache_read: 340, cache_write: 450, asked: true },
    { model: "haiku", effort: "high", permission_mode: "default", input: 1, output: 2, cache_read: 3, cache_write: 4, asked: false },
  ]);
  assert.ok(turns.every((r) => r.author === "agent"));
  const setup = d.all().filter((r) => r.kind === "session.setup");
  assert.equal(setup.length, 1);
  assert.deepEqual(setup[0]?.body, { instructions: true, changed: false });
  // only what changed is stored again
  d.hook("UserPromptSubmit", s);
  put(d.project, { "CLAUDE.md": "PLANTED other instructions\n" });
  d.hook("UserPromptSubmit", s);
  const again = d.all().filter((r) => r.kind === "session.setup");
  assert.equal(again.length, 2);
  assert.deepEqual(again[1]?.body, { instructions: true, changed: true });
  const all = d.kept();
  assert.ok(!all.includes("PLANTED") && !all.includes(git(d.project, "rev-parse", "HEAD")));
  // the same turns, found by history, are the same events
  const n = new Set(d.all().map((r) => r.id)).size;
  utimesSync(s.file, new Date(Date.now() - 120_000), new Date(Date.now() - 120_000));
  d.ok("on", "history");
  assert.equal(new Set(d.all().map((r) => r.id)).size, n);
});

// ---- the count

test("the count: the range and the unclear ones come first; what the person decides is used, and survives", () => {
  const d = new Desk();
  const s = d.session(new Date(Date.now() - 9e6));
  s.prompt("write the parser").answer().prompt("make it shorter").answer().prompt("bitte ohne kommentare").answer().prompt("no, that is wrong").answer().prompt("thanks, commit it").tool("Bash", {}, "User rejected tool use", { toolDenialKind: "user-rejected" }, true).answer().prompt("add a button").answer();
  d.ok("on", "history");
  const before = d.ok("count");
  assert.match(before, /^Corrections per 100 answers: at least 16\.7\n {2}3 of 6 answers are unclear to the rules\. THAT IS TOO MANY FOR ONE FIGURE\. .*--settle.*\n {2}If all of those were corrections: 66\.7\. Without them: 33\.3$/m);
  assert.match(before, /mostly miss polite corrections, and all that are not in English/);
  // the newest first: the refused step no, the German one yes, then stop
  const some = d.adapt(["count", "--settle"], "n\nmaybe\ny\nq\n").out;
  assert.match(some, /3 answers of Claude are unclear[^]*1 of 3[^]*you refused it[^]*2 of 3[^]*bitte ohne kommentare[^]*3 of 3[^]*before: "write the parser"[^]*make it shorter/);
  assert.match(some, /at least 33\.3\n {2}1 of 6 answers is unclear to the rules\. `adapt[^]*were corrections: 50\.0/);
  assert.match(some, /1 {2}you said so/);
  assert.match(d.adapt(["count", "--settle"], "u\n").out, /1 answer of Claude is unclear[^]*at least 33\.3[^]*were corrections: 50\.0/);
  assert.doesNotMatch(d.adapt(["count", "--settle"], "").out, /1 of 1/, "what was asked is not asked again");
  assert.match(d.ok("count", "--list"), /CORRECTION {2}you said so/);
  assert.match(d.ok("count", "--aa"), /Left out: 1 of 6 answers, because they are unclear/);
  // answers given to the unclear ones are not taken for the hand check, which goes by lot
  assert.match(d.ok("count", "--compare"), /Nothing is labelled yet/);
});

test("the count: when the rules could judge less than half, that comes first, with how many messages got no label", () => {
  const d = new Desk();
  d.session(new Date(Date.now() - 9e6)).prompt("write the parser").answer().prompt("zorblax quintle").answer().prompt("bitte ohne kommentare").answer().prompt("no, that is wrong").answer().prompt("grumblewick again").answer();
  d.ok("on", "history");
  const out = d.ok("count");
  assert.match(out, /^THIS COUNT SAYS LITTLE YET: the rules could judge only 2 of 5 answers\. For 3 of the others your next message got no label: it may be private, or the rules did not understand it\. First decide them yourself: `adapt count --settle`\.\nCorrections per 100 answers: at least 20\.0$/m, out);
  assert.doesNotMatch(d.adapt(["count", "--settle"], "n\nn\nn\n").out.split("Corrections per 100").at(-1) as string, /SAYS LITTLE/);
  assert.doesNotMatch(d.ok("count"), /SAYS LITTLE/);
});

test("the count: a person who says it was none is believed, and none unclear gives no unclear line", () => {
  const d = new Desk();
  d.session(new Date(Date.now() - 9e6)).prompt("write the parser").answer().prompt("no, that is wrong").answer().prompt("thanks").answer();
  d.ok("on", "history");
  assert.match(d.ok("count"), /^Corrections per 100 answers: at least 33\.3$/m);
  d.adapt(["count", "--label"], "n\nn\n");
  assert.match(d.ok("count"), /^Corrections per 100 answers: at least 0\.0$/m);
});

test("the count: no as an answer to a question of Claude is not taken for a correction", () => {
  const d = new Desk();
  d.session(new Date(Date.now() - 9e6)).prompt("write the parser").answer("Shall I keep the old one?").prompt("no, drop it").answer("Dropped.").prompt("no, drop the other one").answer();
  d.ok("on", "history");
  assert.match(d.ok("count", "--list"), /unclear {5}begins with no, but Claude had ended with a question[^]*CORRECTION {2}begins with no \(/);
});

});
