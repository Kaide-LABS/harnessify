// The plain commands `index`, `update`, `pack`, `fetch` and `stats` as a person types them: nothing is left behind by a slip, and what goes wrong is one sentence.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { HfyIndex } from "./index.ts";
import { buildPack } from "./pack.ts";

const CLI = fileURLToPath(new URL("./cli.ts", import.meta.url));
const folder = (): string => realpathSync.native(mkdtempSync(join(tmpdir(), "hfy-plain-")));
function hfy(cwd: string, args: string[], how: { uid?: number; gid?: number } = {}): { status: number | null; out: string; err: string } {
  const env: NodeJS.ProcessEnv = { ...process.env, XDG_STATE_HOME: join(cwd, "no state"), HFY_DB: undefined, NODE_TEST_CONTEXT: undefined };
  const r = spawnSync(process.execPath, ["--no-warnings", CLI, ...args], { cwd, env, encoding: "utf8", ...how });
  return { status: r.status, out: r.stdout, err: r.stderr };
}
const oneSentence = (r: { status: number | null; err: string }, want: RegExp): void => {
  assert.equal(r.status, 2, r.err);
  assert.match(r.err, want);
  assert.equal(r.err.trimEnd().split("\n").length, 1, r.err);
};

test("a word that is no command leaves nothing in the folder", () => {
  for (const args of [["help"], ["idnex"], ["pack"], ["fetch"]]) {
    const dir = folder();
    const r = hfy(dir, args);
    assert.equal(r.status, 2);
    assert.match(r.err, /usage: hfy/);
    assert.deepEqual(readdirSync(dir), [], args.join(" "));
  }
});

test("a mistyped --repo is refused and not made", () => {
  const dir = folder();
  writeFileSync(join(dir, "a.js"), "function a() {}\n");
  for (const args of [["index"], ["update"], ["stats"], ["pack", "a"], ["fetch", "a.js:1-1"]]) {
    oneSentence(hfy(dir, [...args, "--repo", join(dir, "my projcet")]), /there is no folder .*my projcet/);
    oneSentence(hfy(dir, [...args, "--repo", join(dir, "a.js")]), /there is no folder .*a\.js/);
    assert.deepEqual(readdirSync(dir), ["a.js"], args.join(" "));
  }
});

test("a damaged index: each command names the file to delete, without a trace of the program", () => {
  const dir = folder();
  writeFileSync(join(dir, "a.js"), "export function alpha() {\n  return 1;\n}\n".repeat(400));
  assert.equal(hfy(dir, ["index"]).status, 0);
  const file = join(dir, ".hfy", "index.db");
  const good = readFileSync(file);
  const bad = Buffer.from(good);
  bad.fill(0xad, 4096); // the first page stands, so it opens
  for (const bytes of [Buffer.alloc(5000, 7), bad])
    for (const args of [["index"], ["stats"], ["pack", "alpha"]]) {
      writeFileSync(file, bytes);
      oneSentence(hfy(dir, args), /the index .*index\.db is damaged\. Delete this file/);
    }
});

test("a file that was named with --db and is no index: nobody is told to just delete it", () => {
  const dir = folder();
  const letter = join(dir, "letter.txt");
  writeFileSync(letter, "Dear reader, this is a letter and no index.\n".repeat(200));
  const before = readFileSync(letter);
  oneSentence(hfy(dir, ["index", "--db", letter]), /letter\.txt is damaged or is no index of hfy\. If hfy made it, delete it/);
  assert.deepEqual(readFileSync(letter), before);
});

test("without a repository, a folder that can not be read does not stop the rest", { skip: process.platform === "win32" && "Windows has no such rights" }, () => {
  const dir = folder();
  writeFileSync(join(dir, "a.js"), "export function alpha() {}\n");
  mkdirSync(join(dir, "data"));
  writeFileSync(join(dir, "data", "b.js"), "export function beta() {}\n");
  mkdirSync(join(dir, ".hfy"));
  for (const d of [dir, join(dir, ".hfy")]) chmodSync(d, 0o777);
  chmodSync(join(dir, "data"), 0);
  const r = hfy(dir, ["index"], process.getuid?.() === 0 ? { uid: 65534, gid: 65534 } : {}); // root may read everything
  chmodSync(join(dir, "data"), 0o755);
  assert.equal(r.status, 0, r.err);
  assert.equal(JSON.parse(r.out).files, 1);
  assert.ok(existsSync(join(dir, ".hfy", "index.db")));
});

test("a pack for which nothing was searched says so", () => {
  const dir = folder();
  writeFileSync(join(dir, "a.go"), "package a\n\nfunc New() int {\n\treturn 1\n}\n");
  const ix = new HfyIndex(dir, join(dir, ".hfy/index.db"));
  ix.update();
  assert.match(buildPack(ix, "New").text, /nothing was searched: .*"New\(\)"/);
  assert.match(buildPack(ix, "New()").text, /definitions of New: 1 found, shown/);
  assert.doesNotMatch(buildPack(ix, "New()").text, /nothing was searched/);
  assert.doesNotMatch(buildPack(ix, "zebra").text, /nothing was searched/); // a word that stands nowhere was searched
  ix.close();
});
