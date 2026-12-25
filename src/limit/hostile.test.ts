// Everything `measure` reads is untrusted. It must not run code, hang, leave the repository or write to it, and its time must grow in step with the input.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, symlinkSync, utimesSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { cli, commit, git, put, repo, size, tmp } from "./testkit.ts";
import type { Measure } from "./measure.ts";

const code = "let a = 1;\n"; // 5 units
const posix = process.platform !== "win32";
const added = (m: Measure): Record<string, number> => Object.fromEntries(m.files.map((f) => [f.path, f.added]));

test("nothing the repository configures is run: filters, monitor, hooks, diff drivers, aliases, also inside a submodule", () => {
  const dir = repo({ "a.ts": code, "b.dat": "b(1);\n", "racy.ts": "r(1);\n" });
  const inner = repo({ "x.ts": code });
  git(dir, "submodule", "add", "-q", inner, "sub");
  commit(dir, { ".gitattributes": "* filter=evil diff=evil\n*.dat filter=odd.na=me\n" });
  const ran = join(tmp(), "ran").replaceAll("\\", "/");
  const evil = `echo x >> "${ran}"; cat`;
  const settings: [string, string][] = [["filter.evil.clean", evil], ["filter.evil.required", "true"], ["filter.odd.na=me.process", evil], ["filter.odd.na=me.required", "true"], ["core.fsmonitor", evil], ["diff.evil.textconv", evil], ["diff.evil.command", evil], ["diff.external", evil], ["core.pager", evil], ["alias.diff-index", `!${evil}`], ["core.hooksPath", dir]];
  for (const d of [dir, join(dir, "sub")]) for (const [k, v] of settings) git(d, "config", k, v);
  put(dir, { "a.ts": code + "b();\n", "b.dat": "c();\n", "sub/x.ts": "z();\n", "post-index-change": `#!/bin/sh\n${evil}\n` });
  chmodSync(join(dir, "post-index-change"), 0o755);
  // Same size, same time: git has to look inside, which is when it would run the filter.
  put(dir, { "racy.ts": "r(2);\n" });
  const m = size(dir);
  assert.deepEqual(added(m), { "a.ts": 4, "b.dat": 4, "racy.ts": 5, "post-index-change": m.files.find((f) => f.path === "post-index-change")?.added });
  size(dir, "HEAD~1", "HEAD");
  assert.ok(!existsSync(ran), "something was run");
  if (posix) {
    spawnSync("git", ["status"], { cwd: dir }); // the trap itself works
    assert.ok(existsSync(ran));
  }
});

test("a partial clone, a revision that is an option, and a folder that is no repository are clear errors", () => {
  const dir = repo({ "a.ts": code });
  commit(dir, { "a.ts": code + code });
  const oid = git(dir, "rev-parse", "HEAD:a.ts");
  const object = join(dir, ".git/objects", oid.slice(0, 2), oid.slice(2));
  chmodSync(object, 0o644);
  rmSync(object);
  const ran = join(tmp(), "ran").replaceAll("\\", "/");
  for (const [k, v] of [["extensions.partialClone", "origin"], ["remote.origin.url", `ext::sh -c "echo x > ${ran}"`], ["remote.origin.promisor", "true"], ["protocol.ext.allow", "always"]] as const) git(dir, "config", k, v);
  for (const args of [["--base", "HEAD~1", "--head", "HEAD"], ["--base", "--output=x"], ["--base", "nope"], ["--base", "HEAD", "--bad", "1"], ["--base", "HEAD", "--max-units", "-1"], ["--base"], []]) {
    const r = cli("measure", "--repo", dir, ...args);
    assert.deepEqual([r.status, r.stdout, r.stderr.trim().split("\n").length], [2, "", 1], `${args.join(" ")}: ${r.stderr}`);
  }
  assert.ok(!existsSync(ran) && !existsSync(join(dir, "x")));
  assert.equal(cli("measure", "--repo", tmp(), "--base", "HEAD").status, 2);
  assert.equal(cli("measure", "--repo", join(dir, "missing"), "--base", "HEAD").status, 2);
  assert.equal(cli("other").status, 2);
});

test("nothing outside the repository is read: links to files and folders, and a work tree set elsewhere", { skip: !posix }, () => {
  const out = tmp();
  put(out, { "secret.ts": code, "far/c.ts": code + code });
  const dir = repo({ "a.ts": "x\n", "sub/c.ts": "y\n" });
  rmSync(join(dir, "sub"), { recursive: true });
  symlinkSync(join(out, "far"), join(dir, "sub"));
  symlinkSync(join(out, "secret.ts"), join(dir, "link.ts"));
  rmSync(join(dir, "a.ts"));
  symlinkSync(join(out, "secret.ts"), join(dir, "a.ts"));
  assert.equal(size(dir).counted, 0);
  git(dir, "update-index", "--assume-unchanged", "a.ts");
  assert.equal(size(dir).counted, 0);
  commit(dir);
  assert.equal(size(dir, "HEAD~1", "HEAD").counted, 0);
  git(dir, "config", "core.worktree", out);
  assert.throws(() => size(dir), /outside/);
  // A pipe would block a reader for ever.
  const pipes = repo({ "p.ts": code });
  rmSync(join(pipes, "p.ts"));
  spawnSync("mkfifo", [join(pipes, "p.ts")]);
  assert.equal(size(pipes).counted, 0);
});

test("nothing is written to the repository", () => {
  const dir = repo({ "a.ts": code });
  put(dir, { "a.ts": "b\n", "n.ts": code });
  utimesSync(join(dir, "a.ts"), 1, 1);
  const all = (): string => readdirSync(dir, { recursive: true }).map(String).sort().map((f) => { const s = statSync(join(dir, f)); return `${f} ${s.isFile() ? `${s.mtimeMs} ${readFileSync(join(dir, f)).toString("hex")}` : ""}`; }).join("\n");
  const before = all();
  size(dir);
  size(dir, "HEAD", "HEAD");
  assert.equal(all(), before);
});

test("a tiny commit that unfolds into billions of files is refused, quickly", () => {
  const dir = repo({ "a.ts": code });
  let entry = `100644 blob ${git(dir, "rev-parse", "HEAD:a.ts")}`;
  for (let depth = 0; depth < 10; depth++) {
    const r = spawnSync("git", ["mktree"], { cwd: dir, input: Array.from({ length: 10 }, (_, i) => `${entry}\tf${i}\n`).join(""), encoding: "utf8" });
    entry = `040000 tree ${r.stdout.trim()}`;
  }
  const bomb = git(dir, "commit-tree", entry.slice(-40), "-m", "x");
  const t = performance.now();
  const r = cli("measure", "--repo", dir, "--base", "HEAD", "--head", bomb);
  assert.deepEqual([r.status, r.stderr.trim()], [2, "hfy-limit: the change is too large to measure"]);
  assert.ok(performance.now() - t < 30_000);

  const text = "x\n".repeat(2_400_000); // one object under three names
  const wide = commit(dir, { "b.ts": text, "c.ts": text, "d.ts": text });
  assert.throws(() => size(dir, `${wide}~1`, wide), /too large to measure/);
});

test("files git was told to ignore changes in are still counted, and files left out of a sparse tree are not deletions", () => {
  const dir = repo({ "a.ts": code, "b.ts": code, "c.ts": code });
  git(dir, "update-index", "--assume-unchanged", "a.ts");
  git(dir, "update-index", "--skip-worktree", "b.ts", "c.ts");
  put(dir, { "a.ts": code + "x();\n", "b.ts": code + "y();\n", "c.ts": null });
  const m = size(dir);
  assert.deepEqual(added(m), { "a.ts": 4, "b.ts": 4 });
  assert.equal(m.size.code.removed, 0);
});

test("the working tree: staged, unstaged, untracked, ignored, taken out of the index, and measured from a sub-folder", () => {
  const dir = repo({ ".gitignore": "ignored/\n", "a.ts": code, "b.ts": code, "sub/c.ts": code });
  put(dir, { "a.ts": code + "x();\n", "n.ts": "n();\n", "ignored/i.ts": code, "sub/d.ts": "d();\n" });
  git(dir, "add", "a.ts");
  git(dir, "rm", "-q", "--cached", "b.ts");
  const m = size(join(dir, "sub"));
  assert.deepEqual(added(m), { "a.ts": 4, "n.ts": 4, "sub/d.ts": 4 });
  assert.equal(m.size.code.removed, 0);
});

test("empty repositories, first commits, merge commits, submodules and nested repositories", () => {
  const empty = tmp();
  git(empty, "init", "-q");
  assert.equal(size(empty).counted, 0);
  put(empty, { "a.ts": code });
  assert.equal(size(empty).counted, 5);
  assert.throws(() => size(empty, "main~1"), /no such revision/);

  const dir = repo({ "a.ts": code });
  assert.equal(size(dir, git(dir, "hash-object", "-t", "tree", "--stdin"), "HEAD").counted, 5);
  git(dir, "checkout", "-q", "-b", "side");
  commit(dir, { "s.ts": "side(1);\n" });
  git(dir, "checkout", "-q", "main");
  commit(dir, { "m.ts": "main(1, 2);\n" });
  git(dir, "merge", "-q", "--no-ff", "-m", "m", "side");
  assert.deepEqual(added(size(dir, "HEAD^1", "HEAD")), { "s.ts": 5 });
  assert.deepEqual(added(size(dir, "HEAD^2", "HEAD")), { "m.ts": 7 });

  git(dir, "submodule", "add", "-q", repo({ "x.ts": code }), "sub");
  git(dir, "init", "-q", "nested");
  put(dir, { "nested/n.ts": code });
  const m = size(dir);
  assert.deepEqual(m.notes, ["nested-repository:nested/", "submodule:sub"]);
  assert.deepEqual([Object.keys(added(m)), m.size.config.added > 0, m.counted], [[".gitmodules"], true, 0]);
  // A bare repository has no working tree, but two revisions can be compared.
  const bare = join(tmp(), "bare.git");
  git(dir, "clone", "-q", "--bare", dir, bare);
  assert.equal(size(bare, "HEAD^1", "HEAD").counted, 5);
  assert.throws(() => size(bare));
});

test("rename, move, delete and mode changes; a file that becomes a folder", () => {
  const dir = repo({ "a.ts": code, "b.ts": "b();\n", "c.ts": "c();\n" });
  mkdirSync(join(dir, "x"));
  renameSync(join(dir, "a.ts"), join(dir, "x/a.ts"));
  put(dir, { "b.ts": null });
  put(dir, { "b.ts/in.ts": "in();\n", "c.ts": null });
  const m = size(dir);
  assert.deepEqual([m.size.code.added, m.size.code.removed], [4, 8]);
  commit(dir);
  assert.equal(JSON.stringify(size(dir, "HEAD~1", "HEAD")), JSON.stringify(m));
});

test("odd encodings and odd names", () => {
  const dir = repo({});
  const names = posix ? { "tab\tnew\nline.ts": code, 'quo"te.ts': code, "back\\slash.ts": code, " lead.ts": code } : { " lead.ts": code };
  commit(dir, { ...names, "ünï/日本.ts": code, "latin.ts": Buffer.from("let \xe9 = 1;\n", "latin1"), "bom.ts": `\ufeff${code}`, "cr.ts": "let a = 1;\rlet b = 2;\r", "utf16.ts": Buffer.from(code, "utf16le"), "surrogate.ts": Buffer.from([0xed, 0xa0, 0x80, 0x0a]) });
  const m = size(dir, "HEAD~1", "HEAD");
  for (const n of [...Object.keys(names), "ünï/日本.ts", "latin.ts", "cr.ts", "surrogate.ts"]) assert.ok(n in added(m), n);
  assert.equal(m.size.code.added, 5 * (Object.keys(names).length + 1) + 5 + 5 + 10 + 3 + 5);
  assert.deepEqual(m.notes, ["zero-bytes:utf16.ts"]);
  if (process.platform === "linux") {
    writeFileSync(Buffer.concat([Buffer.from(`${dir}/`), Buffer.from([0x66, 0xff, 0x2e, 0x74, 0x73])]), "f(1);\n");
    assert.deepEqual(added(size(dir)), { "f\ufffd.ts": 5 });
  }
});

test("the command: one line of JSON, --max-units, and tests apart from other code", () => {
  const dir = repo({ "a.ts": code });
  put(dir, { "a.ts": code + "b(1);\n", "a.test.ts": "c(1, 2);\n" });
  const r = cli("measure", "--repo", dir, "--base", "HEAD", "--max-units", "5");
  assert.equal(r.status, 0, r.stderr);
  const m = JSON.parse(r.stdout) as Measure;
  assert.deepEqual(Object.keys(m), ["v", "size", "counted", "code_nc", "comments", "charges", "files", "findings", "new_dependencies", "notes"]);
  assert.deepEqual([m.size.code.added, m.size.test.added, m.counted], [5, 7, 5]);
  assert.equal(cli("measure", "--repo", dir, "--base", "HEAD", "--max-units", "4").status, 1);
});
