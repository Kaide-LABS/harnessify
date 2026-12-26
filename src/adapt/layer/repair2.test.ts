// The fault that the second review of phase 0 found, the sentences of the same kind, and the four points it left for later. Every text, name and value here is made up.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { commitAt, git, put, tmp } from "../collect/testkit.ts";
import { described, overrides } from "./hosts/claude-start.ts";
import { adaptHome, apply, ledger, plan, undo } from "./ledger.ts";
import { CLI, Home, SETTINGS } from "./testkit.ts";

const TOKEN = "made-up-token-qqq";
const posix = process.platform === "win32" ? "makes a file link or takes rights away" : false;
const saved = [{ name: "waters", tokens: 1, why: "made up" }];
/** What a person who only ran `adapt start` has: a change on record, with a copy of the settings file. */
function started(h = new Home(), project = h.project): Home {
  put(project, { [SETTINGS]: `{"env": {"MADE": "${TOKEN}"}}\n` });
  apply(adaptHome(h.env), plan(project, ["waters"]), saved, 1);
  return h;
}
/** `adapt` as a command, from a folder, with `--project` only if given. */
const adapt = (h: Home, args: string[], cwd = h.project, input = "") => {
  const r = spawnSync(process.execPath, ["--no-warnings", CLI, ...args], { encoding: "utf8", input, cwd, env: { ...process.env, ...h.env }, timeout: 60_000 });
  return { status: r.status, out: r.stdout + r.stderr };
};
const ledgerPath = (h: Home): string => join(h.env.ADAPT_HOME as string, "ledger.jsonl");
/** Never says that there is nothing; names the list, the folder and how to remove it. */
function tells(said: string, folder: string): void {
  assert.doesNotMatch(said, /Nothing (?:was found that )?is recorded|no source was ever|All records of .* are gone from Adapt's files\./, said);
  assert.ok(said.includes("ledger.jsonl") && said.includes(folder), said);
  assert.match(said, /`adapt forget everything`/);
}

test("forget project after only `adapt start`: the ledger names the project, and that is said", () => {
  const h = started();
  const r = adapt(h, ["forget", "project", "--yes"]);
  tells(r.out, h.project);
  assert.equal(ledger(adaptHome(h.env)).changes.length, 1);
});

test("the same from a subfolder, a link, a worktree, a folder that is gone and one that was renamed", () => {
  const h = started();
  const sub = join(h.project, "inner folder");
  mkdirSync(sub);
  tells(adapt(h, ["forget", "project"], sub).out, h.project);
  const link = join(h.root, "a link");
  symlinkSync(h.project, link, "junction");
  tells(adapt(h, ["forget", "project"], link).out, h.project);
  tells(adapt(h, ["forget", "project", "--project", join(link, "inner folder")], h.root).out, h.project);
  // a worktree: the change was made in one of the two, the question comes from the other
  commitAt(h.project, new Date());
  const tree = join(h.root, "a worktree");
  git(h.project, "worktree", "add", "-q", "--detach", tree);
  tells(adapt(h, ["forget", "project"], tree).out, h.project);
  const other = new Home();
  commitAt(other.project, new Date());
  const its = join(other.root, "its worktree");
  git(other.project, "worktree", "add", "-q", "--detach", its);
  started(other, its);
  tells(adapt(other, ["forget", "project"]).out, its);
  rmSync(its, { recursive: true });
  tells(adapt(other, ["forget", "project"]).out, its);
  tells(adapt(other, ["forget", "project", "--project", its]).out, its);
  // the folder is gone, or has a new name
  const moved = join(h.root, "new name");
  renameSync(h.project, moved);
  tells(adapt(h, ["forget", "project", "--project", h.project], h.root).out, h.project);
  tells(adapt(h, ["forget", "project"], moved).out, h.project);
});

test("another project's change does not count as this one's; with no change at all the old words stand", () => {
  const h = started();
  const other = join(h.root, "other project");
  mkdirSync(other);
  git(other, "init", "-q");
  const r = adapt(h, ["forget", "project"], other);
  assert.match(r.out, /Nothing was found that is recorded for/);
  assert.ok(!r.out.includes(h.project), r.out);
  assert.match(adapt(new Home(), ["forget", "project"]).out, /Nothing was found that is recorded for/);
});

test("forget project with sources on: from a subfolder, with damaged settings, and with the change made in a worktree", () => {
  const on = (): Home => {
    const h = new Home();
    assert.equal(adapt(h, ["on", "git"], h.project, "yes\n").status, 0);
    return h;
  };
  const h = on();
  commitAt(h.project, new Date());
  const tree = join(h.root, "a worktree");
  git(h.project, "worktree", "add", "-q", "--detach", tree);
  started(h, tree);
  const r = adapt(h, ["forget", "project", "--yes"]);
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /are gone from Adapt's files, but/);
  assert.ok(r.out.includes(tree), r.out);
  const damaged = on();
  started(damaged);
  writeFileSync(join(damaged.env.ADAPT_HOME as string, "collect", "config.json"), "{ not json");
  const sub = join(damaged.project, "inner");
  mkdirSync(sub);
  const d = adapt(damaged, ["forget", "project", "--yes"], sub);
  assert.equal(d.status, 0, d.out);
  assert.match(d.out, /are gone from Adapt's files, but/);
});

test("a ledger that can not be read in full is never taken for an empty one", () => {
  for (const spoil of [(f: string) => writeFileSync(f, `${readFileSync(f, "utf8").trim().slice(0, 60)}\n`), (f: string) => (rmSync(f), mkdirSync(f))]) {
    const h = started();
    spoil(ledgerPath(h));
    const r = adapt(h, ["forget", "project", "--yes"]);
    assert.doesNotMatch(r.out, /Nothing (?:was found that )?is recorded/, r.out);
    assert.match(r.out, /ledger\.jsonl[^]*may[^]*`adapt forget everything`/);
  }
  const h = started();
  writeFileSync(ledgerPath(h), "{ half a line\n");
  const u = adapt(h, ["undo"]);
  assert.doesNotMatch(u.out, /changed nothing/);
  assert.match(u.out, /damaged line/);
});

test("the other commands do not say that nothing is there, either", () => {
  const h = started();
  for (const args of [["show"], ["count"], ["off"], ["off", "git"], ["ask"]]) tells(adapt(h, args).out, h.project);
  const status = adapt(h, ["status"]).out;
  assert.ok(status.includes("ledger.jsonl") && status.includes(h.project), status);
  assert.doesNotMatch(status, /Everything lies in/);
  // switched on for another project: this one still has its change
  const elsewhere = join(h.root, "another");
  mkdirSync(elsewhere);
  git(elsewhere, "init", "-q");
  assert.equal(adapt(h, ["on", "git", "--project", elsewhere], h.root, "yes\n").status, 0);
  for (const args of [["show"], ["off"], ["forget", "project"]]) tells(adapt(h, args).out, h.project);
  // and one that is switched on, but holds no event yet
  assert.equal(adapt(h, ["on", "about"]).status, 0);
  assert.equal(adapt(h, ["off"]).status, 0);
  const own = new Home();
  assert.equal(adapt(own, ["on", "git"], own.project, "yes\n").status, 0);
  started(own);
  const shown = adapt(own, ["show"]).out;
  assert.ok(/ 0 events/.test(shown) && shown.includes("ledger.jsonl"), shown);
});

test("records that the settings no longer name are found, and removed", () => {
  const h = new Home();
  assert.equal(adapt(h, ["on", "about"]).status, 0);
  rmSync(join(h.env.ADAPT_HOME as string, "collect", "config.json"));
  const sub = join(h.project, "inner");
  mkdirSync(sub);
  assert.doesNotMatch(adapt(h, ["show"]).out, /ever switched on/);
  const r = adapt(h, ["forget", "project", "--yes"], sub);
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /are gone from Adapt's files/);
});

test("a record that can not be read is not shown as empty", () => {
  const h = new Home();
  assert.equal(adapt(h, ["on", "about"]).status, 0);
  const id = Object.keys(JSON.parse(readFileSync(join(h.env.ADAPT_HOME as string, "collect", "config.json"), "utf8")).projects)[0] as string;
  const events = join(h.env.ADAPT_HOME as string, "collect", id, "events.jsonl");
  rmSync(events, { force: true });
  mkdirSync(events);
  const r = adapt(h, ["status"]).out;
  assert.match(r, /the record can not be read/);
  assert.doesNotMatch(r, /\b0 events/);
});

test("forget everything with a ledger that can not be read says that undo ends and what stays", () => {
  const h = started();
  writeFileSync(ledgerPath(h), "{ half a line\n");
  const no = adapt(h, ["forget", "everything"], h.project, "no\n");
  assert.match(no.out, /can not be read[^]*undo[^]*settings\.local\.json/);
  const yes = adapt(h, ["forget", "everything"], h.project, "yes\n");
  assert.match(yes.out.split("Type yes:")[1] as string, /settings\.local\.json/);
  assert.ok(!existsSync(ledgerPath(h)));
});

test("forget everything with a ledger that is a link does not claim that everything is gone", { skip: posix }, () => {
  const h = started();
  const target = join(tmp(), "moved ledger.jsonl");
  renameSync(ledgerPath(h), target);
  symlinkSync(target, ledgerPath(h));
  const no = adapt(h, ["forget", "everything"], h.project, "no\n");
  assert.match(no.out, /is a link/);
  assert.match(no.out, /chg_0001/);
  const r = adapt(h, ["forget", "everything", "--yes"]);
  assert.doesNotMatch(r.out, /Everything is gone/);
  assert.ok(r.out.includes(target), r.out);
  assert.ok(!existsSync(ledgerPath(h)) && existsSync(target));
});

test("after the list was removed, `undo` does not say that nothing was changed", () => {
  const h = started();
  assert.equal(adapt(h, ["forget", "everything", "--yes"]).status, 0);
  assert.match(h.read() as string, /name-only/);
  const u = adapt(h, ["undo"]).out;
  assert.doesNotMatch(u, /changed nothing/);
  assert.match(u, /on record/);
});

test("undo does not say that all is as before when the folder is gone", async () => {
  const h = new Home();
  apply(adaptHome(h.env), plan(h.project, ["waters"]), saved, 1);
  const moved = join(h.root, "moved");
  renameSync(h.project, moved);
  assert.throws(() => undo(adaptHome(h.env), "chg_0001"), /not there/);
  assert.equal(ledger(adaptHome(h.env)).changes[0]?.ended, null);
  assert.match(readFileSync(join(moved, SETTINGS), "utf8"), /name-only/);
});

test("a setting of any shape under skillOverrides stops nothing", async () => {
  const h = new Home().used();
  put(h.project, { ".claude/settings.json": '{"skillOverrides": {"waters": {"toString": 1}, "prunes": [null]}}' });
  assert.equal(overrides(h.places).size, 2);
  const r = await h.adapt(["start", "--numbers"]);
  assert.equal(r.code, 0, r.out);
});

test("a header with a quoted key, a space before the colon or a key twice is not read shorter than it can be listed", () => {
  const at = tmp();
  const long = "Invented words about lanterns in a shed.";
  for (const header of [`"description": ${long}`, `'description': ${long}`, `description : ${long}`, `"description" :\n  ${long}`, `description: a\ndescription: ${long}`, `description: ${long}\ndescription: a`, `description: a\n"description": >-\n  ${long}`]) {
    writeFileSync(join(at, "SKILL.md"), `---\n${header}\n---\nB.\n`);
    assert.equal(described(join(at, "SKILL.md")), long.length, header);
  }
});

/** Runs `apply` then `undo` with every flush and rename written down. */
function traced(h: Home): string[] {
  const out = join(tmp(), "trace.json");
  const preload = join(tmp(), "trace.mjs");
  writeFileSync(preload, `import fs from "node:fs"; import { syncBuiltinESMExports } from "node:module"; import { basename } from "node:path";
const seen = [], open = new Map(), real = { ...fs };
const name = (p) => basename(String(p)).replace(/[0-9a-f]{8}-[0-9a-f-]{27}/, "ID");
fs.openSync = (p, ...a) => { const fd = real.openSync(p, ...a); open.set(fd, name(p)); return fd; };
fs.fsyncSync = (fd) => { real.fsyncSync(fd); seen.push("flush " + open.get(fd)); };
fs.renameSync = (a, b) => { real.renameSync(a, b); seen.push("rename " + name(a) + " " + name(b)); };
fs.rmSync = (p, o) => { real.rmSync(p, o); seen.push("remove " + name(p)); };
process.on("exit", () => real.writeFileSync(${JSON.stringify(out)}, JSON.stringify(seen)));
syncBuiltinESMExports();`);
  const script = join(tmp(), "run.mjs");
  const at = (file: string): string => JSON.stringify(pathToFileURL(join(import.meta.dirname, file)).href);
  writeFileSync(script, `import { apply, plan, undo } from ${at("ledger.ts")}; const home = ${JSON.stringify(h.env.ADAPT_HOME)};
apply(home, plan(${JSON.stringify(h.project)}, ["waters"]), [{ name: "waters", tokens: 1, why: "made up" }], 1); process.stdout.write("x"); undo(home, "chg_0001");`);
  const r = spawnSync(process.execPath, ["--no-warnings", "--import", pathToFileURL(preload).href, script], { encoding: "utf8", env: { ...process.env, ...h.env } });
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(readFileSync(out, "utf8")) as string[];
}

test("the ledger line, then the new file, reach the disk before the change counts as done", () => {
  const h = new Home();
  h.write("{}\n");
  const seen = traced(h);
  const from = (what: RegExp, start = 0): number => {
    const i = seen.findIndex((s, k) => k >= start && what.test(s));
    assert.ok(i >= 0, `${what} after ${start} in ${seen.join(" | ")}`);
    return i;
  };
  const line = from(/^flush ledger\.jsonl$/);
  const copy = from(/^flush adapt-settings-ID\.tmp$/, line);
  const named = from(/^rename adapt-settings-ID\.tmp settings\.local\.json$/, copy);
  // Windows gives no way to flush a folder
  if (process.platform !== "win32") from(/^flush \.claude$/, named);
  // undo: the old file first, then the line that says so
  const back = from(/^rename adapt-settings-ID\.tmp settings\.local\.json$/, named + 1);
  from(/^flush adapt-settings-ID\.tmp$/, named + 1);
  from(/^flush ledger\.jsonl$/, back);
});

test("a change whose file was written stays on record as written, whatever fails after that", { skip: posix }, () => {
  const h = new Home();
  h.write("{}\n");
  const preload = join(tmp(), "fail.mjs");
  writeFileSync(preload, `import fs from "node:fs"; import { syncBuiltinESMExports } from "node:module"; fs.chmodSync = ((real) => (p, m) => { if (String(p).endsWith("settings.local.json")) throw Object.assign(new Error("no"), { code: "EPERM" }); return real(p, m); })(fs.chmodSync); syncBuiltinESMExports();`);
  const script = join(tmp(), "run.mjs");
  writeFileSync(script, `import { apply, plan } from ${JSON.stringify(pathToFileURL(join(import.meta.dirname, "ledger.ts")).href)}; apply(${JSON.stringify(h.env.ADAPT_HOME)}, plan(${JSON.stringify(h.project)}, ["waters"]), [{ name: "waters", tokens: 1, why: "made up" }], 1);`);
  assert.notEqual(spawnSync(process.execPath, ["--no-warnings", "--import", pathToFileURL(preload).href, script], { encoding: "utf8" }).status, 0);
  assert.match(h.read() as string, /name-only/);
  assert.equal(ledger(adaptHome(h.env)).changes[0]?.ended, null);
});
