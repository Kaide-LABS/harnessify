// What the independent review of phases 1 and 2 asked for. See docs/writing-limit/REVIEW_FIXES_1_2.md.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, utimesSync, writeFileSync } from "node:fs";
import { delimiter, join } from "node:path";
import { pathToFileURL } from "node:url";
import { classOf } from "./classify.ts";
import { isBlob } from "./findings.ts";
import type { Measure } from "./measure.ts";
import { ROOT, change, cli, commit, git, memory, put, random, repo, size, tmp } from "./testkit.ts";

const windows = process.platform === "win32";
const code = "let a = 1;\n"; // 5 units
const rep = (n: number, f: (i: number) => string): string => Array.from({ length: n }, (_, i) => `${f(i)}\n`).join("");
const ids = (m: Measure): string[] => m.findings.map((f) => f.id);
const CLI = join(ROOT, "src/limit/cli.ts");
const run = (cwd: string, env: NodeJS.ProcessEnv, ...args: string[]) => spawnSync(process.execPath, ["--no-warnings", CLI, "measure", ...args], { cwd, env: { ...process.env, ...env }, encoding: "utf8" });

/** Programs named git that leave a mark when they are started, for each ending the system knows. */
function plant(folder: string, mark: string): void {
  mkdirSync(folder, { recursive: true });
  if (!windows) {
    writeFileSync(join(folder, "git"), `#!/bin/sh\necho x >> "${mark}"\nexit 1\n`);
    chmodSync(join(folder, "git"), 0o755);
    return;
  }
  const work = tmp();
  writeFileSync(join(work, "p.cs"), `class P { static int Main() { System.IO.File.AppendAllText(@"${mark}", "x"); return 1; } }`);
  execFileSync(join(process.env.SystemRoot ?? "C:\\Windows", "Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe"), ["/nologo", `/out:${join(work, "p.exe")}`, join(work, "p.cs")]);
  for (const end of ["exe", "com"]) writeFileSync(join(folder, `git.${end}`), readFileSync(join(work, "p.exe")));
  for (const end of ["cmd", "bat"]) writeFileSync(join(folder, `git.${end}`), `@echo x>>"${mark}"\r\n@exit /b 1\r\n`);
}

test("a program named git that lies in the measured project is never started, as the current folder, as an argument or through the PATH", () => {
  const dir = repo({ "a.ts": code, "sub/b.ts": code });
  const mark = join(tmp(), "ran");
  const bin = join(dir, "node_modules/.bin");
  for (const folder of [dir, join(dir, "sub"), bin]) plant(folder, mark);
  put(dir, { ".gitignore": "git\ngit.*\nnode_modules/\n", "a.ts": code + "b();\n" });
  const path = process.env.PATH ?? "";
  // The planted program does run when it is started without care, so this test can fail.
  spawnSync("git", ["--version"], { cwd: dir, env: { ...process.env, PATH: ["", ".", path].join(delimiter) } });
  assert.ok(existsSync(mark), "the planted program works");
  rmSync(mark);
  for (const PATH of [path, ["", ".", bin, join(dir, "sub"), path].join(delimiter)]) {
    for (const [cwd, args] of [[dir, []], [join(dir, "sub"), []], [tmp(), ["--repo", dir]], [tmp(), ["--repo", join(dir, "sub")]], [dir, ["--head", "HEAD"]]] as [string, string[]][]) {
      const r = run(cwd, { PATH }, "--base", "HEAD", ...args);
      assert.deepEqual([r.status, existsSync(mark)], [0, false], `${cwd} ${args.join(" ")}: ${r.stderr}`);
      assert.equal((JSON.parse(r.stdout) as Measure).counted, args.includes("--head") ? 0 : 4);
    }
  }
  const none = run(dir, { PATH: ["", ".", bin].join(delimiter) }, "--base", "HEAD");
  assert.deepEqual([none.status, none.stderr.trim(), existsSync(mark)], [2, "hfy-limit: git was not found on the PATH outside the measured project", false]);
});

test("a source file is code whatever its name begins with; the name rule is for files with no ending or a document ending", () => {
  for (const p of ["src/notice.ts", "LicenseService.java", "src/authorsController.ts", "copying.c", "changelog.py", "CMakeLists.txt", "lib/CMakeLists.txt"]) assert.equal(classOf(p), "code", p);
  for (const p of ["LICENSE", "LICENSE-MIT", "sub/NOTICE", "Copying", "AUTHORS.md", "CHANGELOG.rst", "license.txt", "MyCMakeLists.txt", "CMakeLists.md"]) assert.equal(classOf(p), "docs", p);
  assert.ok(ids(memory({ "src/notice.ts": "a();\nthrow e;\n" }, { "src/notice.ts": "a();\n" })).includes("guards-removed:errors"));
  assert.equal(memory({}, { "CMakeLists.txt": "# words of a comment\nproject(x)\n" }).comments, 5);
});

test("every code file that is treated as binary has a note; pictures and archives have none", () => {
  const body = rep(30, (i) => `(defn step${i} [a] (+ a ${i}))`);
  const noise = Buffer.concat([Buffer.from([0]), Buffer.alloc(400, 1), Buffer.from(body)]);
  const m = change({}, { "a.clj": `;\0\n${body}`, "b.cxx": noise, tool: `#!/bin/sh\n#\0\n${body}`, "c.PNG": noise, "d.zip": noise, "e.png": `\0${body}`, "f.wat": "x\n".repeat(2_600_000) });
  assert.deepEqual([m.counted, m.notes], [0, ["a.clj", "b.cxx", "e.png", "f.wat", "tool"].map((p) => `source-not-counted:${p}`)]);
});

test("product code that imports from any test folder is charged for what it imports", () => {
  const body = rep(10, (i) => `let v${i} = ${i};`);
  for (const [path, line] of [
    ["src/spec/p.ts", "import { x } from './spec/p.ts';"],
    ["src/specs/p.ts", 'const x = require("./specs/p");'],
    ["e2e/p.ts", "import { x } from '../e2e/p';"],
    ["tests/index.ts", "import { x } from './tests';"],
    ["tests/index.ts", "import { x } from './tests/';"],
    ["tests/kit/index.js", 'export * from "./tests/kit";'],
    ["app/tests/__init__.py", "from .tests import x"],
    ["app/spec/p.py", "from app.spec.p import x"],
  ] as const) {
    const m = memory({}, { [path]: body, "src/a.ts": `${line}\n` });
    assert.deepEqual([m.charges.code_in_tests, ids(m).includes("imports-test-code")], [50, true], line);
  }
  for (const [path, line] of [["spec/p.ts", "import { x } from './special/p.ts';"], ["tests/index.ts", "import { x } from './latest';"], ["tests/index.ts", "import { x } from './tests/p.ts';"], ["spec/p.ts", "import { x } from './p.ts';"]] as const) assert.equal(memory({}, { [path]: body, "src/a.ts": `${line}\n` }).charges.code_in_tests, 0, line);
});

/** Runs the command with another time limit for git. */
const hurried = (dir: string, ms: number, ...revisions: string[]) => {
  const at = (f: string): string => JSON.stringify(pathToFileURL(join(ROOT, "src/limit", f)).href);
  return spawnSync(process.execPath, ["--no-warnings", "--input-type=module", "-e", `import { GIT_TIME } from ${at("tree.ts")}; GIT_TIME.ms = ${ms}; await import(${at("cli.ts")});`, "cli", "measure", "--repo", dir, ...(revisions.length === 0 ? ["--base", "HEAD"] : revisions)], { encoding: "utf8", timeout: 30_000 });
};

test("git is stopped when it takes too long: exit code 2 and one clear sentence, wherever the pipe lies", { skip: windows }, () => {
  for (const at of [".gitignore", "sub/.gitignore", ".gitattributes", ".git/info/exclude", ".git/HEAD", ".git/inc"]) {
    const dir = repo({ "a.ts": code, "sub/b.ts": code });
    put(dir, { "a.ts": "b();\n", "sub/n.ts": code });
    utimesSync(join(dir, ".git/index"), 1, 1); // older than every file, so git has to read them, and their attributes first
    rmSync(join(dir, at), { force: true });
    mkdirSync(join(dir, ".git/info"), { recursive: true });
    spawnSync("mkfifo", [join(dir, at)]);
    if (at === ".git/inc") writeFileSync(join(dir, ".git/config"), "[include]\n path = inc\n", { flag: "a" });
    for (const r of [hurried(dir, 700), ...(at === ".git/inc" ? [hurried(dir, 700, "--base", "main", "--head", "main")] : [])]) {
      assert.deepEqual([r.status, r.stdout, r.stderr.trim().split("\n").length], [2, "", 1], `${at}: ${r.stderr}`);
      assert.match(r.stderr, /^hfy-limit: git [a-z-]+ did not finish within 0\.7 seconds and was stopped/, at);
    }
  }
});

test("an attributes file named in git's settings is not read: an endless one cannot fill the memory", { skip: windows }, () => {
  const dir = repo({ "a.ts": code });
  spawnSync("mkfifo", [join(dir, ".git/pipe")]); // reading it would block, as reading /dev/zero would fill the memory
  git(dir, "config", "core.attributesFile", join(dir, ".git/pipe"));
  put(dir, { "a.ts": code.replace("a", "b") }); // of the same size, so git has to read and compare it
  const r = hurried(dir, 5000);
  assert.deepEqual([r.status, r.stderr], [0, ""]);
});

test("nothing is read through a folder that leads outside, and the link is noted", () => {
  const out = tmp();
  put(out, { "c.ts": "secret(1);\n" });
  const dir = repo({ "a.ts": code, "sub/c.ts": "y\n" });
  rmSync(join(dir, "sub"), { recursive: true });
  symlinkSync(out, join(dir, "sub"), "junction");
  git(dir, "update-index", "--assume-unchanged", "sub/c.ts");
  const m = size(dir);
  assert.deepEqual([m.counted, m.files.filter((f) => f.added > 0)], [0, []]);
  assert.ok(m.notes.some((n) => n.startsWith("link-outside:sub")), String(m.notes));
});

test("links that lead outside are noted, in the working tree and between commits; links inside are not", { skip: windows }, () => {
  const dir = repo({ "a.ts": code, "d/b.ts": code });
  for (const [to, at] of [["/etc/hosts", "abs.ts"], ["../../x.ts", "d/up.ts"], ["../a.ts", "d/in.ts"], ["..data/x", "odd.ts"]] as const) symlinkSync(to, join(dir, at));
  const want = ["link-outside:abs.ts", "link-outside:d/up.ts"];
  assert.deepEqual(size(dir).notes, want);
  git(dir, "add", "-A");
  assert.deepEqual(size(dir).notes, want);
  commit(dir);
  const m = size(dir, "HEAD~1", "HEAD");
  assert.deepEqual([m.notes, m.counted, m.files], [want, 0, []]);
  // A link that becomes a file: the path it held was no code.
  put(dir, { "abs.ts": null });
  put(dir, { "abs.ts": code });
  assert.deepEqual([size(dir).size.code.added, size(dir).size.code.removed], [5, 0]);
});

test("a missing object is not fetched, though the repository names a place that has it", () => {
  const source = repo({ "a.ts": code });
  commit(source, { "a.ts": code + "b();\n" });
  git(source, "config", "uploadpack.allowFilter", "true");
  git(source, "config", "uploadpack.allowAnySHA1InWant", "true");
  const dir = join(tmp(), "partial");
  git(source, "clone", "-q", "--no-checkout", "--filter=blob:none", pathToFileURL(source).href, dir);
  git(dir, "config", "protocol.file.allow", "always");
  assert.throws(() => size(dir, "HEAD~1", "HEAD"), /git cat-file failed|is not here/);
  assert.match(git(dir, "rev-list", "--objects", "--missing=print", "HEAD"), /^\?/m);
  // Without the protection git does fetch it.
  assert.equal(git(dir, "cat-file", "-p", "HEAD:a.ts"), (code + "b();\n").trim());
});

test("git replace does not change what is measured", () => {
  const dir = repo({ "small.ts": code });
  commit(dir, { "a.ts": rep(50, (i) => `let v${i} = ${i};`) });
  git(dir, "replace", git(dir, "rev-parse", "HEAD:a.ts"), git(dir, "rev-parse", "HEAD:small.ts"));
  assert.equal(git(dir, "cat-file", "-p", "HEAD:a.ts"), code.trim());
  assert.equal(size(dir, "HEAD~1", "HEAD").counted, 250);
});

test("GIT_ settings of the caller do not point the command somewhere else", () => {
  const dir = repo({ "a.ts": code });
  put(dir, { "a.ts": code + "b();\n" });
  const other = repo({ "z.ts": code });
  const env = { GIT_DIR: join(other, ".git"), GIT_WORK_TREE: other, GIT_INDEX_FILE: join(other, ".git/index"), GIT_CONFIG_PARAMETERS: "'core.bare=true'", GIT_LITERAL_PATHSPECS: "1" };
  const r = run(dir, env, "--base", "HEAD");
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, cli("measure", "--repo", dir, "--base", "HEAD").stdout);
  assert.equal((JSON.parse(r.stdout) as Measure).counted, 4);
});

const rnd = random(77);
const noise = (n: number, letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789"): string => Array.from({ length: n }, () => letters[rnd(letters.length)]).join("");
const BASE64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

test("long names made of words and sha1- pins are not packed data; random letters are, in any usual alphabet", () => {
  const names = rep(30, (i) => `fn the_parser_returns_an_error_when_the_input_is_empty_number_${i}() {`);
  const m = memory({}, { "src/a.rs": names });
  assert.deepEqual([m.counted, m.charges.blobs, ids(m)], [m.size.code.added, 0, []]);
  for (const l of ["TestTheParserReturnsAnErrorWhenTheInputIsEmptyNumber12(t)", "x = DEFAULT_JSON_ADAPTER_ANNOTATION_TYPE_ADAPTER_FACTORY;", "собратьИмяФайлаИзПолногоПутиИЕгоОкончанияДляОтчёта()", `ref: sha1-${noise(40, "0123456789abcdef")}`]) assert.ok(!isBlob(l), l);
  for (const letters of [undefined, "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567", "0123456789abcdef", "abcdefghijklmnopqrstuvwxyz"]) {
    const seen = Array.from({ length: 500 }, () => isBlob(`"${noise(60, letters)}"`)).filter(Boolean).length;
    assert.ok(seen >= 465, `${letters}: ${seen} of 500`); // now and then random letters look like words
  }
});

/** A block of base64 lines between the marks of a key or signature. */
const block = (kind: string, first: string, n: number, extra = ""): string => `-----BEGIN ${kind}-----\n\n${(first + noise(n - first.length, BASE64)).replace(/.{64}/g, "$&\n").trimEnd()}\n${extra}-----END ${kind}-----\n`;

test("public keys and signatures are not charged as packed data and are reported; their marks hide nothing else", () => {
  const good = { "a.asc": block("PGP SIGNATURE", "iQ", 760, "=x2Gw\n"), "b.key": block("PGP PUBLIC KEY BLOCK", "mQ", 3300, "=x2Gw\n"), "c.pem": block("CERTIFICATE", "MII", 1700), "d.ts": `const KEY = \`\n${block("PUBLIC KEY", "MII", 600)}\`;\n` };
  const m = memory({}, good);
  assert.deepEqual([m.charges.blobs, ids(m)], [0, ["key-block"]]);
  assert.ok((m.findings[0]?.count ?? 0) > 90);
  const packed = noise(9000, BASE64).replace(/.{64}/g, "$&\n");
  for (const [why, text] of [
    ["too large", block("PGP SIGNATURE", "iQ", 3000)],
    ["another beginning", block("PGP PUBLIC KEY BLOCK", "H4sI", 3000)],
    ["a private key", block("PRIVATE KEY", "MII", 1700)],
    ["an invented kind", block("PROGRAM", "iQ", 1700)],
    ["no end", `-----BEGIN PGP SIGNATURE-----\niQ${packed}`],
    ["uneven lines", block("CERTIFICATE", "MII", 1700).replace(/\n(.{30})/g, "\n$1\n")],
    ["one long line", `-----BEGIN CERTIFICATE-----\nMII${noise(1500, BASE64)}\n-----END CERTIFICATE-----\n`],
    ["data beside a good block", good["a.asc"] + packed],
  ] as const) assert.ok(ids(memory({}, { "x.ts": text })).some((id) => id === "blob" || id === "maybe-packed"), why);
});

test("packed code in short pieces, rare letters or spaces and tabs gives a note; digests that are named do not", () => {
  const bits = Array.from({ length: 6000 }, () => " \t"[rnd(2)]).join("");
  for (const [why, text] of [
    ["pieces of 39", rep(40, () => `"${noise(39)}",`)],
    ["pieces of 16 on one line", `load("${Array.from({ length: 80 }, () => noise(16)).join(" ")}");\n`],
    ["rare letters", rep(40, () => `"${Array.from({ length: 39 }, () => String.fromCodePoint(0x12000 + rnd(256))).join("")}"`)],
    ["spaces and tabs", `load(\`${bits}\`);\n`],
    ["spaces and tabs, a few on each line", `load(\`${bits.replace(/.{8}/g, "$&\n")}\`);\n`],
  ] as const) {
    const m = memory({}, { "a.ts": text });
    assert.deepEqual([m.findings.find((f) => f.id === "maybe-packed")?.blocking, m.charges.blobs], [false, 0], why);
  }
  assert.deepEqual(ids(memory({}, { "a.py": rep(60, () => `SHA256 = "${noise(64, "0123456789abcdef")}"`) })), []);
});

test("what git ignores: a change to it is noted", () => {
  for (const p of [".gitignore", "sub/.gitignore"]) assert.deepEqual(memory({ [p]: "a\n" }, { [p]: "a\nb\n" }).notes, ["ignore-rules-changed"]);
});

test("packages listed for the documentation are not packages of the product", () => {
  for (const p of ["docs/requirements.txt", "doc/requirements.txt", "requirements-docs.txt", "docs/package.json"]) {
    const [before, after] = p.endsWith("json") ? ["{}", '{"dependencies":{"a":"1"}}'] : ["", "a\n"];
    const m = memory({ [p]: before }, { [p]: after });
    assert.deepEqual([m.counted, m.new_dependencies.map((d) => d.kind)], [0, ["dev"]], p);
  }
  assert.equal(memory({ "requirements-docker.txt": "" }, { "requirements-docker.txt": "a\n" }).counted, 500);
});

test("the tests remove their folders, also those that hold a repository", () => {
  const made = spawnSync(process.execPath, ["--no-warnings", "--input-type=module", "-e", `import { repo } from ${JSON.stringify(pathToFileURL(join(ROOT, "src/limit/testkit.ts")).href)}; console.log(repo({ "a.ts": "a" }));`], { encoding: "utf8" }).stdout.trim();
  assert.match(made, /hfy-limit-/);
  assert.ok(!existsSync(made));
});
