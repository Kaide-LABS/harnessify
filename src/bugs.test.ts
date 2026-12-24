// One regression test per confirmed finding of the Stage 1a review (docs/results/PHASE1A_REVIEW.md, section c). Each fails on commit d90146e.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, renameSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { chunkFile } from "./chunker.ts";
import { HfyIndex } from "./index.ts";
import { searchIndex } from "./search.ts";
import { buildPack } from "./pack.ts";
import { fetchEvidence } from "./fetch.ts";

const CLI = new URL("./cli.ts", import.meta.url).pathname;
function repo(files: Record<string, string | Buffer>, git = false): { d: string; ix: HfyIndex } {
  const d = join(mkdtempSync(join(tmpdir(), "hfy-bug-")), "repo");
  mkdirSync(d);
  for (const [p, t] of Object.entries(files)) {
    mkdirSync(dirname(join(d, p)), { recursive: true });
    writeFileSync(join(d, p), t);
  }
  if (git) execFileSync("git", ["init", "-q"], { cwd: d });
  const ix = new HfyIndex(d, join(d, ".hfy/index.db"));
  ix.update();
  return { d, ix };
}
const paths = (ix: HfyIndex, q: string): string[] => searchIndex(ix, q, {}).hits.map((h) => h.path);
const cli = (d: string, ...a: string[]) => spawnSync(process.execPath, ["--no-warnings", CLI, ...a, "--repo", d], { encoding: "utf8" });

test("finding 1: control flow does not start a symbol, a function stays whole", () => {
  const src = "export function outer(x: number) {\n  const a = 1;\n  if (x > a) {\n    return 2;\n  }\n  for (const y of [1]) {\n    while (y) {\n      switch (x) {\n      }\n    }\n  }\n  return a;\n}\n\nclass K {\n  run(a: string): void {\n    if (a) {\n    }\n  }\n}\n";
  const c = chunkFile("a.ts", src);
  assert.deepEqual(c.map((x) => [x.symbol, x.startLine, x.endLine]), [["outer", 1, 13], ["K", 15, 15], ["run", 16, 19]]);
});

test("finding 3: fetch refuses paths outside the repo, absolute paths, .git and symlinks that leave", () => {
  const { d, ix } = repo({ "a.py": "x = 1\n" }, true);
  writeFileSync(join(d, "../outside.txt"), "OUTSIDE SECRET\n");
  symlinkSync(join(d, "../outside.txt"), join(d, "link.txt"));
  symlinkSync(join(d, ".."), join(d, "up"));
  for (const spec of ["../outside.txt:1-1", `${join(d, "../outside.txt")}:1-1`, "link.txt:1-1", "up/outside.txt:1-1", ".git/config:1-1"]) {
    const r = fetchEvidence(ix, spec);
    assert.equal(r.lines, null, spec);
    assert.ok(!r.text.includes("SECRET"));
  }
  assert.equal(fetchEvidence(ix, "a.py:1-1").status, "RAW");
});

test("finding 3: the index does not follow symlinks out of the repo, and a pack does not read through one made later", () => {
  const { d, ix } = repo({ "a.py": "x = 1\n", "b.py": "def walrus_two():\n    return 1\n" }, true);
  writeFileSync(join(d, "../outside.txt"), "walrus credential outside\n");
  symlinkSync(join(d, "../outside.txt"), join(d, "link.txt"));
  ix.update();
  assert.deepEqual(paths(ix, "walrus"), ["b.py"]);
  rmSync(join(d, "b.py"));
  symlinkSync(join(d, "../outside.txt"), join(d, "b.py"));
  assert.ok(!buildPack(ix, "walrus", {}).text.includes("credential outside"));
});

test("finding 3: a tracked directory replaced by a symlink to outside is not read", () => {
  const { d, ix } = repo({ "a.py": "x = 1\n", "sub/c.py": "y = 1\n" }, true);
  execFileSync("git", ["add", "."], { cwd: d });
  mkdirSync(join(d, "../far"));
  writeFileSync(join(d, "../far/c.py"), "walrus = 'outside'\n");
  rmSync(join(d, "sub"), { recursive: true });
  symlinkSync(join(d, "../far"), join(d, "sub"));
  ix.update();
  assert.deepEqual(paths(ix, "walrus"), []);
});

test("finding 4: a pack waits while another process writes, instead of failing with 'database is locked'", async () => {
  const { d, ix } = repo({ "a.py": "def koala_fn():\n    return 1\n" });
  ix.close();
  const hold = `const {DatabaseSync}=require("node:sqlite");const db=new DatabaseSync(${JSON.stringify(join(d, ".hfy/index.db"))});db.exec("BEGIN IMMEDIATE");db.exec("INSERT INTO packs(query) VALUES('x')");console.log("held");setTimeout(()=>{db.exec("COMMIT");db.close()},700)`;
  const p = spawn(process.execPath, ["--no-warnings", "-e", hold], { stdio: ["ignore", "pipe", "inherit"] });
  const exited = new Promise((r) => p.once("exit", r));
  await new Promise((r) => p.stdout.once("data", r));
  const r = cli(d, "pack", "koala_fn", "--no-grep");
  await exited;
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /koala_fn/);
});

test("finding 4: two processes updating the same change at once leave one set of rows", async () => {
  const files: Record<string, string> = {};
  for (let i = 0; i < 500; i++) files[`m${i}.py`] = `def f${i}():\n    return ${i}\n`;
  const { d, ix } = repo(files);
  for (const f of Object.keys(files)) writeFileSync(join(d, f), `${files[f]}\ndef extra():\n    return 0\n`);
  const run = (): Promise<number | null> => new Promise((r) => spawn(process.execPath, ["--no-warnings", CLI, "update", "--repo", d], { stdio: "ignore" }).once("exit", r));
  assert.deepEqual(await Promise.all([run(), run(), run(), run()]), [0, 0, 0, 0]);
  assert.equal(ix.totalFiles(), 500);
  assert.equal((ix.db.prepare("SELECT count(*) c FROM fts").get() as { c: number }).c, 1000);
});

test("finding 5: editing the cited one of two identical functions is STALE, not MOVED to the other", () => {
  const f = "def twin_fn():\n    a = 1\n    return a\n";
  const src = `class A:\n    x = 1\n\n${f}\nclass B:\n    y = 2\n\n${f}`;
  const { d, ix } = repo({ "a.py": src });
  const p = buildPack(ix, "twin_fn", { maxRanges: 1 });
  const first = p.items[0]!;
  writeFileSync(join(d, "a.py"), src.replace("    return a\n", "    return a + 999\n"));
  assert.equal(first.start, 4);
  assert.equal(fetchEvidence(ix, first.id, p.packId!).status, "STALE");
  writeFileSync(join(d, "a.py"), `# one more line\n${src}`); // both copies intact, both moved: the cited one is the first
  const m = fetchEvidence(ix, first.id, p.packId!);
  assert.deepEqual([m.status, m.start], ["MOVED", 5]);
});

test("finding 6: a file that turns binary (or UTF-16) loses its old rows", () => {
  const { d, ix } = repo({ "a.py": "def zebra_one():\n    return 1\n", "b.py": "x = 1\n" });
  writeFileSync(join(d, "a.py"), Buffer.from("def zebra_one():\n    return 1\n", "utf16le"));
  ix.update();
  assert.deepEqual(paths(ix, "zebra"), []);
  assert.equal(ix.totalFiles(), 1);
});

test("finding 11: the whole opening section is indexed, also past line 40", () => {
  const lines = Array.from({ length: 170 }, (_, i) => `SETTING_${i} = ${i}`);
  lines[59] = "HIPPO_LIMIT = 7";
  lines[150] = "OTTER_LIMIT = 7";
  const { ix } = repo({ "conf.py": `${lines.join("\n")}\ndef f():\n    return 1\n`, "o.py": "def g():\n    return 2\n" });
  for (const [word, line] of [["hippo", 60], ["otter", 151]] as const) assert.ok(searchIndex(ix, word, {}).hits.some((h) => h.path === "conf.py" && h.start <= line && line <= h.end), word);
});

test("finding 12: an evidence id names the same evidence whichever pack came last; a bare position is refused", () => {
  const { ix } = repo({ "a.py": "def koala_fn():\n    return 1\n", "b.py": "def lemur_fn():\n    return 2\n" });
  const one = buildPack(ix, "koala_fn", { maxRanges: 1 });
  buildPack(ix, "lemur_fn", { maxRanges: 1 });
  const r = fetchEvidence(ix, one.items[0]!.id);
  assert.deepEqual([r.status, r.path], ["OK", "a.py"]);
  assert.equal(fetchEvidence(ix, "E1").lines, null);
  assert.equal(fetchEvidence(ix, "E1", one.packId!).path, "a.py");
});

test("finding 13: the rendered pack, gutters and headings included, stays within the budget", () => {
  const files: Record<string, string> = {};
  for (let i = 0; i < 30; i++) files[`src/m${i}.py`] = Array.from({ length: 5 }, (_, j) => `def koala_${i}_${j}():\n    a = 1\n    b = 2\n    c = 3\n    return a + b + c\n\n`).join("");
  const { ix } = repo(files);
  for (const budget of [400, 700, 1000]) {
    const p = buildPack(ix, "koala", { budget, fill: true, ratio: 0, maxRanges: 100 } as object);
    assert.ok(p.items.length > 1);
    assert.ok(p.text.length / 4 <= budget, `${p.text.length / 4} > ${budget}`);
  }
});

test("finding 15: tie order does not depend on the edit history", () => {
  const files: Record<string, string> = {};
  for (let i = 0; i < 9; i++) files[`m${i}.py`] = "def koala():\n    return 1\n";
  const { d, ix } = repo(files);
  writeFileSync(join(d, "m0.py"), "x = 1\n");
  ix.update();
  writeFileSync(join(d, "m0.py"), files["m0.py"]!);
  ix.update(); // m0 now has the newest row ids
  assert.deepEqual(searchIndex(ix, "koala", { k: 3 }).hits.map((h) => h.path), ["m0.py", "m1.py", "m2.py"]);
});

test("finding 16: a same-size edit with a restored mtime is seen", () => {
  const { d, ix } = repo({ "a.py": "def aaaa_one():\n    return 1\n" });
  const s = statSync(join(d, "a.py"));
  execFileSync("cp", ["-p", join(d, "a.py"), join(d, "../ref")]);
  writeFileSync(join(d, "a.py"), "def bbbb_one():\n    return 1\n");
  execFileSync("touch", ["-r", join(d, "../ref"), join(d, "a.py")]);
  assert.equal(statSync(join(d, "a.py")).mtimeMs, s.mtimeMs);
  ix.update();
  assert.deepEqual(paths(ix, "bbbb"), ["a.py"]);
});

test("finding 16: text far into a long chunk is indexed", () => {
  const { ix } = repo({ "a.json": `{"a":"${"word ".repeat(6000)}", "ostrich": 1}\n`, "o.py": "x = 1\n" });
  assert.deepEqual(paths(ix, "ostrich"), ["a.json"]);
});

test("finding 16: a folder ignored by a parent repo is still indexed", () => {
  const { d } = repo({ ".gitignore": "sub/\n", "sub/a.py": "def ignored_fn():\n    return 1\n" }, true);
  assert.equal(new HfyIndex(join(d, "sub"), join(d, "x.db")).update().files, 1);
});

test("finding 16: the index folder does not show in git status", () => {
  const { d } = repo({ "a.py": "x = 1\n" }, true);
  assert.equal(execFileSync("git", ["status", "--short"], { cwd: d, encoding: "utf8" }).trim(), "?? a.py");
});

test("finding 16: a rename plus a copy is one rename and one new file, never a negative count", () => {
  const { d, ix } = repo({ "a.py": "def q():\n    return 1\n" });
  renameSync(join(d, "a.py"), join(d, "b.py"));
  copyFileSync(join(d, "b.py"), join(d, "c.py"));
  const u = ix.update();
  assert.deepEqual([u.renamed, u.added, u.removed], [1, 1, 0]);
});

test("finding 16: bytes that are not UTF-8 are kept, not replaced", () => {
  const { ix } = repo({ "a.py": Buffer.concat([Buffer.from("def latin_fn():\n    return 'caf"), Buffer.from([0xe9]), Buffer.from("'\n")]) });
  assert.equal(buildPack(ix, "latin_fn", { save: false }).items[0]!.lines[1], "    return 'café'");
});

test("finding 16: words outside ASCII are searchable", () => {
  const { ix } = repo({ "a.py": "def größe_berechnen():\n    return 1\n", "b.py": "# 数据库连接池\ndef pool():\n    return 1\n" });
  assert.deepEqual(paths(ix, "größe"), ["a.py"]);
  assert.deepEqual(paths(ix, "连接池"), ["b.py"]);
});

test("finding 16: the CLI keeps the query after --no-update and rejects a budget that is not a number", () => {
  const { d } = repo({ "a.py": "def koala_fn():\n    return 1\n" });
  const r = cli(d, "pack", "--no-update", "koala_fn");
  assert.equal(r.status, 0);
  assert.match(r.stdout, /def koala_fn/);
  assert.equal(cli(d, "pack", "koala_fn", "--budget", "abc").status, 2);
});

test("finding 16: an unreadable file is skipped, the rest of the update goes on", { skip: process.getuid?.() !== 0 || spawnSync("setpriv", ["--version"]).status !== 0 ? "needs root and setpriv" : false }, () => {
  const { d } = repo({ "a.py": "x = 1\n", "b.py": "y = 1\n" });
  execFileSync("chmod", ["000", join(d, "a.py")]);
  execFileSync("chmod", ["-R", "a+rx", join(d, ".."), ...["b.py"].map((f) => join(d, f))]);
  execFileSync("chmod", ["000", join(d, "a.py")]);
  const db = join(mkdtempSync(join(tmpdir(), "hfy-nb-")), "x.db");
  execFileSync("chmod", ["777", dirname(db)]);
  const r = spawnSync("setpriv", ["--reuid=65534", "--clear-groups", process.execPath, "--no-warnings", CLI, "index", "--repo", d, "--db", db], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(JSON.parse(r.stdout).files, 1);
});

test("finding 16: a match on one line longer than the budget is named, not silently dropped", () => {
  const { ix } = repo({ "a.js": `var giraffe=1;${"a();".repeat(75000)}\n`, "b.js": "function other(){\n return 1;\n}\n" });
  const p = buildPack(ix, "giraffe", { save: false });
  assert.match(p.text, /too long for the budget, not shown: a\.js:1-1/);
  assert.ok(p.text.length / 4 <= 8000);
});
