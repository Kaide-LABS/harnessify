// The record itself: who can read it, two at once, a kill, a full disk, other versions, forgetting.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { appendFileSync, chmodSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, truncateSync, utimesSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { Store } from "./store.ts";
import { Desk, print, put, tmp } from "./testkit.ts";

const windows = process.platform === "win32";
const root = process.getuid?.() === 0;

describe("the record", { concurrency: 4 }, () => {

test("only the owner can read it", () => {
  const d = new Desk();
  mkdirSync(join(d.home, "adapt/collect"), { recursive: true, mode: 0o777 });
  d.session().prompt("hi").answer();
  d.ok("on", "history");
  d.ok("on", "hooks");
  d.ok("on", "about");
  if (windows) {
    const out = spawnSync(join(process.env.SystemRoot as string, "System32/icacls.exe"), [join(d.folder, "record.jsonl")], { encoding: "utf8" }).stdout;
    const names = out.split("\r\n").filter((l) => /:\(/.test(l));
    assert.equal(names.length, 1, out);
    assert.match(out.toLowerCase(), new RegExp(`\\\\${(process.env.USERNAME as string).toLowerCase()}:`));
    return;
  }
  assert.equal(statSync(d.store).mode & 0o777, 0o700);
  for (const f of readdirSync(d.store, { recursive: true, withFileTypes: true })) assert.equal(statSync(join(f.parentPath, f.name)).mode & 0o077, 0, f.name);
});

test("two sessions at once: nothing is lost, doubled or mixed up", async () => {
  const d = new Desk();
  d.ok("on", "hooks");
  const all = [d.session(new Date()), d.session(new Date()), d.session(new Date())];
  await Promise.all(all.map((s) => d.later("SessionStart", s, { source: "startup" })));
  for (let i = 0; i < 4; i++) {
    all.forEach((s, n) => s.prompt(`prompt ${i} of ${n}`).answer());
    assert.deepEqual(await Promise.all(all.flatMap((s) => [d.later("Stop", s), d.later("UserPromptSubmit", s)])), [0, 0, 0, 0, 0, 0]);
  }
  d.ok("count"); // whatever a hook left to the next one is read here
  assert.equal(d.events().length, 24);
  assert.equal(new Set(d.events().map((r) => r.text).filter((t) => t !== null)).size, 12);
});

test("a hook killed at any moment: the record stays readable, and the next one catches up", async () => {
  const d = new Desk();
  d.ok("on", "hooks");
  const s = d.session(new Date());
  d.hook("SessionStart", s, { source: "startup" });
  await Promise.all(Array.from({ length: 12 }, async (_, i) => {
    s.prompt(`prompt ${i}`).answer();
    spawnSync(process.execPath, ["--no-warnings", d.hookFile(), d.store], { input: d.payload("Stop", s), env: d.env, timeout: 25 + 8 * i, killSignal: "SIGKILL" });
  }));
  assert.match(d.ok("count"), /12 answers/);
  // a kill in the middle of an append leaves half a line (it is cut where a page of the file ends)
  assert.equal(new Set(d.events({ cut: true }).map((r) => r.id)).size, 24);
});

test("half a line, left by a kill or a full disk, spoils only itself", () => {
  const d = new Desk();
  const s = d.session().prompt("one").answer();
  d.ok("on", "history");
  const file = join(d.folder, "record.jsonl");
  truncateSync(file, statSync(file).size - 40);
  s.prompt("two").answer();
  const out = d.ok("count");
  assert.match(out, /Not counted: 1 damaged line/);
  assert.match(out, /4 new events/); // the damaged one comes again
  assert.match(d.ok("status"), / 5 events[^]*1 damaged line, not read/);
});

test("a folder that can not be written, or a record in the way: the hook says nothing, ends with 0, and the session goes on", { skip: windows || root ? "needs an ordinary user on Linux" : false }, () => {
  const d = new Desk();
  d.ok("on", "hooks");
  const s = d.session().prompt("x").answer();
  chmodSync(d.store, 0o500);
  assert.deepEqual(d.hook("SessionStart", s, { source: "startup" }), { status: 0, out: "", err: "" });
  chmodSync(d.store, 0o700);
});

test("the record can not be written: silence, one note, and rest for the session", () => {
  const d = new Desk();
  d.ok("on", "hooks");
  const s = d.session(new Date());
  mkdirSync(join(d.folder, "record.jsonl"), { recursive: true });
  s.prompt("x").answer();
  assert.deepEqual(d.hook("SessionStart", s, { source: "startup" }), { status: 0, out: "", err: "" });
  assert.equal(d.config().v, 2);
  const rest = readdirSync(d.store).filter((f) => f.startsWith("rest-"));
  assert.equal(rest.length, 1);
  rmSync(join(d.folder, "record.jsonl"), { recursive: true });
  assert.match(d.ok("status"), /Last failure: .* at SessionStart: E\w+; the rest of that session was not recorded/);
  d.hook("Stop", s);
  assert.equal(d.events().length, 0, "it rests");
  d.hook("SessionEnd", s);
  assert.equal(readdirSync(d.store).filter((f) => f.startsWith("rest-")).length, 0);
});

test("a session number that is words does not become the name of a file", () => {
  const d = new Desk();
  d.ok("on", "hooks");
  mkdirSync(join(d.folder, "record.jsonl"), { recursive: true });
  d.hook("SessionStart", d.session(new Date()).prompt("x").answer(), { session_id: "PLANTED-words" });
  const rest = readdirSync(d.store).filter((f) => f.startsWith("rest-"));
  assert.equal(rest.length, 1);
  assert.match(rest[0] as string, /^rest-[0-9a-f]{32}$/);
});

test("a disk that is really full", { skip: windows || !root ? "needs root on Linux" : false }, () => {
  const d = new Desk();
  const small = tmp();
  const env = { ADAPT_HOME: small };
  assert.equal(spawnSync("mount", ["-t", "tmpfs", "-o", "size=200k", "tmpfs", small]).status, 0);
  try {
    d.env.ADAPT_HOME = small;
    assert.equal(d.adapt(["on", "hooks"], "", env).status, 0);
    const home = join(small, "collect");
    const s = d.session(new Date());
    const hook = (name: string, more = {}): unknown => (({ status, stdout, stderr }) => ({ status, stdout, stderr }))(spawnSync(process.execPath, ["--no-warnings", d.hookFile(), home], { input: d.payload(name, s, more), env: d.env, encoding: "utf8" }));
    const quiet = { status: 0, stdout: "", stderr: "" };
    assert.deepEqual(hook("SessionStart", { source: "startup" }), quiet);
    put(small, { filler: "" });
    try {
      for (;;) appendFileSync(join(small, "filler"), "x".repeat(1000));
    } catch (e) {
      assert.equal((e as NodeJS.ErrnoException).code, "ENOSPC");
    }
    for (let i = 0; i < 40; i++) s.prompt(`prompt ${i}`).answer();
    assert.deepEqual(hook("Stop"), quiet);
    assert.notEqual(d.adapt(["on", "about"]).status, 0);
    assert.match(d.adapt(["off"]).out, /could not be written, so the connection to Claude Code was taken out|Off for/);
    assert.equal(existsSync(join(d.claude, "skills/harnessify-adapt")), false);
    rmSync(join(small, "filler"));
    assert.ok(!d.adapt(["status"]).out.includes("settings file is damaged"));
  } finally {
    spawnSync("umount", ["-l", small]);
  }
});

test("lines of other versions are kept, named, and not read", () => {
  const d = new Desk();
  d.session().prompt("hi").answer();
  d.ok("on", "history");
  const file = join(d.folder, "record.jsonl");
  const [first] = readFileSync(file, "utf8").split("\n") as [string];
  const other = { ...JSON.parse(first), id: "sig_00000000000000000000", secret_of_tomorrow: true };
  appendFileSync(file, `${JSON.stringify({ ...other, v: 4 })}\n${JSON.stringify({ ...other, v: 0 })}\n${JSON.stringify({ ...other, v: 3, kind: "dream.of_tomorrow" })}\n`);
  assert.match(d.ok("status"), /2 events[^]*3 lines of another version, kept but not read/);
  assert.match(d.ok("show"), /Not shown: 3 lines of another version/);
  assert.match(d.ok("count"), /1 answer to/);
  d.ok("forget", d.events()[0]?.id as string);
  assert.equal(readFileSync(file, "utf8").split("secret_of_tomorrow").length - 1, 3);
});

test("what is past its time is taken out, of every version", () => {
  const d = new Desk();
  d.session().prompt("hi").answer();
  d.session(new Date(Date.now() - 95 * 86_400_000)).prompt("too old").answer();
  d.ok("on", "history");
  assert.equal(d.events().length, 2);
  const file = join(d.folder, "record.jsonl");
  appendFileSync(file, `${JSON.stringify({ v: 9, id: "x", kind: "y", at: "z", expires_at: "2020-01-01T00:00:00Z" })}\n`);
  d.ok("count");
  assert.equal(d.events().length, 2);
});

test("forget one event: gone from every file, and it does not come back", () => {
  const d = new Desk();
  d.session().prompt("first tulip").answer().prompt("second rose").answer();
  d.ok("on", "history");
  d.ok("on", "about");
  d.adapt(["ask", "--yes"], "2\n\n1 7\n");
  d.adapt(["count", "--label"], "y\n");
  const id = (text: string): string => d.events().find((r) => r.text === text)?.id as string;
  for (const text of ["second rose", "no comments in the code unless asked", "first tulip"]) {
    const gone = id(text);
    assert.match(d.ok("forget", gone), /is gone from Adapt's files\. If it came from a session file/);
    assert.ok(!d.kept().includes(text) && !d.events().some((r) => r.id === gone), text);
  }
  d.ok("count");
  rmSync(join(d.folder, "history-read.json"));
  d.ok("count");
  assert.deepEqual(d.events().map((r) => r.text).filter((t) => t !== null), ["designer", "short answers"]);
  assert.match(d.ok("forget", "sig_00000000000000000000"), /no such event in any record on this computer\. Nothing was removed/);
  assert.equal(d.adapt(["forget", "sig_"]).status, 1);
});

test("forget a project, and everything: only what is ours", () => {
  const d = new Desk();
  d.session().prompt("tulip").answer();
  put(d.claude, { "settings.json": "{ // mine\n", "skills/other/SKILL.md": "mine" });
  const before = { ...print(d.claude), ...print(d.project) };
  d.ok("on", "history");
  d.ok("on", "hooks");
  const folder = d.folder;
  assert.equal(d.adapt(["forget", "project"], "no\n").status, 1);
  assert.ok(existsSync(folder));
  assert.match(d.adapt(["forget", "project"], "yes\n").out, /are gone from Adapt's files/);
  assert.equal(existsSync(folder), false);
  assert.ok(!d.kept().includes(d.project));
  assert.deepEqual({ ...print(d.claude), ...print(d.project) }, before);
  d.ok("on", "hooks");
  put(d.store, { "notes-of-mine.txt": "mine" });
  assert.match(d.ok("forget", "everything", "--yes"), /Left alone, because it did not come from this tool: .*notes-of-mine/);
  assert.deepEqual(readdirSync(d.store), ["notes-of-mine.txt"]);
  rmSync(join(d.store, "notes-of-mine.txt"));
  d.ok("on", "hooks");
  d.ok("forget", "everything", "--yes");
  assert.equal(existsSync(d.store), false);
  assert.deepEqual({ ...print(d.claude), ...print(d.project) }, before);
});

test("settings that are damaged or newer: off and forget still work", () => {
  for (const text of ["{ half", '{"v":3}', "null"]) {
    const d = new Desk();
    d.ok("on", "hooks");
    writeFileSync(join(d.store, "config.json"), text);
    assert.match(d.ok("status"), /settings can not be read[^]*nothing is recorded[^]*`adapt off` takes it out/);
    assert.equal(d.adapt(["on", "history"]).status, 1);
    assert.match(d.ok("off"), /taken out for all projects/);
    assert.equal(existsSync(join(d.claude, "skills/harnessify-adapt")), false);
    d.ok("forget", "everything", "--yes");
    assert.equal(existsSync(d.store), false);
  }
});

test("a lock is waited for, taken from the dead at once, from the silent after a minute, and never held after", async () => {
  const s = new Store(tmp());
  const lock = join(s.home, "a.lock");
  assert.equal(s.alone("a", 0, () => s.alone("a", 50, () => 1)), null, "the living are respected");
  assert.equal(s.alone("a", 0, () => 2), 2);
  assert.throws(() => s.alone("a", 0, () => { throw new Error("x"); }));
  assert.deepEqual(readdirSync(s.home), []);
  assert.equal(s.alone("a", 0, () => {
    const old = new Date(Date.now() - 61_000);
    utimesSync(lock, old, old);
    s.still("a");
    assert.equal(s.alone("a", 50, () => 3), null, "it said that it is still there");
    utimesSync(lock, old, old);
    return s.alone("a", 200, () => 4);
  }), 4);
  const dead = spawnSync(process.execPath, ["-e", ""]).pid;
  const mark = s.alone("a", 0, () => readdirSync(lock)[0]) as string;
  const from = Date.now();
  for (const [name, wait, got] of [[`${dead}${mark.slice(mark.indexOf("-"))}`, 0, 5], [`${dead}-00000000-00000000`, 50, null]] as const) {
    mkdirSync(lock);
    writeFileSync(join(lock, name), "");
    assert.equal(s.alone("a", wait, () => 5), got, "of another computer nobody knows who lives there");
  }
  assert.ok(Date.now() - from < 1000);
  rmSync(lock, { recursive: true });
  mkdirSync(lock); // just being given back
  assert.equal(s.alone("a", 0, () => 6), 6);
  assert.equal(s.alone("a", 0, () => (rmSync(lock, { recursive: true }), 7)), 7, "taken away in the middle");
  assert.deepEqual(readdirSync(s.home), []);
});

});
