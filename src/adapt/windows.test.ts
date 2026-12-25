// On a real Windows computer: `\\localhost\C$\...` is a network place that is always there. Whatever asked for it would find the file, take its fingerprint and list the skill,
// so an answer "NOT CHECKED" shows that nobody asked. `network.test.ts` shows the same for every form of such a place, on every system.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { givenPiece } from "./inventory.ts";
import { renderShort } from "./output.ts";
import { lookForProgram, trustedPath } from "./scanner.ts";
import { SKILL, look, piece, put, temp, world } from "./testkit.ts";

const share = (path: string, computer = "localhost"): string => `\\\\${computer}\\${path[0] as string}$${path.slice(2)}`;
const windows = process.platform === "win32";
const reachable = windows && existsSync(share(temp()));
const skip = windows ? (reachable ? false : "this account may not open \\\\localhost\\C$") : "needs Windows";
const hook = (command: string): string => JSON.stringify({ hooks: { Stop: [{ hooks: [{ type: "command", command }] }] } });

test("windows: the network place that the other tests here need can be opened on GitHub's computer", { skip: !windows || process.env.GITHUB_ACTIONS === undefined }, () => assert.ok(reachable));

test("windows: a place on another computer that a project names is not asked for, by its name or through a link", { skip }, async () => {
  const w = world();
  const far = share(put(temp(), { "x.ps1": "echo 1\n", "more/.claude/skills/z/SKILL.md": SKILL, ".git-main/.git/worktrees/w/commondir": "../..\n" }));
  symlinkSync(far, join(put(w.places.project, {}), "tools"), "dir");
  symlinkSync(join(far, "x.ps1"), join(w.places.project, "one.ps1"), "file");
  const near = put(temp(), { "x.ps1": "echo 1\n" });
  // `localhost` in a file: address means "here, not on the network", so that one form needs the number
  const forms = [`${far}\\x.ps1`, `${far.replaceAll("\\", "/")}/x.ps1`, `\\\\?\\UNC\\${far.slice(2)}\\x.ps1`, `file:${far.replaceAll("\\", "/").replace("localhost", "127.0.0.1")}/x.ps1`, "tools\\x.ps1", "one.ps1"];
  for (const form of forms) {
    put(w.places.project, { ".claude/settings.json": hook(`powershell -File '${form}'`) });
    const run = piece(await look(w), "settings.json").runsByItself[0];
    assert.equal(run?.starts, undefined, form);
    assert.match(run?.unchecked?.join() ?? "", /on another computer, which was not contacted/, form);
  }
  put(w.places.project, { ".claude/settings.json": hook(`powershell -File '${near}\\x.ps1'`), ".claude/settings.local.json": JSON.stringify({ permissions: { additionalDirectories: [`${far}\\more`, "tools\\more"] } }) });
  const l = await look(w);
  assert.equal(piece(l, "settings.json").runsByItself[0]?.starts?.length, 1, "a file on this computer is still looked at");
  assert.ok(!l.pieces.some((p) => p.name === "z"));
  assert.match(renderShort(l), /NOT CHECKED and not contacted/);
});

test("windows: a home and a project on a network drive keep working", { skip }, async () => {
  const w = world();
  put(w.places.project, { ".claude/settings.json": hook(`powershell -File run.ps1; powershell -File '${share(w.places.project, "127.0.0.1")}\\run.ps1'`), "run.ps1": "echo 1\n" });
  put(w.places.home, { ".claude/skills/a/SKILL.md": SKILL });
  const l = await look({ ...w, places: { ...w.places, project: share(w.places.project), home: share(w.places.home) } });
  const run = piece(l, "settings.json").runsByItself[0];
  assert.equal(run?.starts?.length, 1);
  assert.equal(run?.unchecked?.length, 1, "the same folder under the name of a computer that the person did not choose");
  assert.equal(piece(l, "a").scope, "personal");
  assert.deepEqual(l.notices, []);
});

test("windows: a linked folder that the person names is not opened on another computer", { skip }, async () => {
  const w = world();
  const far = share(put(temp(), { "SKILL.md": SKILL }));
  mkdirSync(join(w.places.project, ".claude", "skills"), { recursive: true });
  const at = join(w.places.project, ".claude", "skills", "linked");
  symlinkSync(far, at, "dir");
  // had it asked, it would have found a skill
  for (const typed of [at, join(at, "SKILL.md")]) assert.match(String(givenPiece(typed, false)), /^NOT CHECKED: a link on the way there leads to /);
  await assert.rejects(look({ ...w, places: { ...w.places, project: at } }), /another computer/);
  assert.equal(typeof givenPiece(far, false), "object", "a computer in the typed text is the person's own choice");
  assert.ok(renderShort(await look(w)).includes(JSON.stringify(far).slice(1, -1)), "the short screen shows where the link leads");
});

test("windows: the short name of the project's folder on PATH does not start a planted program", { skip: windows ? false : "needs Windows" }, (t) => {
  const project = put(join(temp(), "LongNameOfAProject"), { "bin/skillspector.exe": "x" });
  const short = spawnSync("cmd", ["/d", "/c", `for %I in ("${project}") do @echo %~sI`], { encoding: "utf8", windowsVerbatimArguments: true }).stdout.trim();
  if (!short.includes("~")) return t.skip("this disk gives no short names");
  assert.deepEqual(trustedPath(`${short}\\bin`, [project]), []);
  assert.equal(lookForProgram([project], { PATH: `${short}\\bin` }, temp()).program, null);
});
