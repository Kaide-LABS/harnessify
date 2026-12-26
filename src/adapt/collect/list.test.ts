// The person's own list of words that must never be stored, made by a beginner on Windows: in every way that a file can come out there. All names here are invented.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fake } from "../layer/reader-testkit.ts";
import { run } from "../layer/screens.ts";
import { Desk, tmp } from "./testkit.ts";
import type { Ran } from "./testkit.ts";

const NAME = "Zoë Winter";
const SAID = `please write to ${NAME} and to Acme about the garden`;
const HIDDEN = "please write to [[LISTED_1]] and to [[LISTED_2]] about the garden";
const LINES = `${NAME}\r\nAcme\r\n`;
const wide = (text: string): Buffer => Buffer.from(text, "utf16le");
const turned = (text: string): Buffer => wide(text).swap16();

/** A desk with one session that names both, and this list. */
function desk(list: Buffer | string | null, name = "never-store.txt"): Desk {
  const d = new Desk();
  d.session().prompt(SAID).answer();
  mkdirSync(d.store, { recursive: true });
  if (list !== null) writeFileSync(join(d.store, name), list);
  return d;
}
interface Read { readonly out: string; readonly error: string; readonly asked: number; readonly sent: string }
/** `adapt read`, everything chosen and sent. */
async function read(d: Desk): Promise<Read> {
  const f = fake(d.env);
  const out: string[] = [];
  const rest = ["all", "all", "YES"];
  let [asked, error] = [0, ""];
  const question = async (t: string): Promise<string | null> => {
    asked++;
    const a = rest.shift() ?? null;
    return a === "YES" ? (/"(yes[^"]*)"/.exec(t)?.[1] ?? "yes") : a;
  };
  try {
    await run("read", undefined, new Map([["--once", ""]]), { env: f.env, keyboard: true, say: (t = "") => void out.push(t), question });
  } catch (e) {
    error = (e as Error).message;
  }
  return { out: out.join("\n"), error, asked, sent: f.calls().map((c) => c.input).join("\n") };
}
const typed = (d: Desk): (string | null)[] => d.events().filter((r) => r.kind === "prompt.submitted").map((r) => r.text);

/** Both names are hidden, in what is stored and in what is sent, and the number is on both screens. */
async function works(d: Desk): Promise<void> {
  const r = d.adapt(["on", "history"]);
  assert.equal(r.status, 0, r.out + r.err);
  assert.match(r.out, /^Words on your list never-store\.txt: 2 \(/m);
  assert.deepEqual(typed(d), [HIDDEN]);
  assert.match(d.ok("status"), /^Words on your list never-store\.txt: 2 \(/m);
  const sent = await read(d);
  assert.match(sent.out, /Words on your list never-store\.txt: 2 \(/);
  assert.equal(sent.error, "");
  assert.doesNotMatch(sent.sent, /Zo|Winter|Acme/i);
}
/** Nothing is switched on, stored, asked or sent, and both say why. */
async function stops(d: Desk, why: RegExp): Promise<void> {
  const r = d.adapt(["on", "history"]);
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /^Your list of words that must never be stored could not be read: /m);
  assert.match(r.out, why);
  assert.match(r.err, /Nothing was switched on, and nothing was stored\./);
  assert.equal(existsSync(join(d.store, "config.json")), false);
  const sent = await read(d);
  assert.match(sent.error, why);
  assert.deepEqual([sent.asked, sent.sent], [0, ""]);
}

const GOOD: [string, Buffer | string][] = [
  ["UTF-8", LINES],
  ["UTF-8 with its mark", `\ufeff${LINES}`],
  ["UTF-16 with its mark", wide(`\ufeff${LINES}`)],
  ["UTF-16 without its mark", wide(LINES)],
  ["UTF-16 the other way round, with its mark", turned(`\ufeff${LINES}`)],
  ["UTF-16 the other way round, without its mark", turned(LINES)],
  ["line ends of an old Mac, a comment and empty lines", `# mine\r\r${NAME}\r  Acme  \r\r`],
];
for (const [name, list] of GOOD) test(`the list as ${name}: both names are hidden, and the number is said`, () => works(desk(list)));

const BAD: [string, () => Desk, RegExp][] = [
  ["with the double ending", () => desk(LINES, "never-store.txt.txt"), /wrong name: rename .+never-store\.txt\.txt to never-store\.txt/],
  ["twice, once with the double ending", () => (((d) => (writeFileSync(join(d.store, "never-store.txt.txt"), LINES), d)))(desk("Acme\n")), /there are two of them/],
  ["as an old ANSI file with accents", () => desk(Buffer.from(LINES, "latin1")), /encoding UTF-8/],
  ["with a folder in its place", () => (((d) => (mkdirSync(join(d.store, "never-store.txt")), d)))(desk(null)), /a folder stands in its place/],
  ["in two ways of writing in one file", () => desk(Buffer.concat([wide(`\ufeff${NAME}\r\n`), Buffer.from("Acme\r\n")])), /encoding UTF-8/],
  ["UTF-8 and then UTF-16, as >> of Windows PowerShell leaves it", () => desk(Buffer.concat([Buffer.from("Acme\r\n"), wide(`${NAME}\r\n`)])), /encoding UTF-8/],
  ["cut in the middle of a letter", () => desk(wide(LINES).subarray(0, -1)), /encoding UTF-8/],
  ["as another kind of file", () => desk(Buffer.from([0x50, 0x4b, 3, 4, 20, 0, 6, 0])), /encoding UTF-8/],
];
for (const [name, make, why] of BAD) test(`the list ${name}: it stops before anything is stored or sent`, () => stops(make(), why));
test("the list is a link to nowhere: it stops", { skip: process.platform === "win32" ? "a link to a file needs a right of its own there" : false }, async () => {
  const d = desk(null);
  symlinkSync(join(tmp(), "not there"), join(d.store, "never-store.txt"));
  await stops(d, /ENOENT/);
});

test("no list and an empty one: the number is 0, and which of the two it is", async () => {
  for (const [list, why] of [[null, /never-store\.txt: 0 \(There is no such file: /], ["", /never-store\.txt: 0 \(The file is there and holds no word: /], ["\ufeff\r\n# nobody\r\n", /never-store\.txt: 0 \(The file is there and holds no word: /]] as const) {
    const d = desk(list);
    assert.match(d.ok("on", "history"), why);
    assert.deepEqual(typed(d), [SAID]);
    assert.match((await read(d)).out, why);
  }
});

test("a list that breaks while a source is on: nothing more is stored, live or later, and `status` says why", () => {
  const d = desk(null);
  d.ok("on", "hooks");
  writeFileSync(join(d.store, "never-store.txt"), Buffer.from(LINES, "latin1"));
  const s = d.session(new Date()).prompt(`now ask ${NAME} again`).answer();
  assert.equal(d.hook("Stop", s).status, 0);
  assert.equal(d.events().length, 0);
  assert.match(d.ok("status"), /could not be read: .+encoding UTF-8\. Until then no source stores anything\./);
  assert.doesNotMatch(d.kept(), /again/);
});

test("`forget everything` takes the list with the double ending as well", () => {
  const d = desk(LINES, "never-store.txt.txt");
  d.ok("forget", "everything", "--yes");
  assert.equal(existsSync(d.store), false);
});

// ---- the line that START.md gives, in the real shells

const START = readFileSync(join(import.meta.dirname, "../../../docs/adapt/START.md"), "utf8");
const LINE = START.split(/\r?\n/).map((l) => l.trim()).filter((l) => /never-store\.txt/.test(l) && l.startsWith("$"));

test("START.md gives one line that makes the list, and it names the names of these tests", () => {
  assert.equal(LINE.length, 1);
  assert.ok(LINE[0]?.endsWith(`"${NAME}", "Acme"`), LINE[0]);
});

for (const shell of ["powershell.exe", "pwsh"])
  test(`the very line of START.md in ${shell}, and what else a beginner may type there`, { skip: process.platform === "win32" ? false : "runs on Windows" }, async () => {
    /** A user folder with a blank, and our folder in its usual place in it. */
    const fresh = (): Desk => {
      const d = new Desk();
      const user = join(d.home, "a user");
      mkdirSync(user);
      Object.assign(d.env, { USERPROFILE: user, ADAPT_HOME: join(user, ".adapt") });
      Object.defineProperty(d, "store", { get: () => join(user, ".adapt", "collect") });
      d.session().prompt(SAID).answer();
      return d;
    };
    const type = (d: Desk, line: string): Ran => {
      const r = spawnSync(shell, ["-NoProfile", "-NonInteractive", "-EncodedCommand", wide(`$ErrorActionPreference = "Stop"; $ProgressPreference = "SilentlyContinue"; ${line}`).toString("base64")], { encoding: "utf8", cwd: d.home, env: d.env, timeout: 120_000 });
      assert.equal(r.error, undefined);
      assert.equal(r.status, 0, r.stderr);
      return { status: r.status, out: r.stdout, err: r.stderr };
    };
    const version = Number(type(fresh(), "$PSVersionTable.PSVersion.Major").out.trim());
    assert.equal(version, shell === "pwsh" ? 7 : 5);
    const d = fresh();
    type(d, LINE[0] as string);
    // typed twice it is still the same list
    type(d, LINE[0] as string);
    const file = join(d.store, "never-store.txt");
    assert.deepEqual([...readFileSync(file).subarray(0, 3)].join() === "239,187,191", version === 5, "with its mark in 5.1, without in 7");
    // our folder is found without ADAPT_HOME too, as on the computer of a person
    const usual = spawnSync(process.execPath, ["--no-warnings", join(import.meta.dirname, "../main.ts"), "on", "about", "--project", d.project], { encoding: "utf8", cwd: d.home, env: { ...d.env, ADAPT_HOME: undefined } });
    assert.match(usual.stdout, /^Words on your list never-store\.txt: 2 \(/m, usual.stderr);
    await works(d);

    const at = `"$env:USERPROFILE\\.adapt\\collect\\never-store.txt"`;
    const other = (line: string): Desk => {
      const o = fresh();
      mkdirSync(o.store, { recursive: true });
      type(o, line);
      return o;
    };
    await works(other(`"${NAME}", "Acme" > ${at}`));
    await works(other(`"${NAME}", "Acme" | Out-File -Encoding unicode ${at}`));
    // without an encoding 5.1 writes "ANSI", which stops; 7 writes UTF-8
    const plain = other(`Set-Content ${at} "${NAME}", "Acme"`);
    if (version === 5) await stops(plain, /encoding UTF-8/);
    else await works(plain);
    // and what 5.1 leaves when a second name is added with >> to a file of another kind
    const added = other(LINE[0] as string);
    type(added, `"Juniper" >> ${at}`);
    const r = added.adapt(["on", "history"]);
    if (r.status === 0) assert.match(r.out, /never-store\.txt: 3 \(/);
    else assert.match(r.out, /could not be read: /);
    assert.ok(typedOrNone(added).every((t) => t === HIDDEN));
    rmSync(dirname(added.store), { recursive: true, force: true });
  });
const typedOrNone = (d: Desk): (string | null)[] => (existsSync(join(d.store, "config.json")) ? typed(d) : []);
