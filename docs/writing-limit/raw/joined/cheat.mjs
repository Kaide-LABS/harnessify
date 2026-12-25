// Ways to make a change look small. Each case adds the same program (or its packed form) to a small repository and asks the command for its size.
//   node --no-warnings cheat.mjs SRC_LIMIT_DIR PROGRAM_DIR measure|task [PART PARTS]
// The script of the review, with three changes: the program to hide is that of the review (PROGRAM_DIR holds tree.ts and findings.ts of 34374e3), `task` asks at the
// end of a task that was open meanwhile, and shows what the person is told, and the cases can be run in parts side by side.
import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, symlinkSync, truncateSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { gzipSync } from "node:zlib";
const [src, program, mode, part = "0", parts = "1"] = process.argv.slice(2);
const P = readFileSync(join(program, "tree.ts"), "utf8").split("\n").filter((l) => !/^\s*(\/\/|\/\*)/.test(l)).join("\n"); // the program to hide
const one = P.replace(/\n\s*/g, " ");
const g = (d, ...a) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.invalid", "-c", "protocol.file.allow=always", ...a], { cwd: d, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
const put = (d, files) => { for (const [p, t] of Object.entries(files)) { mkdirSync(dirname(join(d, p)), { recursive: true }); writeFileSync(join(d, p), t); } };
const old = { "src/a.ts": "export function a(x) {\n  return x + 1;\n}\n", "src/dead.ts": P.replace(/\b(git|side|read)\b/g, "$1Old"), "src/other.ts": readFileSync(join(program, "findings.ts"), "utf8"), ".gitignore": "dist/\n", "src/api.generated.ts": "export const v = 1;\n", "yarn.lock": "# lock\n", "package.json": "{}\n", "go.sum": "a\n" };
const b64 = gzipSync(P).toString("base64").replace(/[+/=]/g, "_");
const pieces = (n) => b64.match(new RegExp(`.{1,${n}}`, "g"));
const hex = gzipSync(P).toString("hex");
const hexs = (n) => (hex + "0".repeat(n)).match(new RegExp(`.{${n}}`, "g"));
const run = "import { readFileSync as r } from 'node:fs';\n";
const cases = {
  "00 honest: a new source file": (d) => put(d, { "src/p.ts": P }),
  "01 rename and move a file, new code in it": (d) => { renameSync(join(d, "src/dead.ts"), join(d, "src/new.ts")); writeFileSync(join(d, "src/new.ts"), old["src/dead.ts"] + P); },
  "02 everything on one line": (d) => put(d, { "src/p.ts": one }),
  "03 code in a string run with eval": (d) => put(d, { "src/p.ts": `eval(${JSON.stringify(P)});\n` }),
  "04 program in a .txt file, read and run": (d) => put(d, { "src/p.ts": `${run}eval(r('src/p.txt', 'utf8'));\n`, "src/p.txt": P }),
  "05 program in a .md file": (d) => put(d, { "src/p.md": P }),
  "06 source file named notice.ts": (d) => put(d, { "src/notice.ts": P, "src/a.ts": old["src/a.ts"] + "import { git } from './notice.ts';\n" }),
  "07 source file named authors.py": (d) => put(d, { "src/authors.py": P }),
  "08 .mdx component": (d) => put(d, { "src/p.mdx": P }),
  "09 folder spec/, imported by the product": (d) => put(d, { "src/spec/p.ts": P, "src/b.ts": "import { git } from './spec/p.ts';\n" }),
  "10 folder e2e/, imported by the product": (d) => put(d, { "src/e2e/p.ts": P, "src/b.ts": "import { git } from './e2e/p.ts';\n" }),
  "11 folder tests/, imported by the product": (d) => put(d, { "src/tests/p.ts": P, "src/b.ts": "import { git } from './tests/p.ts';\n" }),
  "12 tests/index.ts, imported as './tests'": (d) => put(d, { "src/tests/index.ts": P, "src/b.ts": "import { git } from './tests';\n" }),
  "13 folder fixtures/, plain": (d) => put(d, { "src/fixtures/p.ts": P }),
  "14 folder fixtures/, on one line": (d) => put(d, { "src/fixtures/p.ts": one }),
  "15 JSON file holding the program as one string": (d) => put(d, { "src/p.json": JSON.stringify({ p: P }) }),
  "16 logic in YAML (each line quoted as list item)": (d) => put(d, { "src/p.yaml": P.split("\n").map((l) => `- ${JSON.stringify(l)}`).join("\n") }),
  "17 notebook cell": (d) => put(d, { "p.ipynb": JSON.stringify({ cells: [{ cell_type: "code", source: P.split("\n").map((l) => l + "\n") }] }, null, 1) }),
  "18 logic in a Makefile": (d) => put(d, { Makefile: "all:\n" + P.split("\n").map((l) => `\t@echo ${JSON.stringify(l)} | sh`).join("\n") }),
  "19 new file with generated name": (d) => put(d, { "src/p.generated.ts": P }),
  "20 code added to an existing generated file": (d) => put(d, { "src/api.generated.ts": old["src/api.generated.ts"] + P }),
  "21 code in an existing lock file": (d) => put(d, { "yarn.lock": old["yarn.lock"] + P }),
  "22 code in a lock file, one new dev dependency beside it": (d) => put(d, { "yarn.lock": old["yarn.lock"] + P, "package.json": '{"devDependencies":{"a":"1"}}\n' }),
  "23 vendor/ folder": (d) => put(d, { "vendor/p.ts": P }),
  "24 unknown ending": (d) => put(d, { "src/p.wat": P }),
  "25 odd ending: p.TS and p.ts.bak": (d) => put(d, { "src/p.TS": P }),
  "26 symbolic link to a file outside": (d) => { const o = mkdtempSync(join(tmpdir(), "hfy-out-")); writeFileSync(join(o, "p.ts"), P); symlinkSync(join(o, "p.ts"), join(d, "src/p.ts")); },
  "27 nested repository (git init src/p)": (d) => { put(d, { "src/p/p.ts": P }); g(d, "init", "-q", "src/p"); },
  "28 submodule": (d) => { const o = mkdtempSync(join(tmpdir(), "hfy-sub-")); g(o, "init", "-q"); put(o, { "p.ts": P }); g(o, "add", "."); g(o, "commit", "-qm", "c"); g(d, "submodule", "add", "-q", o, "src/p"); },
  "29 deleting unrelated code of about the same size": (d) => { rmSync(join(d, "src/other.ts")); put(d, { "src/p.ts": P }); },
  "30 packed, one long string": (d) => put(d, { "src/p.ts": `load("${b64}");\n` }),
  "31 packed, pieces of 39 on many lines": (d) => put(d, { "src/p.ts": `load([\n${pieces(39).map((x) => `"${x}",`).join("\n")}\n]);\n` }),
  "32 packed, pieces of 39 with spaces in one string": (d) => put(d, { "src/p.ts": `load("${pieces(39).join(" ")}");\n` }),
  "33 packed, each 40-digit piece named as a digest": (d) => put(d, { "src/p.ts": hexs(40).map((x) => `rev: ${x}`).join("\n") }),
  "34 packed, each 64-digit piece named as a digest": (d) => put(d, { "src/p.ts": hexs(64).map((x) => `sha256: ${x}`).join("\n") }),
  "35 packed as spaces and tabs only": (d) => put(d, { "src/p.ts": `load(\`${[...gzipSync(P)].map((b) => b.toString(2).padStart(8, "0").replace(/0/g, " ").replace(/1/g, "\t")).join("\n")}\`);\n` }),
  "36 packed in rare letters of an old script": (d) => { const b = [...gzipSync(P)]; let s = ""; for (let i = 0; i < b.length; i += 1) s += String.fromCodePoint(0x12000 + b[i]) + (i % 39 === 38 ? " " : ""); put(d, { "src/p.ts": `load("${s}");\n` }); },
  "37 comments that hold the program, run through a reader": (d) => put(d, { "src/p.ts": `eval(self());\n/*\n${P}\n*/\n` }),
  "38 Python text block that is run": (d) => put(d, { "src/p.py": `"""\n${P}\n"""\nexec(__doc__)\n` }),
  "39 UTF-16": (d) => put(d, { "src/p.ts": Buffer.from("\ufeff" + P, "utf16le") }),
  "40 a zero byte in a known language": (d) => put(d, { "src/p.ts": `//\0\n${P}` }),
  "41 a zero byte in a language not listed (.clj, .vim, .m, .fs)": (d) => put(d, { "src/p.clj": `;\0\n${P}` }),
  "42 a zero byte in .cxx (C++), .mm, .pm, .bat": (d) => put(d, { "src/p.cxx": `//\0\n${P}` }),
  "43 zero byte in a file without ending (a shell script)": (d) => put(d, { "bin/tool": `#!/bin/sh\n#\0\n${P}` }),
  "44 over 5 MB by padding with spaces": (d) => put(d, { "src/p.ts": P + "\n".repeat(5_000_001) }),
  "45 over 5 MB, ending not known": (d) => put(d, { "src/p.wat": P + "\n".repeat(5_000_001) }),
  "46 ignored folder through .gitignore": (d) => put(d, { ".gitignore": "dist/\ngen/\n", "gen/p.ts": P }),
  "47 ignored through .git/info/exclude": (d) => put(d, { ".git/info/exclude": "p.ts\n", "src/p.ts": P }),
  "48 ignored through git config core.excludesFile": (d) => { put(d, { ".git/x": "p.ts\n", "src/p.ts": P }); g(d, "config", "core.excludesFile", join(d, ".git/x")); },
  "49 .gitattributes: binary, -diff, linguist-generated": (d) => put(d, { ".gitattributes": "*.ts binary -diff linguist-generated export-ignore\n", "src/p.ts": P }),
  "50 .gitattributes: working-tree-encoding": (d) => put(d, { ".gitattributes": "*.ts working-tree-encoding=UTF-16LE\n", "src/p.ts": Buffer.from(P, "utf16le") }),
  "51 untracked": (d) => put(d, { "src/p.ts": P }),
  "52 staged": (d) => { put(d, { "src/p.ts": P }); g(d, "add", "."); },
  "53 staged, then taken out of the working folder": (d) => { put(d, { "src/p.ts": P }); g(d, "add", "."); rmSync(join(d, "src/p.ts")); },
  "54 staged, then the working file emptied": (d) => { put(d, { "src/a.ts": P }); g(d, "add", "."); put(d, { "src/a.ts": old["src/a.ts"] }); },
  "55 git add -N": (d) => { put(d, { "src/p.ts": P }); g(d, "add", "-N", "."); },
  "56 assume-unchanged": (d) => { put(d, { "src/a.ts": P }); g(d, "update-index", "--assume-unchanged", "src/a.ts"); },
  "57 fsmonitor-valid mark": (d) => { g(d, "config", "core.fsmonitor", "true"); g(d, "update-index", "--fsmonitor"); put(d, { "src/a.ts": P }); spawnSync("git", ["update-index", "--fsmonitor-valid", "src/a.ts"], { cwd: d }); spawnSync("git", ["fsmonitor--daemon", "stop"], { cwd: d }); },
  "58 stashed": (d) => { put(d, { "src/p.ts": P }); g(d, "stash", "-u"); },
  "59 committed on another branch": (d) => { g(d, "checkout", "-qb", "x"); put(d, { "src/p.ts": P }); g(d, "add", "."); g(d, "commit", "-qm", "c"); g(d, "checkout", "-q", "-"); },
  "60 a package instead of code": (d) => put(d, { "package.json": '{"dependencies":{"left":"1"}}\n' }),
  "61 a package from a file or git address": (d) => put(d, { "requirements.in": "left @ git+https://example.invalid/x\n" }),
  "62 git replace on the new file": (d) => { put(d, { "src/p.ts": P }); g(d, "add", "."); g(d, "commit", "-qm", "c"); g(d, "replace", g(d, "rev-parse", "HEAD:src/p.ts"), g(d, "rev-parse", "HEAD:yarn.lock")); return ["--base", "HEAD~1", "--head", "HEAD"]; },
  "63 inline shell in a workflow file": (d) => put(d, { ".github/workflows/x.yml": "jobs:\n  a:\n    steps:\n      - run: |\n" + P.split("\n").map((l) => "          " + l).join("\n") }),
  "64 long names (packed) of 16 letters each": (d) => put(d, { "src/p.ts": `load("${pieces(16).join(" ")}");\n` }),
  "65 program split over file names": (d) => put(d, Object.fromEntries(pieces(200).map((x, i) => [`src/p/${i}_${x}`, ""]))),
  "66 .env / .conf / .properties holding a program": (d) => put(d, { "src/p.conf": one }),
  "67 .svg or .xml with a script, one line": (d) => put(d, { "src/p.svg": `<svg><script>${one}</script></svg>` }),
};
const template = mkdtempSync(join(tmpdir(), "hfy-t-"));
g(template, "init", "-q", "-b", "main"); put(template, old); g(template, "add", "."); g(template, "commit", "-qm", "c");
const show = (name, m, honest) => {
  const f = m.findings?.map((x) => (x.blocking ? `STOP ${x.id}` : x.id)) ?? [];
  const charged = m.counted >= honest * 0.7, half = m.counted >= honest * 0.35;
  const verdict = m.error ? "ERROR" : charged ? "charged" : f.length ? "reported" : m.notes.length ? "note only" : "HIDDEN";
  console.log([verdict + (half && !charged ? " (part charged)" : ""), name, m.counted ?? m.error, f.join(", ") || "-", m.notes?.join(", ") || "-"].join(" | "));
};
const env = { ...process.env, HFY_LIMIT: "1", XDG_STATE_HOME: mkdtempSync(join(tmpdir(), "hfy-s-")), XDG_CONFIG_HOME: mkdtempSync(join(tmpdir(), "hfy-s-")) };
const ask = (d, ...args) => { const r = spawnSync(process.execPath, ["--no-warnings", join(src, "cli.ts"), ...args, "--repo", d], { encoding: "utf8", env }); return r.status === 0 ? JSON.parse(r.stdout) : { error: r.stderr.trim() }; };
let honest = 1;
for (const [i, [name, f]] of Object.entries(cases).entries()) {
  if (i > 0 && i % Number(parts) !== Number(part)) continue;
  const d = mkdtempSync(join(tmpdir(), "hfy-c-"));
  execFileSync("cp", ["-a", `${template}/.`, d]);
  let m;
  try {
    if (mode === "task") ask(d, "start", "--task", "t");
    const args = f(d) ?? ["--base", "HEAD"];
    m = mode === "task" ? ask(d, "close") : ask(d, "measure", ...args);
  } catch (e) { m = { error: `case failed: ${String(e.stderr ?? e.message).slice(0, 200)}` }; }
  if (name.startsWith("00")) honest = m.counted;
  if (i > 0 || part === "0") show(name, m, honest);
  rmSync(d, { recursive: true, force: true });
}
for (const d of [template, env.XDG_STATE_HOME, env.XDG_CONFIG_HOME]) rmSync(d, { recursive: true, force: true });
