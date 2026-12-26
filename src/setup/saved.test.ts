// The list of saved data: every file of ours is found and goes, and nothing else.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, lstatSync, readFileSync, readdirSync, readlinkSync, statSync, symlinkSync } from "node:fs";
import { dirname, join } from "node:path";
import { put, tmp } from "../limit/testkit.ts";
import { forget, indexFolder, keepCopy, saved } from "./saved.ts";
import { home } from "./testkit.ts";
import type { Home } from "./testkit.ts";

/** The variables of this home, in this process. */
function enter(h: Home): void {
  for (const name of ["HOME", "USERPROFILE", "XDG_CONFIG_HOME", "XDG_STATE_HOME"]) process.env[name] = h.env[name];
  delete process.env.ADAPT_HOME;
}
const UUID = "0b9f6c1e-1111-4222-8333-444455556666";
const HEX = "0123456789abcdef";
const OURS = [
  "config/hfy-limit/config.json", "config/hfy-limit/config.json.before-hfy-2026-12-26T09-54-39-348Z", "config/hfy-limit/config.json.77.tmp", "config/hfy-limit/lock", "config/hfy-limit/lock.break",
  "state/hfy-limit/errors.log", "state/hfy-limit/hfy-limit-told-a1-b2",
  ...["ledger.jsonl", "ledger.last", "errors.log", "lock", "lock.break", `ledger.last.${UUID}.tmp`, "tasks/s.1.json", "tasks/s.2.json.bad", `tasks/s.3.json.${UUID}.tmp`, `base/s.1/${HEX.repeat(4)}`].map((f) => `state/hfy-limit/${HEX}/${f}`),
  ...["", "-wal", "-shm", "-journal"].flatMap((end) => [`state/harnessify/index/${HEX}.db${end}`, `state/harnessify/index/${HEX}-14.db${end}`]),
  "state/hfy-job/history.jsonl", "state/harnessify/log/2026-12-26.jsonl", "state/harnessify/log/off",
  ...["layer.db", "layer.db-wal", "layer.db-shm", "layer.db.bad-1766750000000", "index.db", `on-${HEX}.json`, "runs/R0123456789ab.log", "runs/R0123456789ab.left/7.ended"].map((f) => `state/hfy/${HEX}/${f}`),
  ...["check-skills.json", "check-skills.json.damaged", "check-skills.json.77.tmp"].map((f) => `home/.adapt/${f}`),
];
const FOREIGN = [
  "config/hfy-limit/notes", "config/hfy-limit/config.json.mine", "state/hfy-limit/mine", `state/hfy-limit/${HEX}/mine`, `state/hfy-limit/${HEX}/tasks/mine`, `state/hfy-limit/${HEX}/base/s.9/mine`,
  "state/hfy-job/mine", "state/harnessify/mine", "state/harnessify/index/mine.db", "state/harnessify/log/mine", "state/hfy/mine", `state/hfy/${HEX}/mine`, `state/hfy/${HEX}/runs/mine`, "home/.adapt/mine",
];
const all = (paths: readonly string[]): Record<string, string> => Object.fromEntries(paths.map((p) => [p, "x"]));

test("every file of ours is listed and deleted; a foreign one beside each survives with its folder", () => {
  const h = home();
  enter(h);
  assert.deepEqual(saved(), []);
  put(h.dir, all([...OURS, ...FOREIGN, "config/other.txt"]));
  assert.equal(indexFolder(), join(h.dir, "state/harnessify/index"));
  const found = saved();
  assert.deepEqual(found.flatMap((s) => s.files).sort(), OURS.map((p) => join(h.dir, p)).sort());
  assert.deepEqual(found.flatMap((s) => s.theirs).sort(), FOREIGN.map((p) => join(h.dir, p.replace(/(base\/s\.9)\/mine$/, "$1/mine"))).sort());
  assert.deepEqual(forget(), []);
  for (const p of OURS) assert.ok(!existsSync(join(h.dir, p)), p);
  for (const p of [...FOREIGN, "config/other.txt"]) assert.ok(existsSync(join(h.dir, p)), p);
  assert.ok(!existsSync(join(h.dir, `state/hfy-limit/${HEX}/base/s.1`)));
});

test("folders of ours go when empty, the base folders never", () => {
  const h = home();
  enter(h);
  put(h.dir, all(OURS));
  assert.deepEqual(forget(), []);
  assert.deepEqual([readdirSync(join(h.dir, "config")), readdirSync(join(h.dir, "state")), readdirSync(join(h.dir, "home"))], [[], [], []]);
});

test("links stay and are never followed", { skip: process.platform === "win32" }, () => {
  const h = home();
  enter(h);
  const kept = tmp();
  put(kept, all(["config.json", "ledger.jsonl"]));
  put(h.dir, all(["config/hfy-limit/lock", "state/hfy-limit/errors.log"]));
  const links = ["config/hfy-limit/config.json", `state/hfy-limit/${HEX}`, "state/harnessify", "home/.adapt"].map((p) => join(h.dir, p));
  for (const link of links) symlinkSync(link.endsWith(".json") ? join(kept, "config.json") : kept, link);
  assert.deepEqual(saved().flatMap((s) => s.theirs).sort(), [...links].sort());
  assert.deepEqual(forget(), []);
  for (const link of links) assert.ok(lstatSync(link).isSymbolicLink(), link);
  assert.deepEqual(readdirSync(kept).sort(), ["config.json", "ledger.jsonl"]);
});

test("a folder that ADAPT_HOME names is not ours: only the record goes", () => {
  const h = home();
  enter(h);
  const own = tmp();
  process.env.ADAPT_HOME = own;
  put(own, all(["check-skills.json", "mine"]));
  assert.deepEqual(saved().map((s) => [s.files, s.folders, s.theirs]), [[[join(own, "check-skills.json")], [], []]]);
  forget();
  assert.deepEqual(readdirSync(own), ["mine"]);
});

test("keepCopy keeps the bytes and never overwrites; a relative XDG value is ignored", () => {
  const h = home();
  enter(h);
  const file = join(h.dir, "config.json");
  put(h.dir, { "config.json": "{\r\n }" });
  const now = Date.now;
  Date.now = () => Date.parse("2026-12-26T09:54:39.348Z");
  try {
    const [one, two] = [keepCopy(file), keepCopy(file)];
    assert.deepEqual([one, two], [`${file}.before-hfy-2026-12-26T09-54-39-348Z`, `${file}.before-hfy-2026-12-26T09-54-39-349Z`]);
    assert.equal(readFileSync(two, "utf8"), "{\r\n }");
    if (process.platform !== "win32") assert.equal(statSync(one).mode & 0o777, 0o600);
  } finally {
    Date.now = now;
  }
  assert.equal(dirname(indexFolder()), join(h.dir, "state", "harnessify"));
  process.env.XDG_STATE_HOME = "relative";
  assert.equal(indexFolder(), join(h.env.HOME as string, ".local/state/harnessify/index"));
});

test("the copy of a settings file that is a link lies beside the link, with the bytes behind it", { skip: process.platform === "win32" }, () => {
  const h = home();
  const [link, kept] = [join(h.dir, "config.json"), join(tmp(), "kept.json")];
  put(dirname(kept), { "kept.json": "old" });
  symlinkSync(kept, link);
  const copy = keepCopy(link);
  assert.deepEqual([dirname(copy), readFileSync(copy, "utf8"), lstatSync(copy).isFile(), readlinkSync(link)], [h.dir, "old", true, kept]);
});
