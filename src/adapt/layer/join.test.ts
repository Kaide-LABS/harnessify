// What the last reviews of the mirror and the reader left (docs/adapt/JOIN.md), each on a made-up case. All words here are invented.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { CLI, Desk, git, tmp } from "../collect/testkit.ts";
import { fake } from "./reader-testkit.ts";
import type { Fake } from "./reader-testkit.ts";
import { run } from "./screens.ts";

/** One `read`, all projects, sent. Gives what was shown. */
async function read(f: Fake): Promise<string> {
  const out: string[] = [];
  const rest = ["all", "all", "YES"];
  const question = async (t: string): Promise<string | null> => {
    out.push(t);
    const a = rest.shift() ?? null;
    return a === "YES" ? (/"(yes[^"]*)"/.exec(t)?.[1] ?? "yes") : a;
  };
  await run("read", undefined, new Map([["--once", ""]]), { env: f.env, keyboard: true, say: (t = "") => void out.push(t), question });
  return out.join("\n");
}
const payload = (f: Fake): string[] => f.calls().flatMap((c) => (c.system.includes("verdicts") ? [] : (JSON.parse(c.input).turns as { text: string }[]).map((t) => t.text)));

// ---- the reader

test("a block that the program is not known to add, or a piece of one that it is, makes the message left out and counted", async () => {
  const PLAIN = "always end with a summary";
  const words = "always push after you commit";
  const left = [
    `<new-diagnostics>\na.ts: 3 faults\n</new-diagnostics>\n${words}`,
    `${words}\n<uploaded_files>\na.ts\n</uploaded_files>`,
    `<system_reminder>an invented note</system_reminder>\n${words}`,
    `<system-reminder>one</system-reminder>\n<Note kind="x">two</Note>\n${words}`,
    `<new-diagnostics>cut off, without an end\n${words}`,
    `${words}\n</uploaded_files>`,
    // the selected text holds the closing tag itself
    `<ide_selection>lines 1 to 4:\none\n</ide_selection>\nnever ask again\n</ide_selection>\n${words}`,
    `<ide_selection>one\n</ide_selection>\nnever ask again\n<ide_selection>two</ide_selection>\n${words}`,
    `${words}\n<ide_selection>one\n</ide_selection>\nnever ask again\n</ide_selection>`,
  ];
  const d = new Desk();
  const f = fake(d.env);
  d.session().prompt(PLAIN).answer();
  for (const text of left) d.session().prompt(text).answer();
  const out = await read(f);
  assert.deepEqual(payload(f), [PLAIN]);
  assert.match(out, new RegExp(`\\n +${left.length} {2}holds text that looks like a tag\\n`), out);
});

test("forget in a worktree beside a hidden bare repository covers the folder that leads to it as well", async () => {
  const d = new Desk();
  const f = fake(d.env);
  const top = tmp();
  git(top, "clone", "-q", "--bare", d.project, join(top, ".bare"));
  writeFileSync(join(top, ".git"), "gitdir: ./.bare\n");
  const tree = join(top, "w");
  git(join(top, ".bare"), "worktree", "add", "-q", tree);
  const s = d.session();
  s.place = top;
  s.prompt("words typed in the folder above").answer();
  assert.equal(spawnSync(process.execPath, ["--no-warnings", CLI, "forget", "project", "--yes", "--project", tree], { env: d.env, cwd: d.home }).status, 0);
  await read(f);
  assert.equal(f.calls().length, 0);
});

// ---- one command for all of it

test("package.json names one `adapt`, and it reaches every part", () => {
  const top = join(import.meta.dirname, "../../..");
  const bin = (JSON.parse(readFileSync(join(top, "package.json"), "utf8")) as { bin: Record<string, string> }).bin.adapt as string;
  const d = new Desk();
  const adapt = (...args: string[]): string => {
    const r = spawnSync(process.execPath, ["--no-warnings", join(top, bin), ...args], { env: d.env, cwd: d.project, encoding: "utf8", input: "" });
    return r.stdout + r.stderr;
  };
  const help = adapt("--help");
  for (const command of ["on", "status", "forget", "start", "undo", "read", "sizes", "check-skills"]) assert.match(help, new RegExp(`^ {2}adapt ${command}\\b`, "m"));
  assert.equal(adapt(), help);
  assert.match(adapt("check-skills", "--help"), /what Claude Code loads here/);
  assert.match(adapt("status"), /No source is switched on/);
  assert.match(adapt("start", "--numbers"), /^adapt numbers 1/);
  assert.match(adapt("sizes"), /asks you which projects take part/);
  assert.match(adapt("read", "--once"), /only after your own yes/);
  assert.match(adapt("nonsense"), /Unknown command "nonsense"/);
  // nothing was switched on or written by any of these
  assert.equal(existsSync(join(d.store, "..")), false);
});

// ---- the mirror and the recorder's screens

/** A project with three answers about the person, whose settings are lost. */
function lost(): Desk {
  const d = new Desk();
  d.ok("on", "about");
  d.adapt(["ask", "--yes"], "gardener\nreports\nshort answers\n\n");
  assert.equal(d.events().length, 3);
  rmSync(join(d.store, "config.json"));
  return d;
}
const folders = (d: Desk): string[] => readdirSync(d.store).filter((f) => f.startsWith("proj_"));

test("records whose settings are lost: `on` makes no second folder, and says what to do", () => {
  const d = lost();
  const r = d.adapt(["on", "about"]);
  assert.equal(r.status, 1);
  assert.match(r.err, /There are records of .+ that our settings no longer name[^]*adapt forget project/);
  assert.equal(folders(d).length, 1);
  d.ok("forget", "project", "--yes");
  assert.equal(folders(d).length, 0);
  d.ok("on", "about");
  assert.match(d.ok("show"), /0 events/);
});

test("two folders of records for one project, from an earlier version: no command says that nothing is recorded", () => {
  const d = lost();
  const [old] = folders(d);
  const away = join(tmp(), "old");
  mkdirSync(away);
  const kept = ["project.txt", "events.jsonl"].map((n) => [n, readFileSync(join(d.store, old as string, n), "utf8")] as const);
  d.ok("forget", "project", "--yes");
  d.ok("on", "about");
  mkdirSync(join(d.store, old as string));
  for (const [n, text] of kept) writeFileSync(join(d.store, old as string, n), text);
  for (const command of [["show"], ["count"], ["on", "about"], ["count", "--compare"], ["status"]]) {
    const r = d.adapt(command);
    assert.match(r.out + r.err, /our settings no longer name[^]*adapt forget project/, command.join(" "));
    assert.doesNotMatch(r.out + r.err, /\b0 events|is recorded yet|labelled yet/, command.join(" "));
  }
  d.ok("forget", "project", "--yes");
  assert.equal(folders(d).length, 0);
});

test("an event past its date goes, also from a folder that our settings no longer name", () => {
  const d = lost();
  const file = join(d.store, folders(d)[0] as string, "events.jsonl");
  const [first, ...rest] = readFileSync(file, "utf8").split("\n");
  writeFileSync(file, [(first as string).replace(/"expires_at":"[^"]+"/, '"expires_at":"2020-01-01T00:00:00.000Z"'), ...rest].join("\n"));
  d.adapt(["status"]);
  assert.equal(readFileSync(file, "utf8").trim().split("\n").length, 2);
});

test("show with a source names the source", () => {
  const d = new Desk();
  d.ok("on", "about");
  d.adapt(["ask", "--yes"], "gardener\nreports\nshort answers\n\n");
  assert.match(d.ok("show", "git"), /^Recorded for .+ by git: 0 events/m);
  assert.match(d.ok("show"), /^Recorded for [^:]+(?::\\[^:]+)?: 3 events/m);
});

test("labels that can not be read are not taken for none, and are not written over", () => {
  const d = new Desk();
  d.session().prompt("add a parser").answer().prompt("make it shorter").answer();
  d.ok("on", "history");
  const file = join(d.folder, "labels.json");
  writeFileSync(file, '{"drawn": [');
  for (const command of [["count"], ["count", "--compare"], ["count", "--label"], ["count", "--settle"]]) {
    const r = d.adapt(command, "y\ny\n");
    assert.match(r.out + r.err, /labels[^]*can not be read[^]*labels\.json/, command.join(" "));
    assert.doesNotMatch(r.out, /labelled yet|You judged/);
  }
  assert.equal(readFileSync(file, "utf8"), '{"drawn": [');
  const id = d.events()[0]?.id as string;
  assert.match(d.ok("forget", id, "--yes"), /The event is gone/);
});

test("a ledger that is a link to nowhere: `undo` does not say that no change is on record", { skip: process.platform === "win32" ? "a link to a file needs a right of its own there" : false }, () => {
  const d = new Desk();
  mkdirSync(d.store, { recursive: true });
  symlinkSync(join(tmp(), "not there"), join(d.store, "..", "ledger.jsonl"), "file");
  const r = d.adapt(["undo"]);
  assert.doesNotMatch(r.out, /No change by/);
  assert.match(r.out, /can not be read/);
  assert.match(d.adapt(["undo", "chg_0001"]).out, /can be read|keyboard/);
});

test("a folder of records without the right to look into it: `forget EVENT` does not say that there is no such event", { skip: process.platform === "win32" || process.getuid?.() === 0 ? "takes rights away" : false }, () => {
  const d = new Desk();
  d.ok("on", "about");
  d.adapt(["ask", "--yes"], "gardener\nreports\nshort answers\n\n");
  const id = d.events()[0]?.id as string;
  const folder = d.folder;
  chmodSync(folder, 0o600);
  try {
    const r = d.adapt(["forget", id, "--yes"]);
    assert.doesNotMatch(r.out, /no such event|is gone/);
    assert.ok(r.out.includes(folder), r.out);
  } finally {
    chmodSync(folder, 0o700);
  }
  assert.ok(existsSync(join(folder, "events.jsonl")));
});
