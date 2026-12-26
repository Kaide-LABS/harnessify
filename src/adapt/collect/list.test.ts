// The person's own list of words that must never be stored, made by a beginner on Windows: in every way that a file can come out there. All names here are invented.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { filter } from "./filter.ts";
import { list as understood } from "./names.ts";
import { fromHost } from "../layer/hosts/claude.ts";
import { fake } from "../layer/reader-testkit.ts";
import { run } from "../layer/screens.ts";
import { Desk, tmp } from "./testkit.ts";
import type { Ran } from "./testkit.ts";

const NAME = "Zoë Winter";
const SAID = `please write to ${NAME} and to Acme about the garden`;
const HIDDEN = "please write to [[LISTED_1]] and to [[LISTED_2]] about the garden";
/** A message with no name in it: something is sent, so what is not in it was left out. */
const PLAIN = "please water the young plants behind the shed tomorrow";
const LINES = `${NAME}\r\nAcme\r\n`;
const wide = (text: string): Buffer => Buffer.from(text, "utf16le");
const turned = (text: string): Buffer => wide(text).swap16();

/** A desk with one session that names both, and this list. */
function desk(list: Buffer | string | null, name = "never-store.txt"): Desk {
  const d = new Desk();
  d.session().prompt(SAID).answer().prompt(PLAIN).answer();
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
  assert.deepEqual(typed(d), [HIDDEN, PLAIN]);
  assert.match(d.ok("status"), /^Words on your list never-store\.txt: 2 \(/m);
  const sent = await read(d);
  assert.match(sent.out, /Words on your list never-store\.txt: 2 \(/);
  assert.equal(sent.error, "");
  assert.ok(sent.sent.includes(PLAIN), sent.out);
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
    assert.deepEqual(typed(d), [SAID, PLAIN]);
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

// ---- the list as an ordinary person writes one

const each = (put: (name: string, i: number) => string): string => `${[NAME, "Acme"].map(put).join("\r\n")}\r\n`;
const AS_WRITTEN: [string, string][] = [
  ["with bullets of Word", each((n) => `\u2022 ${n}`)],
  ["with stars in front", each((n) => `* ${n}`)],
  ["with other bullets and tabs", each((n, i) => `${i === 0 ? "\u00b7" : "o"}\t${n}`)],
  ["with numbers and dots", each((n, i) => `${i + 1}. ${n}`)],
  ["with numbers and brackets, or letters", each((n, i) => (i === 0 ? `(1) ${n}` : `b) ${n}`))],
  ["in quotes", each((n) => `"${n}"`)],
  ["in single quotes", each((n) => `'${n}'`)],
  ["in the quotes of Word", each((n) => `\u201c${n}\u201d`)],
  ["in German quotes", each((n) => `\u201e${n}\u201c`)],
  ["with a comma behind", each((n) => `${n},`)],
  ["with a semicolon behind", each((n) => `${n};`)],
  ["as bullets, quotes and commas at once", each((n) => `\u2022 "${n}",`)],
  ["as quoted names in one line", `"${NAME}", "Acme"\r\n`],
  ["as quoted names in one line without a comma", `"${NAME}" "Acme"\r\n`],
  ["as names in single quotes in one line", `'${NAME}', 'Acme'\r\n`],
  ["as names in one line with a comma", `${NAME}, Acme\r\n`],
  ["as names in one line with a semicolon", `${NAME}; Acme;\r\n`],
  ["as the cells of one row", `${NAME}\tAcme\r\n`],
  ["with signs that nobody sees", `Zo\u00eb Win\u00adter\r\n\ufeffAc\u200bme\u2060\r\n`],
];
for (const [name, content] of AS_WRITTEN)
  test(`a list ${name}: both names are hidden in what is stored and sent`, () => works(desk(content)));

for (const [comma, content] of [["Chinese and Japanese", `${NAME}\u3001Acme\r\n`], ["wide", `${NAME}\uff0cAcme\uff1b\r\n`], ["Arabic", `${NAME}\u060c Acme\r\n`]] as const)
  test(`a list as names in one line with the ${comma} comma: both names are hidden in what is stored and sent`, () => works(desk(content)));

test("other alphabets, other marks of a list and other ways to put names in a line", () => {
  const cases: [string, string[]][] = [
    ["\u7530\u4e2d\u3001\u4f50\u85e4", ["\u7530\u4e2d", "\u4f50\u85e4"]],
    ["\u738b\u5c0f\u660e\uff0c\u674e\u534e\uff1b", ["\u738b\u5c0f\u660e", "\u674e\u534e"]],
    ["\u0623\u062d\u0645\u062f\u060c \u0633\u0627\u0631\u0629", ["\u0623\u062d\u0645\u062f", "\u0633\u0627\u0631\u0629"]],
    ["\u300c\u7530\u4e2d\u300d", ["\u7530\u4e2d"]],
    ["\uff11\uff0e\u7530\u4e2d", ["\u7530\u4e2d"]],
    ["\u0661. \u0623\u062d\u0645\u062f", ["\u0623\u062d\u0645\u062f"]],
    ["\u0430) \u0418\u0432\u0430\u043d", ["\u0418\u0432\u0430\u043d"]],
    ...["1 Acme", "1: Acme", "1 - Acme", "\u2192 Acme", "\u2605 Acme", "\u2705 Acme", "\u2460 Acme", "1\ufe0f\u20e3 Acme", "(Acme)", "[Acme],", "**Acme**", "Acme:", '"Acme".'].map((l): [string, string[]] => [l, ["Acme"]]),
    ...["Acme / Globex", "'Acme' 'Globex'", '"Acme" and "Globex"', '["Acme", "Globex"]', "\u2022 Acme \u2022 Globex"].map((l): [string, string[]] => [l, ["Acme", "Globex"]]),
    ["Acme, Globex and Initech", ["Acme", "Globex", "Initech"]],
    ["Smith and Jones", ["Smith and Jones"]], // one firm
    ["030 123 456", ["030 123 456"]], // a number is no numbered line
  ];
  for (const [line, want] of cases) {
    const { names, hide } = understood(`${line}\r\n`);
    assert.deepEqual(names, want, line);
    for (const n of want) assert.equal(filter(`for ${n} today`, hide).text, "for [[LISTED_1]] today", line);
  }
  assert.equal(filter("room 456", understood("030 123 456").hide).text, "room 456");
});

/** What is typed is stored and sent without any of `gone`. */
async function hides(content: string, said: string, gone: RegExp, stored: string): Promise<void> {
  const d = new Desk();
  d.session().prompt(said).answer().prompt(PLAIN).answer();
  mkdirSync(d.store, { recursive: true });
  writeFileSync(join(d.store, "never-store.txt"), content);
  d.ok("on", "history");
  assert.deepEqual(typed(d), [stored, PLAIN]);
  const r = await read(d);
  assert.equal(r.error, "");
  assert.ok(r.sent.includes(PLAIN), r.out);
  assert.doesNotMatch(r.sent, gone);
}

const WRITTEN: [string, string, string, RegExp, string][] = [
  ["a straight apostrophe for a curly one", "O\u2019Brien", "when you have time this week, please ask O'Brien about the garden and the new fence behind the house", /Brien/, "when you have time this week, please ask [[LISTED_1]] about the garden and the new fence behind the house"],
  ["a curly apostrophe for a straight one", "O'Brien", "when you have time this week, please ask O\u2019Brien about the garden and the new fence behind the house", /Brien/, "when you have time this week, please ask [[LISTED_1]] about the garden and the new fence behind the house"],
  ["a name that begins with a number, in quotes", '"1. FC Koblenz"', "when you have time this week, please ask 1. FC Koblenz about the garden and the new fence behind the house", /1\. FC|Koblenz/, "when you have time this week, please ask [[LISTED_1]] about the garden and the new fence behind the house"],
  ["such a name in a numbered list", "7. 1. FC Koblenz", "when you have time this week, please ask 1. FC Koblenz about the garden and the new fence behind the house", /1\. FC|Koblenz/, "when you have time this week, please ask [[LISTED_1]] about the garden and the new fence behind the house"],
  ["a name with a comma, in quotes", '"Winter, Zo\u00eb"', "when you have time this week, please ask Winter, Zo\u00eb about the garden and the new fence behind the house", /Winter|Zo/, "when you have time this week, please ask [[LISTED_1]] about the garden and the new fence behind the house"],
  ["a name with quotes in it", 'Joe "Tiny" Marsh', "when you have time this week, please ask Joe \u201cTiny\u201d Marsh about the garden and the new fence behind the house", /Joe|Tiny|Marsh/, "when you have time this week, please ask [[LISTED_1]] about the garden and the new fence behind the house"],
  ["a name with the long dash of Word", "Smith\u2013Jones", "when you have time this week, please ask Smith-Jones about the garden and the new fence behind the house", /Smith|Jones/, "when you have time this week, please ask [[LISTED_1]] about the garden and the new fence behind the house"],
  ["a firm with its form behind a comma", "Acme, Inc.", "when you have time this week, please ask Acme about the garden and the new fence behind the house, not Other Inc. today", /Acme/, "when you have time this week, please ask [[LISTED_1]] about the garden and the new fence behind the house, not Other Inc. today"],
];
for (const [name, content, said, gone, stored] of WRITTEN) test(`${name}: hidden in what is stored and sent`, () => hides(`${content}\r\n`, said, gone, stored));

test("a short name stays a word of its own in a list with numbers, and a lone bullet hides nothing", () => {
  const { names, hide } = understood('1. Al\r\n"Ed",\r\n\u2022\r\n""\r\n# - Juniper\r\n');
  assert.deepEqual(names, ["Al", "Ed"]);
  const said = "version 1 also edits \u2022 every \"Juniper\" list";
  assert.equal(filter(said, hide).text, said);
  assert.equal(filter("ask Al and Ed", hide).text, "ask [[LISTED_1]] and [[LISTED_2]]");
});

test("a list of 5,000 names stays quick", () => {
  const { names, hide } = understood(Array.from({ length: 5000 }, (_, i) => `${i + 1}. "Customer${i}, Inc.",`).join("\r\n"));
  assert.equal(names.length, 5000);
  const from = performance.now();
  for (let i = 0; i < 200; i++) assert.doesNotMatch(filter(`please write to Customer${i * 25} about the garden`, hide).text, /Customer/);
  assert.ok(performance.now() - from < 5000, `${performance.now() - from} ms`);
  // and one long line of quoted names with something else behind them
  assert.ok(understood(`${'"Customer"    '.repeat(60)}and others`).names.length > 0);
});

/** A command as on the person's own screen: what it writes is taken for read by them. */
function onScreen(d: Desk, args: string[], more: NodeJS.ProcessEnv = {}): string {
  const r = spawnSync(process.execPath, ["--no-warnings", "--import", "data:text/javascript,process.stdout.isTTY=true", join(import.meta.dirname, "../main.ts"), ...args, "--project", d.project], { encoding: "utf8", cwd: d.home, env: { ...d.env, CLAUDECODE: undefined, ...more } });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout;
}
const SEVEN = ["Juniper", "Larkspur", "Marigold", "Nettle", "Oleander", "Primrose", "Quince"];
const AS = /never-store\.txt: 7 \(.+\)\. Write one name per line\.\n {2}Understood as:\n {4}Juniper\n {4}Larkspur\n {4}Marigold\n {4}Nettle\n {4}Oleander\n {4}and 2 more\n/;

test("`on`, `read` and `status` show how the names were understood, on the person's own screen only", async () => {
  const d = desk(SEVEN.map((n) => `\u2022 "${n}",`).join("\r\n"));
  // not for Claude Code, which would send it on, and not into a file or a pipe
  const piped = d.ok("on", "history");
  assert.match(piped, /never-store\.txt: 7 \(.+\)\. Write one name per line\.\n {2}How they were understood is shown only/);
  const unseen = [piped, d.ok("status"), onScreen(d, ["status"], { CLAUDECODE: "1" })];
  for (const out of unseen) assert.doesNotMatch(out, /Juniper|Larkspur/);
  // started from Claude Code, as these tests can be, the program knows it and shows no name
  const own = fromHost() ? /How they were understood is shown only/ : AS;
  assert.match(onScreen(d, ["on", "history"]), own);
  assert.match(onScreen(d, ["status"]), own);
  const r = await read(d);
  assert.match(r.out, AS);
  assert.doesNotMatch(r.sent, new RegExp(SEVEN.join("|")));
  // in no file but the person's list itself
  rmSync(join(d.store, "never-store.txt"));
  assert.doesNotMatch(d.kept(), new RegExp(SEVEN.join("|")));
  assert.doesNotMatch(readFileSync(join(d.env.ADAPT_HOME as string, "sends.jsonl"), "utf8"), new RegExp(SEVEN.join("|")));
});

test("`forget project` does not say that what was recorded is still there", () => {
  const d = desk(null);
  d.ok("on", "history");
  const r = d.adapt(["forget", "project"], "yes\n");
  assert.equal(r.status, 0, r.out + r.err);
  assert.match(r.out, /Off for .+: history\./);
  assert.doesNotMatch(r.out, /still there; `adapt forget project`/);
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
      d.session().prompt(SAID).answer().prompt(PLAIN).answer();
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
    // a few of the ways above, not all: each costs several starts of a program
    for (const [, content] of AS_WRITTEN.filter(([way]) => /bullets of Word|numbers and dots|in quotes$|quoted names in one line$|quotes of Word|nobody sees|with a comma$/.test(way))) {
      // the very bytes of the text reach the shell, whatever it thinks of quotes and dashes
      const text = `[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String("${Buffer.from(content).toString("base64")}"))`;
      const o = other(`Set-Content -Encoding utf8 ${at} (${text})`);
      await works(o);
      rmSync(o.home, { recursive: true, force: true });
    }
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
    assert.ok(typedOrNone(added).every((t) => t === HIDDEN || t === PLAIN));
    rmSync(dirname(added.store), { recursive: true, force: true });
  });
const typedOrNone = (d: Desk): (string | null)[] => (existsSync(join(d.store, "config.json")) ? typed(d) : []);
