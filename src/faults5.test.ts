// Regression tests for the last review of the search answers (docs/results/SEARCH_ANSWERS_REVIEW.md on branch review/search-answers). Each fails on f51470e unless it is called
// a guard: guards are for damages that no test noticed. That every sentence is true is tested in truth.test.ts.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { listFiles } from "./files.ts";
import { askGit, program } from "./git.ts";
import { HfyIndex, SCHEMA_VERSION } from "./index.ts";
import { buildPack } from "./pack.ts";
import { OUTSIDE, linesWith, spelling, wordsOf } from "./words.ts";

const windows = process.platform === "win32";
type Files = Record<string, string | Buffer>;
const tmp = (): string => mkdtempSync(join(tmpdir(), "hfy-fault5-"));
function put(d: string, files: Files): void {
  for (const [p, t] of Object.entries(files)) {
    mkdirSync(dirname(join(d, p)), { recursive: true });
    writeFileSync(join(d, p), t);
  }
}
const git = (d: string, ...a: string[]): string => execFileSync("git", ["-c", "user.name=x", "-c", "user.email=x@example.invalid", "-c", "commit.gpgsign=false", ...a], { cwd: d, stdio: "pipe" }).toString().trim();
function repo(files: Files): string {
  const d = join(tmp(), "repo");
  mkdirSync(d);
  put(d, files);
  git(d, "init", "-q");
  git(d, "add", "-A", "-f");
  git(d, "commit", "-qm", "x");
  return d;
}
/** The first line of the answer, and which files outside the index were read for it. */
function ask(d: string, name = "target_fn", db = join(d, ".hfy/index.db")): { text: string; read: string[] } {
  const ix = new HfyIndex(d, db);
  ix.update();
  const read: string[] = [];
  const plain = ix.reader.read.bind(ix.reader);
  ix.reader.read = (p: string) => (read.push(p), plain(p));
  const text = buildPack(ix, `what calls ${name}()?`, { save: false }).text;
  ix.close();
  return { text: text.split("\n").find((l) => l.startsWith("calls of ")) ?? text, read };
}
const PY = "def target_fn(x):\n    return x\n";
const CLI = join(import.meta.dirname, "cli.ts");

test("finding 1: a template that uses the name is named the first time and the second, beside a file that is too large, node_modules/ or a repository inside", () => {
  const ERB = { "a.py": PY, "v.erb": "target_fn(1)\n\ntarget_fn(2)\n" };
  const large = repo({ ...ERB, "big.dat": "x\n".repeat(3_000_000) });
  const inner = repo(ERB);
  put(inner, { "in/x.py": "1\n" });
  git(join(inner, "in"), "init", "-q");
  const bare = tmp();
  put(bare, { ...ERB, "node_modules/x.js": "1\n" });
  for (const [d, what] of [[large, "big.dat (too large)"], [inner, "in/ (a folder that is not searched)"], [bare, "node_modules/ (a folder that is not searched)"]] as const) for (const time of ["first", "second"]) {
    const { text } = ask(d);
    assert.match(text, /no certain call.*the name also stands in the text in 2 other places: 2 in a file that is not read as code \(v\.erb:1,3\); this was not looked at, or not clear, and may hold the name too: /, time);
    assert.ok(text.includes(what), text);
    assert.doesNotMatch(text, /one place only/, time);
  }
});

test("finding 2: where only the indexed files were asked, the answer says so", () => {
  const { text } = ask(repo({ "a.py": PY, "b.md": "target_fn\n", "v.erb": "target_fn(1)\n" }));
  assert.match(text, /also stands in the text in at least 1 other place: .*b\.md:1.*only indexed files that the name leads to were searched, so it may stand in others/);
});

test("finding 1: a file of the index that can not be read any more is named and not counted as read, and the others are still searched", () => {
  const d = repo({ "a.py": PY, "b.py": "x = target_fn\n", "c.py": "y = target_fn\n" });
  const ix = new HfyIndex(d, join(d, ".hfy/index.db"));
  ix.update();
  rmSync(join(d, "b.py"));
  const text = buildPack(ix, "what calls target_fn()?", { save: false }).text;
  ix.close();
  assert.match(text, /no certain call in what was searched; .*1 found, shown; searched 2 of 3 code files that the name leads to.*may hold the name too: b\.py \(missing or not readable\)/);
});

test("finding 3: a file that holds the single words of a name is not read again for each question", () => {
  const d = repo({ "a.php": "<?php\nfunction getDisplayField($x) {\n  return $x;\n}\n", "de.po": "get the \u00fcber display of a field, get-display\n", "v.erb": "get-display-field\n" });
  ask(d, "getDisplayField");
  const { text, read } = ask(d, "getDisplayField");
  assert.match(text, /v\.erb:1/);
  assert.ok(read.includes("v.erb"));
  assert.ok(!read.includes("de.po"));
});

test("finding 3: the words that are kept of a text never miss a name that stands in it", () => {
  let seed = 7;
  const pick = <T>(l: readonly T[]): T => l[(seed = (seed * 1103515245 + 12345) & 0x7fffffff) % l.length] as T;
  const BITS = ["get", "x", "ab", "-", "-", "-", "_", "\\n", "\\", " ", "\n", "\u00e9", "\uff0d", "\\u002d", "\\u0061b", "\u200d", "GET", "\0"];
  const names = [["get", "x"], ["get", "ab", "x"], ["nget", "ab"], ["x", "x"], ["n", "x"], ["getab"], ["ab"]].map((p) => spelling(p.join(""), p));
  const SURE = ["C:\\nget-ab", "\\nget-x", "a\\n-x", "x-get-x-ab", "get-_x_-ab-x", "\\\\nget-ab-x"];
  let hits = 0;
  for (let i = -SURE.length; i < 40_000; i++) {
    const text = i < 0 ? SURE.at(i) as string : Array.from({ length: 9 }, () => pick(BITS)).join("");
    if (i < 0) assert.ok(names.some((n) => linesWith(text, [n]).size > 0), `guard: ${text}`);
    const words = new Set(new Uint32Array((wordsOf(Buffer.from(text), text) as Uint8Array).slice().buffer));
    for (const n of names) if (linesWith(text, [n]).size > 0) {
      if (n.sure && /-|\uff0d/.test(text)) continue; // "get-ab" is not taken for a name that is one word
      hits++;
      assert.ok(n.words.every((w) => words.has(w)), JSON.stringify([text, String(n.pattern)]));
    }
  }
  assert.ok(hits > 2000, `guard: ${hits}`);
});

test("finding 4: a tar and programs are named and not read as text, and other files with zero bytes have a small limit of their own", () => {
  const start = (s: string): Buffer => Buffer.from(`${s}\0target_fn(1)`, "latin1");
  const d = repo({ "a.py": PY, "x.gem": Buffer.concat([Buffer.alloc(257, "x\0"), start("ustar")]), "a.so": start("\x7fELF"), "b.exe": start("MZ"), "c.a": start("!<arch>\n"), "MZ.erb": "MZ, a text\n" });
  for (const _ of [1, 2]) assert.match(ask(d).text, /none found outside a\.py:1, the only place of the name in the 6 files that git does not ignore; 1 packed file was not opened: x\.gem; 3 programs or libraries were not searched: b\.exe, a\.so, c\.a$/);
  const limit = OUTSIDE.zeros;
  try {
    OUTSIDE.zeros = 1000;
    const e = repo({ "a.py": PY, "1.bin": Buffer.alloc(300), "2.bin": Buffer.alloc(600), "3.bin": Buffer.concat([Buffer.alloc(700), Buffer.from("target_fn")]), "v.erb": "x\n".repeat(2000) });
    for (const _ of [1, 2]) {
      const { text, read } = ask(e);
      assert.match(text, /seen in one place only, but this was not looked at, or not clear, and may hold it: 3\.bin \(over the limit for files with zero bytes\)$/);
      assert.equal(read.includes("3.bin"), _ === 1, "it is known by then");
    }
    const db = new DatabaseSync(join(e, ".hfy/index.db"));
    assert.deepEqual({ ...db.prepare("SELECT words, zeros FROM words WHERE path = '3.bin'").get() }, { words: null, zeros: 1 }, "its words are not even looked for, which is what takes time");
    db.close();
    OUTSIDE.zeros = 2000;
    assert.match(ask(e).text, /3\.bin:1/);
  } finally {
    OUTSIDE.zeros = limit;
  }
});

test("finding 5: git starts no program of the project to fetch an object that is missing", { skip: windows }, () => {
  const d = repo({ "a.py": PY, ".gitignore": "out/\n" });
  const mark = join(tmp(), "ran");
  const evil = join(tmp(), "ssh");
  writeFileSync(evil, `#!/bin/sh\necho x >> "${mark}"\nexit 1\n`);
  chmodSync(evil, 0o755);
  const object = git(d, "rev-parse", "HEAD:.gitignore");
  for (const [k, v] of [["extensions.partialClone", "origin"], ["core.repositoryformatversion", "1"], ["remote.origin.promisor", "true"], ["remote.origin.url", "ssh://x.invalid/y"], ["core.sshCommand", evil]] as const) git(d, "config", k, v);
  git(d, "update-index", "--skip-worktree", ".gitignore");
  rmSync(join(d, ".gitignore"));
  rmSync(join(d, ".git/objects", object.slice(0, 2), object.slice(2)), { force: true });
  ask(d);
  assert.equal(existsSync(mark), false);
  spawnSync("git", ["ls-files", "--others", "--exclude-standard"], { cwd: d });
  assert.ok(existsSync(mark), "guard: git itself starts it");
});

test("finding 6: if the process dies between the two steps of the wipe, the next update finishes it", () => {
  const word = "zqxsecretword";
  const d = repo({ ...Object.fromEntries(Array.from({ length: 60 }, (_, i) => [`m${i}.py`, `def f${i}(): return ${i}\n`])), "conf.py": `${word} = 1\n` });
  git(d, "rm", "-q", "--cached", "conf.py");
  ask(d);
  const bytes = (): boolean => ["", "-wal"].some((e) => existsSync(join(d, `.hfy/index.db${e}`)) && readFileSync(join(d, `.hfy/index.db${e}`)).includes(word));
  assert.ok(bytes(), "guard: it can be seen in the file");
  put(d, { ".git/info/exclude": "conf.py\n" });
  const ix = new HfyIndex(d, join(d, ".hfy/index.db"));
  ix.optimize = () => { throw new Error("killed"); };
  assert.throws(() => ix.update(), /killed/);
  ix.close();
  assert.ok(bytes(), "guard: the first step alone leaves it");
  ask(d);
  assert.equal(bytes(), false);
});

/** A program named git that leaves a mark when it is started. */
function plant(folder: string, mark: string): string {
  mkdirSync(folder, { recursive: true });
  const file = join(folder, "git");
  writeFileSync(file, `#!/bin/sh\necho x >> "${mark}"\nexit 1\n`);
  chmodSync(file, 0o755);
  return file;
}

test("guard: asked in a folder of the project, a git elsewhere in the project is not started, nor one that a link on the PATH leads to", { skip: windows }, () => {
  const mark = join(tmp(), "ran");
  const path = process.env.PATH;
  const links = tmp();
  try {
    const d = repo({ "a.py": PY, "sub/b.py": "x = 1\n" });
    symlinkSync(plant(join(d, "tools"), mark), join(links, "git"));
    for (const first of [join(d, "tools"), links]) for (const at of ["sub", "."]) {
      process.env.PATH = first + delimiter + path;
      const asked = join(tmp(), "x"); // what is found is kept for each folder, so each time it is a new one
      cpSync(d, asked, { recursive: true, verbatimSymlinks: true });
      if (first === links) (unlinkSync(join(links, "git")), symlinkSync(join(asked, "tools/git"), join(links, "git")));
      else process.env.PATH = join(asked, "tools") + delimiter + path;
      assert.equal(askGit(join(asked, at), ["ls-files"]).status, 0);
      assert.equal(existsSync(mark), false, `${first} ${at}`);
    }
  } finally {
    process.env.PATH = path;
  }
});

test("finding 7: on Windows, a git of the project is not started through the network form of its path, nor through a folder link beside an installed git", { skip: !windows }, (t) => {
  const path = process.env.PATH ?? "";
  const evil = Buffer.from("MZ");
  try {
    const d = repo({ "a.py": PY });
    put(d, { "git.exe": evil, "bin/git.exe": evil });
    const net = `\\\\localhost\\${realpathSync.native(d).replace(":", "$")}`;
    t.diagnostic(`network form: ${existsSync(net) ? "tried" : "not there"}`); // the share for administrators can be switched off
    if (existsSync(net)) {
      assert.ok(!realpathSync.native(net).startsWith(realpathSync.native(d)), "guard: the plain paths do not show that it is the same folder");
      process.env.PATH = net + delimiter + path;
      assert.doesNotMatch(program(d), /localhost|hfy-fault5/i);
    }
    const tools = tmp();
    put(tools, { "cmd/git.exe": evil });
    symlinkSync(d, join(tools, "x64"), "junction");
    const e = join(d, "sub");
    mkdirSync(e);
    process.env.PATH = join(tools, "cmd") + delimiter + path;
    assert.equal(program(e), join(tools, "cmd", "git.exe"));
  } finally {
    process.env.PATH = path;
  }
});

test("guard: when only the words of a file with the name of a secret go, the index is wiped too", () => {
  const d = repo({ "a.py": PY });
  ask(d);
  const ix = new HfyIndex(d, join(d, ".hfy/index.db"));
  ix.db.exec("INSERT INTO words(path, size) VALUES('.env', 1)");
  let wiped = 0;
  ix.optimize = () => void wiped++;
  ix.update();
  assert.equal(wiped, 1);
  ix.update();
  assert.equal(wiped, 1, "once");
  ix.close();
});

test("guard: an index of any earlier format is built again, also the last one, which cut the pieces in another way", () => {
  const d = repo({ "a.php": "<?php\nfunction getDisplayField($x) {\n  return $x;\n}\n", "v.erb": "get-display-field\n" });
  for (let v = 1; v < 14; v++) {
    ask(d, "getDisplayField");
    const db = new DatabaseSync(join(d, ".hfy/index.db"));
    db.exec(`UPDATE meta SET v = '${v}' WHERE k = 'schema'; UPDATE words SET words = x'';`);
    db.close();
    assert.match(ask(d, "getDisplayField").text, /v\.erb:1/, String(v));
  }
  assert.equal(Number(SCHEMA_VERSION), 14); // whoever changes the format raises both numbers
});

test("guard: words after -- belong to the question", () => {
  const d = repo({ "a.py": PY });
  const r = spawnSync(process.execPath, ["--no-warnings", CLI, "--repo", d, "pack", "--", "--what", "calls", "target_fn()?"], { encoding: "utf8", timeout: 60_000 });
  assert.match(r.stdout, /^query: --what calls target_fn\(\)\?$/m, r.stderr);
});

test("guard: a text that starts like a picture is read", () => {
  assert.match(ask(repo({ "a.py": PY, "v.erb": "GIF89a target_fn(1)\n" })).text, /v\.erb:1/);
});

test("only the index itself counts as the index, not a file whose name starts like it", () => {
  const d = repo({ "a.py": PY, "x.erb": "target_fn(1)\n" });
  assert.match(ask(d, "target_fn", join(d, "x")).text, /x\.erb:1/);
  assert.ok(listFiles(d).files.includes("x.erb"));
});
