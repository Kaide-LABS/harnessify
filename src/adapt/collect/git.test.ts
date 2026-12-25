// Edits that were undone or rewritten, and a project that tries to have its own programs run.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { delimiter, join } from "node:path";
import { commitAt, Desk, git, put, tmp } from "./testkit.ts";
import type { Session } from "./testkit.ts";

const OLD = "alpha line\nbeta line\ngamma line\n";
const NEW = `${OLD}delta line\nepsilon line\nzeta line\neta line\n`;
const outcomes = (d: Desk) => d.events().filter((r) => r.kind.startsWith("outcome."));
/** A session in which Claude has just added four lines. */
function edited(): { d: Desk; s: Session } {
  const d = new Desk({ "a.ts": OLD });
  d.ok("on", "hooks");
  d.ok("on", "git");
  const s = d.session(new Date());
  d.hook("SessionStart", s, { source: "startup" });
  s.prompt("add four lines").edit("a.ts", NEW).answer();
  d.hook("Stop", s);
  return { d, s };
}
/** The person comes back with the next prompt. */
const back = (d: Desk, s: Session): void => {
  assert.deepEqual(d.hook("UserPromptSubmit", s), { status: 0, out: "", err: "" });
};
/** Lets the edit that is waited for seem to be that old. */
const ago = (d: Desk, minutes: number): void => {
  const f = join(d.folder, "git-waiting.json");
  writeFileSync(f, JSON.stringify((JSON.parse(readFileSync(f, "utf8")) as { at: number }[]).map((w) => ({ ...w, at: Date.now() - minutes * 60_000 }))));
};

describe("live", { concurrency: 4 }, () => {

test("undone with git, undone by hand, mostly rewritten, and kept", () => {
  const all: [string, (d: Desk) => void, unknown][] = [
    ["git", (d) => void git(d.project, "checkout", "--", "a.ts"), ["outcome.edit_reverted", 4, 0, true, false]],
    ["by hand", (d) => put(d.project, { "a.ts": `${OLD}something else\n` }), ["outcome.edit_reverted", 4, 0, false, false]],
    ["rewritten", (d) => put(d.project, { "a.ts": `${OLD}delta line\nmine one\nmine two\nmine three\n` }), ["outcome.edit_rewritten", 4, 1, false, false]],
    ["half kept", (d) => put(d.project, { "a.ts": `${OLD}delta line\nepsilon line\n` }), undefined],
    ["indented and moved", (d) => put(d.project, { "a.ts": `  eta line\n  zeta line\n  epsilon line\n  delta line\n${OLD}` }), undefined],
    ["file gone: nobody knows", (d) => renameSync(join(d.project, "a.ts"), join(d.project, "b.ts")), ["outcome.edit_reverted", 4, 0, null, true]],
  ];
  for (const [name, by, wanted] of all) {
    const { d, s } = edited();
    by(d);
    back(d, s);
    const [r] = outcomes(d);
    const got = r === undefined ? undefined : [r.kind, r.body.lines, r.body.surviving, r.body.back_to_commit, r.body.unsure];
    if (name.startsWith("file gone")) assert.deepEqual([r?.kind, r?.body.unsure], ["outcome.edit_reverted", true], name);
    else assert.deepEqual(got, wanted, name);
    assert.match(d.ok("count"), wanted === undefined ? /0 corrected, 1 not/ : name.startsWith("file") ? /0 corrected, 0 not, 1 unclear/ : /1 corrected[^]*its edit was/, name);
    if (r !== undefined) assert.equal(r.source.ref, `turn:${s.turn}`);
    back(d, s);
    assert.equal(outcomes(d).length, wanted === undefined ? 0 : 1, "said once");
  }
});

test("what the assistant changes itself is no correction by the person", () => {
  const { d, s } = edited();
  s.prompt("now make them capital").edit("a.ts", `${OLD}DELTA!\nEPSILON!\nZETA!\nETA!\n`).answer();
  back(d, s);
  s.prompt("format it").tool("Bash", { command: "npx prettier -w a.ts" }, { stdout: "", bashEditDiff: { files: [{ filePath: join(d.project, "a.ts") }] } }).answer();
  put(d.project, { "a.ts": "all new\n" });
  back(d, s);
  assert.deepEqual(outcomes(d), []);
  // a command that does not say what it changed: it can not be told
  s.prompt("add it again").edit("a.ts", NEW).tool("Bash", { command: "sed -i s/x/y/ a.ts" }, { stdout: "" }).answer();
  put(d.project, { "a.ts": "all new\n" });
  back(d, s);
  assert.deepEqual(outcomes(d).map((r) => r.body.unsure), [true]);
});

test("while the assistant is at work nothing is judged; the person's change is seen before its next edit too", () => {
  const { d, s } = edited();
  s.prompt("go on").line({ type: "assistant", message: { content: [{ type: "tool_use", id: "t1", name: "Bash", input: { command: "ls" } }], stop_reason: "tool_use" } });
  put(d.project, { "a.ts": OLD });
  back(d, s);
  assert.equal(outcomes(d).length, 0);
  s.edit("a.ts", `${OLD}theta line\n`).answer();
  d.hook("Stop", s);
  assert.deepEqual(outcomes(d).map((r) => [r.kind, r.source.origin]), [["outcome.edit_reverted", "next edit"]]);
});

test("another branch is not a correction; later than half an hour is not sure; kept for half an hour is over", () => {
  const one = edited();
  git(one.d.project, "stash", "-q");
  git(one.d.project, "checkout", "-q", "-b", "other");
  back(one.d, one.s);
  assert.equal(outcomes(one.d).length, 0);
  const two = edited();
  put(two.d.project, { "a.ts": OLD });
  ago(two.d, 45);
  back(two.d, two.s);
  assert.deepEqual(outcomes(two.d).map((r) => [r.body.minutes, r.body.unsure]), [[45, true]]);
  const three = edited();
  assert.match(readFileSync(join(three.d.folder, "git-waiting.json"), "utf8"), /"lines":\["[0-9a-f]{12}"/);
  assert.doesNotMatch(three.d.kept(), /epsilon/);
  ago(three.d, 31);
  back(three.d, three.s);
  assert.equal(readFileSync(join(three.d.folder, "git-waiting.json"), "utf8"), "[]");
});

test("files outside the project, folders, links and very large files are not looked at", () => {
  const { d, s } = edited();
  const outside = tmp();
  put(outside, { "x.ts": "secret one\n" });
  s.prompt("and there").tool("Write", { file_path: join(outside, "x.ts") }, { type: "create", filePath: join(outside, "x.ts"), content: "outside line\n", structuredPatch: [] }).answer();
  d.hook("Stop", s);
  assert.equal((JSON.parse(readFileSync(join(d.folder, "git-waiting.json"), "utf8")) as unknown[]).length, 1);
  writeFileSync(join(d.project, "a.ts"), "x".repeat(2_000_001));
  back(d, s);
  assert.equal(outcomes(d).length, 0);
});

});

test("the past: a commit within half an hour, without the lines", () => {
  const at = (minutes: number): Date => new Date(Date.now() - 5 * 86_400_000 + minutes * 60_000);
  const d = new Desk({ "a.ts": OLD, "b.ts": OLD, "c.ts": OLD, "d.ts": OLD });
  const s = d.session(at(0)).prompt("add lines");
  for (const f of ["a.ts", "b.ts", "c.ts", "d.ts"]) s.edit(f, NEW);
  s.answer();
  // a: thrown away. b: kept. c: only a part is committed, the rest is still in the file. d: thrown away much later
  put(d.project, { "a.ts": `${OLD}mine\n`, "c.ts": `${OLD}mine\n` });
  commitAt(d.project, at(10));
  put(d.project, { "c.ts": NEW, "d.ts": OLD });
  commitAt(d.project, at(90));
  d.ok("on", "history");
  assert.match(d.ok("on", "git"), /git: 1 new event\./);
  assert.deepEqual(outcomes(d).map((r) => [r.kind, r.body.minutes, r.body.unsure, r.source.origin]), [["outcome.edit_reverted", 10, false, "commit"]]);
  d.ok("count");
  assert.equal(outcomes(d).length, 1);
});

test("the past: commits of others, and changes of branch, are no corrections", () => {
  const at = (minutes: number): Date => new Date(Date.now() - 5 * 86_400_000 + minutes * 60_000);
  const d = new Desk({ "a.ts": OLD });
  const theirs = join(tmp(), "clone");
  git(d.project, "clone", "-q", d.project, theirs);
  put(theirs, { "a.ts": "theirs\n" });
  commitAt(theirs, at(5));
  d.session(at(0)).prompt("add lines").edit("a.ts", NEW).answer();
  put(d.project, { "a.ts": OLD });
  git(d.project, "pull", "-q", theirs, "main");
  d.ok("on", "history");
  d.ok("on", "git");
  assert.deepEqual(outcomes(d), []);
});

test("git without git, and git alone: the command says so", () => {
  const d = new Desk({ "a.ts": OLD }, false);
  assert.match(d.ok("on", "git"), /finds nothing without `hooks` or `history`/);
  assert.match(d.ok("on", "history"), /this project is not in git/);
});

test("a hostile project: none of its programs runs, for the command and for the hooks", () => {
  const d = new Desk({ "a.ts": OLD });
  const mark = join(d.home, "ran");
  const bad = join(d.project, "bad.sh");
  writeFileSync(bad, `#!/bin/sh\necho "$0 $*" >> '${mark.replaceAll("\\", "/")}'\nexit 0\n`);
  chmodSync(bad, 0o755);
  const run = bad.replaceAll("\\", "/");
  for (const [k, v] of [["core.fsmonitor", run], ["core.pager", run], ["pager.log", run], ["diff.external", run], ["core.sshCommand", run], ["gpg.program", run], ["log.showSignature", "true"], ["filter.x.clean", run], ["filter.x.smudge", run], ["diff.x.textconv", run], ["diff.x.command", run], ["credential.helper", run], ["alias.log", `!${run}`], ["alias.cat-file", `!${run}`], ["alias.rev-parse", `!${run}`]] as const) git(d.project, "config", k, v);
  put(d.project, { ".gitattributes": "*.ts filter=x diff=x\n" });
  for (const h of ["post-checkout", "reference-transaction", "post-index-change", "pre-commit"]) put(d.project, { [`.git/hooks/${h}`]: `#!/bin/sh\n${run}\n` }), chmodSync(join(d.project, ".git/hooks", h), 0o755);
  // programs called git and node, in the places a project can fill
  const windows = process.platform === "win32";
  const places = [d.project, join(d.project, "node_modules/.bin"), join(tmp(), "node_modules/.bin")];
  for (const place of places) {
    mkdirSync(place, { recursive: true });
    for (const name of ["git", "node", "whoami", "icacls"]) windows ? (writeFileSync(join(place, `${name}.exe`), "not a program"), writeFileSync(join(place, `${name}.cmd`), `@echo ran>>"${mark}"\r\n`)) : (writeFileSync(join(place, name), `#!/bin/sh\necho planted ${name} >> '${mark}'\n`), chmodSync(join(place, name), 0o755));
  }
  const env = { PATH: [...places, ".", "", process.env.PATH].join(delimiter), GIT_EXTERNAL_DIFF: run, GIT_PAGER: run, GIT_SSH: run, GIT_DIR: join(d.project, "nowhere"), GIT_EXEC_PATH: d.project };
  const there = (args: string[]) => spawnSync(process.execPath, ["--no-warnings", join(import.meta.dirname, "cli.ts"), ...args], { cwd: d.project, env: { ...d.env, ...env }, encoding: "utf8" });
  const s = d.session(new Date(Date.now() - 600_000)).prompt("add lines").edit("a.ts", NEW).answer();
  for (const source of ["history", "hooks", "git"]) {
    const r = there(["on", source]);
    assert.equal(r.status, 0, r.stderr);
    assert.doesNotMatch(r.stdout, /could not be read|not found/);
  }
  assert.ok(!places.some((p) => d.config().git.startsWith(p)), d.config().git);
  s.now = Date.now();
  s.prompt("again").edit("b.ts", NEW).answer();
  const hook = (name: string) => spawnSync(process.execPath, ["--no-warnings", d.hookFile(), d.store], { cwd: d.project, env: { ...d.env, ...env }, input: d.payload(name, s), encoding: "utf8" });
  hook("Stop");
  assert.match(readFileSync(join(d.folder, "git-waiting.json"), "utf8"), /"branch":"refs\/heads\/main"/, "git was asked about this project, not about the one that the session names");
  put(d.project, { "b.ts": "mine\n" });
  hook("UserPromptSubmit");
  assert.equal(outcomes(d).filter((r) => r.kind === "outcome.edit_reverted").length, 1);
  assert.equal(there(["count"]).status, 0);
  assert.equal(existsSync(join(d.store, "last-failure.json")), false);
  assert.equal(existsSync(mark), false, existsSync(mark) ? readFileSync(mark, "utf8") : "");
});

test("a git that hangs costs its time once, then the session is left alone", { skip: process.platform === "win32" ? "uses a script as git" : false }, () => {
  const { d, s } = edited();
  const slow = join(tmp(), "git");
  writeFileSync(slow, "#!/bin/sh\nexec sleep 30\n");
  chmodSync(slow, 0o755);
  writeFileSync(join(d.store, "config.json"), JSON.stringify({ ...d.config(), git: slow }));
  put(d.project, { "a.ts": OLD });
  let from = performance.now();
  back(d, s);
  assert.ok(performance.now() - from < 4000);
  from = performance.now();
  back(d, s);
  assert.ok(performance.now() - from < 1000);
  assert.match(d.ok("status"), /Last failure: .*git took too long; the rest of that session was not recorded/);
});
