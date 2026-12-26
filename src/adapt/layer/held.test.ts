// Every command of `adapt --help`, in every state of what can be held, and each sentence that says something is empty, gone, not recorded or not switched on is checked against the
// files. The check reads the files itself: it does not ask the code that it checks. Every text and name here is made up.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { dirname, join, sep } from "node:path";
import { full, Store, WHERE } from "../collect/store.ts";
import { git, put } from "../collect/testkit.ts";
import { adaptHome, apply, plan, undo } from "./ledger.ts";
import { CLI, Home, SETTINGS } from "./testkit.ts";

const posix = process.platform === "win32" || process.getuid?.() === 0 ? "takes rights away or makes a link loop" : false;
const PROJ = "proj_000000000001";
const EVENT = "sig_aaaaaaaaaaaaaaaaaaaa";
const saved = [{ name: "waters", tokens: 1, why: "made up" }];

interface World {
  h: Home;
  /** The folder the commands are run from. */
  here: string;
  /** The folder that was changed or recorded. */
  other: string;
  /** Gives rights back, so that the folder can be thrown away. */
  restore: (() => void)[];
}
type Place = "here" | "elsewhere" | "gone" | "below";
function world(place: Place): World {
  const h = new Home(true, {});
  const here = full(h.project);
  let other = here;
  if (place !== "here") {
    other = join(place === "below" ? here : join(full(h.root), "far"), "other project");
    mkdirSync(other, { recursive: true });
    if (place !== "below") git(other, "init", "-q"), put(other, { ".git/info/exclude": `**/${SETTINGS.replaceAll("\\", "/")}\n` });
    else git(here, "config", "core.excludesFile", join(h.root, "none")), put(here, { ".git/info/exclude": `**/${SETTINGS.replaceAll("\\", "/")}\n` });
  }
  return { h, here, other, restore: [] };
}
const home = (w: World): string => adaptHome(w.h.env);
const collect = (w: World): string => join(home(w), "collect");
const changed = (w: World): void => {
  put(w.other, { [SETTINGS]: '{"env": {"MADE": "made-up-token-qqq"}}\n' });
  apply(home(w), plan(w.other, ["waters"]), saved, 1);
};
function recorded(w: World, on = true, events = 0): void {
  const store = new Store(collect(w));
  mkdirSync(store.dir(PROJ), { recursive: true });
  const grant = { grant: "g_000000000001", since: new Date().toISOString() };
  store.saveConfig({ v: 1, person: "p_000000000001", key: "k".repeat(30), git: null, claude: w.h.claude, projects: { [PROJ]: { path: w.other, on: on ? { about: grant } : {} } } });
  writeFileSync(join(store.dir(PROJ), WHERE), w.other);
  const now = new Date().toISOString();
  const event = { v: 1, id: EVENT, kind: "statement.wish", at: now, recorded_at: now, expires_at: "2999-01-01T00:00:00.000Z", author: "person", text: "an invented wish", body: {}, source: { adapter: "about" }, subject: {} };
  if (events > 0) writeFileSync(store.events(PROJ), `${JSON.stringify(event)}\n`);
}
const gone = (w: World): void => rmSync(w.other, { recursive: true, force: true });
const asFolder = (file: string): void => (rmSync(file, { force: true }), void mkdirSync(file, { recursive: true }));
const locked = (w: World, path: string): void => {
  const mode = statSync(path).mode;
  chmodSync(path, 0);
  w.restore.push(() => chmodSync(path, mode));
};

const STATES: [string, () => World, (string | false)?][] = [];
const state = (name: string, place: Place, make: (w: World) => void, skip: string | false = false): void =>
  void STATES.push([name, () => { const w = world(place); make(w); if (place === "gone") gone(w); return w; }, skip]);
state("nothing", "here", () => {});
for (const place of ["here", "elsewhere", "gone", "below"] as const) {
  state(`only a ledger, ${place}`, place, changed);
  state(`only a record, ${place}`, place, (w) => recorded(w));
  state(`ledger and record, ${place}`, place, (w) => (changed(w), recorded(w, false, 1)));
}
state("a record with an event, switched off", "here", (w) => recorded(w, false, 1));
state("a change that was undone", "elsewhere", (w) => (changed(w), void undo(home(w), "chg_0001")));
state("records and no settings", "here", (w) => (recorded(w), rmSync(join(collect(w), "config.json"))));
state("damaged ledger", "elsewhere", (w) => (changed(w), writeFileSync(join(home(w), "ledger.jsonl"), "{ half a line\n")));
state("damaged settings", "here", (w) => (recorded(w), writeFileSync(join(collect(w), "config.json"), "{ not json")));
state("damaged settings, elsewhere", "elsewhere", (w) => (changed(w), recorded(w), writeFileSync(join(collect(w), "config.json"), "{ not json")));
state("damaged settings, gone", "gone", (w) => (recorded(w), writeFileSync(join(collect(w), "config.json"), "{ not json")));
state("the ledger is a folder", "elsewhere", (w) => (changed(w), asFolder(join(home(w), "ledger.jsonl"))));
state("the record is a folder", "here", (w) => (recorded(w), asFolder(new Store(collect(w)).events(PROJ))));
state("the ledger may not be read", "elsewhere", (w) => (changed(w), locked(w, join(home(w), "ledger.jsonl"))), posix);
state("the folder of the records may not be read", "here", (w) => (recorded(w, true, 1), locked(w, new Store(collect(w)).dir(PROJ))), posix);
state("our own folder may not be read", "here", (w) => (recorded(w, true, 1), locked(w, collect(w))), posix);
state("the changed folder can not be looked at", "elsewhere", (w) => (changed(w), recorded(w), locked(w, dirname(w.other))), posix);
state("the changed folder is a link loop", "elsewhere", (w) => (changed(w), rmSync(dirname(w.other), { recursive: true }), symlinkSync(dirname(w.other), dirname(w.other))), posix);

/** What the commands of the help are run with. One that is new and not named here is run as it is. */
const WORDS: Record<string, string[][]> = {
  on: [["on"], ["on", "about"]],
  off: [["off"], ["off", "about"], ["off", "git"]],
  show: [["show"], ["show", "about"], ["show", EVENT]],
  count: [["count"], ["count", "--aa"], ["count", "--list"], ["count", "--settle"], ["count", "--label"], ["count", "--compare"]],
  forget: [["forget", EVENT, "--yes"], ["forget", "project", "--yes"], ["forget", "everything", "--yes"]],
  start: [["start"], ["start", "--numbers"]],
  undo: [["undo"], ["undo", "chg_0001"], ["undo", "chg_0099"]],
};
const HELP = spawnSync(process.execPath, ["--no-warnings", CLI, "--help"], { encoding: "utf8" }).stdout;
const COMMANDS = [...new Set([...HELP.matchAll(/^ {2}adapt (\w+)(?![\w-])/gm)].map((m) => m[1] as string))];

test("the command table names every command that the program knows", () => {
  const source = readFileSync(CLI, "utf8");
  const known = [...source.matchAll(/(?:command|argv\[0\]) === "(\w+)"/g)].map((m) => m[1] as string);
  assert.ok(COMMANDS.length >= 9, HELP);
  assert.deepEqual(known.filter((c) => !COMMANDS.includes(c)), []);
});

/** What is true in the files, for one folder or with null for the whole computer. */
function truth(w: World, folder: string | null) {
  const related = (p: string): boolean => folder === null || p === folder || p.startsWith(folder + sep) || folder.startsWith(p + sep);
  let unsure = false;
  const tried = <T>(work: () => T, otherwise: T): T => {
    try {
      return work();
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "ENOENT") unsure = true;
      return otherwise;
    }
  };
  const there = (p: string): boolean => tried(() => statSync(p).isDirectory(), false);
  const config = tried(() => (JSON.parse(readFileSync(join(collect(w), "config.json"), "utf8")) as { projects: Record<string, { path: string; on: object }> }).projects, {});
  // settings are not records: that they can not be read is asked about where a sentence speaks of what is on
  const settingsUnknown = unsure;
  unsure = false;
  let hasEvent = false;
  const records = tried(() => readdirSync(collect(w)), [] as string[])
    .filter((id) => /^proj_[0-9a-f]{12}$/.test(id))
    .map((id) => {
      const dir = join(collect(w), id);
      const path = config[id]?.path ?? tried(() => readFileSync(join(dir, WHERE), "utf8"), "");
      tried(() => readdirSync(dir), []);
      const events = tried(() => readFileSync(join(dir, "events.jsonl"), "utf8").split("\n").filter((l) => l !== "").length, 0);
      hasEvent ||= tried(() => readFileSync(join(dir, "events.jsonl"), "utf8").includes(EVENT), false);
      return { path, events };
    });
  const recordsUnsure = unsure;
  const lines = tried(() => readFileSync(join(home(w), "ledger.jsonl"), "utf8").split("\n").filter((l) => l !== ""), [] as string[]);
  const changes = lines.flatMap((l) => tried(() => [(JSON.parse(l) as { project?: string }).project], []) ?? []).filter((p): p is string => p !== undefined);
  const ledgerUnsure = lines.some((l) => !l.startsWith("{") || !l.endsWith("}")) || (existsSync(join(home(w), "ledger.jsonl")) && tried(() => (readFileSync(join(home(w), "ledger.jsonl")), false), true));
  // what is at a folder that is not there can be this one's under an old name
  const can = (p: string): boolean => p === "" || related(p) || !there(p);
  const held = records.some((r) => can(r.path)) || changes.some(can);
  const on = Object.values(config).filter((p) => Object.keys(p.on).length > 0);
  const mine = records.filter((r) => folder !== null && r.path === folder);
  return {
    held: held || unsure,
    changes: changes.length > 0 || ledgerUnsure,
    hasEvent,
    recordsUnsure,
    records: mine.length,
    events: mine.reduce((n, r) => n + r.events, 0),
    on: on.some((p) => folder === null || p.path === folder),
    sources: on.flatMap((p) => (p.path === folder ? Object.keys(p.on) : [])),
    settingsUnknown,
    unsure,
  };
}

/** A sentence of this kind; which folder it speaks about (undefined: the computer); and what has to be true. */
type Claim = [RegExp, (w: World, folder: string, m: RegExpExecArray) => boolean];
const computer = (w: World) => truth(w, null);
const off = (w: World, folder: string | null): boolean => !truth(w, folder).on && !truth(w, folder).settingsUnknown;
const empty = (w: World, folder: string): boolean => truth(w, folder).events === 0 && !truth(w, folder).unsure;
/** Really not there; a folder that may not be looked at is something else. */
const absent = (p: string): boolean => {
  try {
    return !statSync(p).isDirectory();
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === "ENOENT";
  }
};
const CLAIMS: Claim[] = [
  [/These folders are not there any more, but have records\./g, (w) => absent(w.other)],
  [/this folder is not there any more/g, (w) => absent(w.other)],
  [/Nothing is recorded: no source is switched on, on this computer\./g, (w) => !computer(w).held && off(w, null)],
  [/(?<!Nothing is recorded: )[Nn]o source is switched on, on this computer\.|and no source is switched on\./g, (w) => off(w, null)],
  [/(?:Nothing|Nothing was found that) is recorded for (.+?)\.$/gm, (w, f) => !truth(w, f).held],
  [/No source is switched on for (.+?)\. No event can be shown for it\./g, (w, f) => off(w, f)],
  [/All records of (.+?) are gone from our files(, but)?/g, (w, f, m) => (m[2] === undefined ? !truth(w, f).held : truth(w, f).records === 0)],
  [/Everything( but for what is named here,|, but for what is named here,)? is gone from our files on this computer/g, (w, _f, m) => (m[1] === undefined ? !computer(w).held : true)],
  [/No change by `adapt start` is on record on this computer\./g, (w) => !computer(w).changes],
  [/No change can be listed\./g, (w) => computer(w).unsure],
  [/There is no such change on record on this computer(?: that can be read)?\./g, () => true],
  [/The recorder had no records of it\./g, (w, f) => truth(w, f).records === 0],
  [/Nothing was on for (.+?)\.$/gm, (w, f) => off(w, f)],
  [/(?:\w+) was not on for (.+?)\.$/gm, (w, f, m) => !truth(w, f).sources.includes(m[0].split(" ")[0] as string)],
  [/There are records of (.+?) that our settings no longer name:/g, (w, f) => truth(w, f).records > 0 && !existsSync(join(collect(w), "config.json"))],
  [/No event is shown for (.+?), but:/g, (w, f) => empty(w, f)],
  [/Recorded for (.+?)(?: by \w+)?: 0 events/g, (w, f) => empty(w, f)],
  [/No answer of Claude to a prompt of yours is recorded yet for (.+?), so there is nothing to count\./g, (w, f) => !truth(w, f).unsure],
  [/There is no prompt yet for (.+?) that follows an answer\./g, (w, f) => !truth(w, f).unsure],
  [/Nothing is labelled yet for (.+?):/g, (w, f) => !truth(w, f).unsure],
  [/There is no such event for (.+?)\.$/gm, (w, f) => !truth(w, f).unsure],
  [/There is no such event in any record on this computer\./g, (w) => !computer(w).hasEvent && !computer(w).recordsUnsure],
  [/The event is gone from our files\./g, (w) => !computer(w).hasEvent && !computer(w).recordsUnsure],
  [/First switch the source on for (.+?): adapt on about/g, (w, f) => !truth(w, f).on],
];
/** Sentences with such a word that say nothing about what is held: what a command did not do, and what it can not see or find elsewhere. */
const OTHER = [
  /Our settings can not be read \(.+?\)\. While that is so, nothing is recorded anew by any source, on this computer\./g,
  /No event can be shown for it\./g,
  /It did not work \((?:EISDIR|EACCES)\)\. .*? adapt undo lists what was changed\./g,
  /Nothing was (?:changed|removed|read|written)/g,
  /The event was not found in the records that could be read on this computer\./g,
  /Whether a source is switched on (?:for .+?|on this computer) can not be seen\./g,
  /so it is not known what they hold/g,
  /can not be (?:looked at|read|matched|listed|seen|removed|switched)[^.\n]*/g,
  /What a request begins with: not measured\. No session of this project with an answer is on record that says it/g,
  /a first message with a picture does not say it/g,
  /no session has been recorded live yet; if you have worked here since, it does not work/g,
  /git was not found outside the project\./g,
  /There is nothing to take away\./g,
  /0 skills are listed/g,
  /\(not the folder you are in\)/g,
  /not (?:seen|shown|counted)/gi,
  /This can not be undone\./g,
  /Claude Code's own session files were not touched\./g,
  /If it was renamed: `adapt off --project ".+?"`, or `forget project` with the same; then switch on at the new place/g,
  /Off for .+?: [\w, ]+\. What was recorded is still there; `adapt forget project` removes it\./g,
  /It did not work: our settings file is damaged or was written by a newer version\./g,
  /Our settings could not be read \(.+?\), so the connection to Claude Code was taken out for all projects\./g,
  /The list of changes could not be read in full: what else .*? could not be looked for\./g,
  /\d+ damaged lines? in the ledger, not read\./g,
  /needs you at the keyboard, in a terminal of your own and not inside Claude Code\./g,
  /adapt numbers 1 \(no names in here\)/g,
  /skills listed: 0; called in 30 days: 0; .*not switchable\): 0/g,
  /the session files do not let it be measured/g,
  /Off again: adapt off \w+/g,
  /If it came from a session file of Claude Code, it is still there: we do not change those\./g,
  /What chg_\d+ set stays in .+? under "skillOverrides"\./g,
  /Backups and the disk itself may still hold older copies; this program can not reach those\./g,
  /`adapt read` now sends nothing typed until now in .+? and the offers are gone\./g,
  /In .+? stay two notes without words: .*? what sends have cost\./g,
  /Nothing was sent in the last 30 days\./g,
  /`adapt sizes` asks you which projects take part\. .*? not through a pipe and not inside Claude Code\./g,
  /`adapt read` sends words that you typed, .*? not through a pipe and not inside Claude Code\./g,
  /Not what ledger\.jsonl holds/g,
  /Not all(?: records)?|Not everything is gone/g,
];
const SUSPECT = /\b(?:nothing|no|none|not|gone|empty|off|0 events)\b/i;

/** Gives what is false or unknown in what was said. */
function judge(w: World, args: string[], said: string): string[] {
  const wrong: string[] = [];
  // the help and what a source collects are not about what is held
  let rest = said.replace(/^ {2}(?:Collects|For): .*$/gm, "").replace(/^(?:It collects|For): .*$/gm, "");
  for (const [pattern, holds] of CLAIMS)
    rest = rest.replace(pattern, (...found) => {
      const m = found.slice(0, -2) as unknown as RegExpExecArray;
      if (!holds(w, (m[1] ?? "").trim(), m)) wrong.push(`false: ${m[0]}`);
      return "";
    });
  // the rows of `status` and of the list of sources stand under the folder they speak about
  let folder = "";
  for (const line of said.split("\n")) {
    const head = /^Sources for (.+):$/.exec(line)?.[1] ?? (line.startsWith(" ") || !line.includes(sep) || /[.:] /.test(line) ? undefined : line);
    if (head !== undefined) folder = head;
    if (line === "  on: nothing" && !off(w, folder)) wrong.push(`false: on: nothing, ${folder}`);
    if (/^ {2}0 events/.test(line) && !empty(w, folder)) wrong.push(`false: 0 events, ${folder}`);
    const source = args[0] === "on" ? /^(\w+): off$/.exec(line)?.[1] : undefined;
    if (source !== undefined && (truth(w, folder).sources.includes(source) || truth(w, folder).settingsUnknown)) wrong.push(`false: ${line}, ${folder}`);
  }
  rest = rest.replace(/^ {2}on: nothing$|^ {2}0 events.*$|^\w+: off$/gm, "");
  for (const pattern of OTHER) rest = rest.replace(pattern, "");
  for (const line of rest.split("\n")) if (SUSPECT.test(line)) wrong.push(`a sentence that this test does not know: ${line}`);
  return wrong;
}

const run = (w: World, args: string[]): Promise<string> =>
  new Promise((ok, fail) => {
    const child = spawn(process.execPath, ["--no-warnings", CLI, ...args], { cwd: w.here, env: { ...process.env, ...w.h.env }, timeout: 60_000 });
    let out = "";
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (out += d));
    child.stdin.end("q\n\n");
    child.on("error", fail);
    child.on("close", (code) => (code === null ? fail(new Error(`${args.join(" ")} did not end`)) : ok(out)));
  });

for (const [name, make, skip] of STATES)
  test(`all commands: ${name}`, { skip: skip ?? false }, async () => {
    const todo = COMMANDS.flatMap((c) => WORDS[c] ?? [[c]]);
    const wrong: string[] = [];
    const worker = async (): Promise<void> => {
      for (let args = todo.shift(); args !== undefined; args = todo.shift()) {
        const w = make();
        try {
          const said = await run(w, args);
          if (/It did not work(?!: our settings file is damaged)/.test(said) && !/ledger is a folder|ledger may not be read/.test(name)) wrong.push(`adapt ${args.join(" ")}: ${said}`);
          for (const bad of judge(w, args, said)) wrong.push(`adapt ${args.join(" ")}: ${bad}`);
        } finally {
          for (const back of w.restore)
            try {
              back();
            } catch {
              // the command removed it
            }
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(4, availableParallelism()) }, worker));
    assert.deepEqual(wrong, []);
  });

test("a change in a folder below the one asked from is this one's", () => {
  const w = world("below");
  // no repository: that would join the two folders as well
  rmSync(join(w.here, ".git"), { recursive: true });
  changed(w);
  const r = spawnSync(process.execPath, ["--no-warnings", CLI, "forget", "project"], { encoding: "utf8", cwd: w.here, env: { ...process.env, ...w.h.env } });
  assert.match(r.stderr, /holds what `adapt start` changed/);
  assert.doesNotMatch(r.stderr, /also holds copies/);
});

test("a folder that can not be looked at is named, and `forget project` elsewhere still removes its own", { skip: posix }, () => {
  const w = world("elsewhere");
  changed(w);
  const store = new Store(collect(w));
  recorded({ ...w, other: w.here });
  locked(w, dirname(w.other));
  try {
    const r = spawnSync(process.execPath, ["--no-warnings", CLI, "forget", "project", "--yes"], { encoding: "utf8", cwd: w.here, env: { ...process.env, ...w.h.env } });
    assert.equal(r.status, 0, r.stderr);
    assert.ok(!existsSync(store.dir(PROJ)));
    assert.ok(r.stdout.includes("can not be looked at") && r.stdout.includes(w.other), r.stdout);
  } finally {
    for (const back of w.restore) back();
  }
});

test("a pipe where git names a worktree stops nothing", { skip: process.platform === "win32" ? "no pipes of this kind" : false }, () => {
  const w = world("elsewhere");
  changed(w);
  mkdirSync(join(w.other, ".git", "worktrees", "x"), { recursive: true });
  assert.equal(spawnSync("mkfifo", [join(w.other, ".git", "worktrees", "x", "gitdir")]).status, 0);
  const r = spawnSync(process.execPath, ["--no-warnings", CLI, "forget", "project"], { encoding: "utf8", cwd: w.here, env: { ...process.env, ...w.h.env }, timeout: 20_000 });
  assert.match(r.stderr, /Nothing was found that is recorded/);
});

test("`undo` with another folder at the old path changes nothing and keeps the change on record", () => {
  const w = world("elsewhere");
  apply(home(w), plan(w.other, ["waters"]), saved, 1);
  const moved = `${w.other} renamed`;
  renameSync(w.other, moved);
  mkdirSync(w.other);
  assert.throws(() => undo(home(w), "chg_0001"), /Another folder stands where/);
  assert.match(readFileSync(join(moved, SETTINGS), "utf8"), /name-only/);
  assert.doesNotMatch(readFileSync(join(home(w), "ledger.jsonl"), "utf8"), /undone"/);
  // asked from the new name, the list still names it
  const r = spawnSync(process.execPath, ["--no-warnings", CLI, "forget", "project"], { encoding: "utf8", cwd: moved, env: { ...process.env, ...w.h.env } });
  assert.match(r.stderr, /also holds copies/);
});
