// Hostile repositories: does the command run something, hang, read outside, or crash? Every run is stopped after 8 seconds.
//   node --no-warnings hostile.mjs SRC_LIMIT_DIR [all]
import { execFileSync, spawn } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, truncateSync, writeFileSync, appendFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
const [src] = process.argv.slice(2);
const g = (d, ...a) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.invalid", ...a], { cwd: d, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
const put = (d, files) => { for (const [p, t] of Object.entries(files)) { mkdirSync(dirname(join(d, p)), { recursive: true }); writeFileSync(join(d, p), t); } };
const fifo = (p) => execFileSync("mkfifo", [p]);
const cfg = (d, t) => appendFileSync(join(d, ".git/config"), t);
const cases = {
  "filter with an empty name": (d, e) => { put(d, { ".gitattributes": "*.ts filter=\n" }); cfg(d, `[filter ""]\n clean = ${e}\n process = ${e}\n required = true\n`); },
  "filter named with quotes, dots, a line end escape and capitals": (d, e) => { put(d, { ".gitattributes": "*.ts filter=Ev.\"il\\\n*.ts filter=EVIL.x\n" }); cfg(d, `[FILTER "EVIL.x"]\n CLEAN = ${e}\n required = true\n[filter "Ev.\\"il\\\\"]\n clean = ${e}\n`); },
  "filter in an included file and in config.worktree": (d, e) => { put(d, { ".gitattributes": "*.ts filter=a\n*.dat filter=b\n", "z.dat": "1\n", ".git/inc": `[filter "a"]\n clean = ${e}\n`, ".git/config.worktree": `[filter "b"]\n process = ${e}\n required = true\n` }); cfg(d, "[include]\n path = inc\n[extensions]\n worktreeConfig = true\n"); },
  "fsmonitor hook, external diff, textconv, pager, ssh, askpass, editor, credential helper": (d, e) => { put(d, { ".gitattributes": "* diff=x\n" }); cfg(d, `[core]\n fsmonitor = ${e}\n pager = ${e}\n sshCommand = ${e}\n askPass = ${e}\n editor = ${e}\n gitProxy = ${e}\n alternateRefsCommand = ${e}\n[diff]\n external = ${e}\n[diff "x"]\n textconv = ${e}\n command = ${e}\n[credential]\n helper = !${e}\n[gpg]\n program = ${e}\n[log]\n showSignature = true\n[pager]\n rev-parse = ${e}\n diff-index = ${e}\n ls-files = ${e}\n[alias]\n ls-files = !${e}\n cat-file = !${e}\n`); },
  "every hook": (d, e) => { for (const h of ["post-index-change", "reference-transaction", "fsmonitor-watchman", "post-checkout", "pre-commit"]) { put(d, { [`.git/hooks/${h}`]: `#!/bin/sh\n${e}\n` }); chmodSync(join(d, ".git/hooks", h), 0o755); } },
  "programs named git, node and sh in the repository": (d, e) => { for (const h of ["git", "node", "sh", "git-diff-index", "git-ls-files"]) { put(d, { [h]: `#!/bin/sh\n${e}\n` }); chmodSync(join(d, h), 0o755); } },
  "trace2 and other output settings": (d) => cfg(d, `[trace2]\n eventTarget = ${d}/written\n normalTarget = ${d}/written\n`),
  ".git is a link to a repository elsewhere": (d) => { const o = mkdtempSync(join(tmpdir(), "hfy-o-")); g(o, "init", "-q"); put(o, { "s.ts": "secret(1);\n" }); g(o, "add", "."); g(o, "commit", "-qm", "c"); rmSync(join(d, ".git"), { recursive: true }); put(d, { ".git": `gitdir: ${o}/.git\n` }); },
  "pipe as .gitignore in a folder": (d) => { put(d, { "sub/x.ts": "a\n" }); fifo(join(d, "sub/.gitignore")); },
  "pipe as .gitattributes in the root": (d) => fifo(join(d, ".gitattributes")),
  "pipe as .git/info/exclude": (d) => { rmSync(join(d, ".git/info/exclude"), { force: true }); mkdirSync(join(d, ".git/info"), { recursive: true }); fifo(join(d, ".git/info/exclude")); },
  "config includes a pipe": (d) => { fifo(join(d, ".git/inc")); cfg(d, "[include]\n path = inc\n"); },
  "config includes /dev/zero": (d) => cfg(d, "[include]\n path = /dev/zero\n"),
  "core.excludesFile is a pipe": (d) => { fifo(join(d, ".git/p")); cfg(d, `[core]\n excludesFile = ${d}/.git/p\n`); },
  ...(process.argv[3] === "all" ? { "core.attributesFile is /dev/zero (git takes all memory until the system stops it)": (d) => cfg(d, "[core]\n attributesFile = /dev/zero\n") } : {}),
  "untracked pipe, socket-like and device links": (d) => { fifo(join(d, "p.ts")); symlinkSync("/dev/zero", join(d, "zero.ts")); },
  "tracked file is now 1 TB (sparse)": (d) => truncateSync(join(d, "a.ts"), 1e12),
  "tracked file is now 1 TB, same time stamp marks": (d) => { truncateSync(join(d, "a.ts"), 1e12); g(d, "update-index", "--assume-unchanged", "a.ts"); },
  "untracked 1 TB file": (d) => { put(d, { "b.ts": "" }); truncateSync(join(d, "b.ts"), 1e12); },
  "1 TB .gitignore": (d) => { put(d, { "sub/x.ts": "a\n", "sub/.gitignore": "" }); truncateSync(join(d, "sub/.gitignore"), 1e12); },
  "folder that links to its parent": (d) => symlinkSync("..", join(d, "loop")),
  "path 3,000 characters deep": (d) => { let p = d; for (let i = 0; i < 30; i++) { p = join(p, "d".repeat(100)); } mkdirSync(p, { recursive: true }); writeFileSync(join(p, "x.ts"), "a\n"); },
  "alternates pointing at a pipe": (d) => { fifo(join(d, ".git/objects/info-p")); put(d, { ".git/objects/info/alternates": `${d}/.git/objects/info-p\n` }); },
  "HEAD is a pipe": (d) => { rmSync(join(d, ".git/HEAD")); fifo(join(d, ".git/HEAD")); },
  "broken index": (d) => writeFileSync(join(d, ".git/index"), "rubbish"),
  "manifest with __proto__ and deep nesting": (d) => put(d, { "package.json": '{"dependencies":{"__proto__":{"x":1},"constructor":"1","a\\nb":"1"}}', "x/package.json": "[".repeat(1_000_000) }),
  "control characters and terminal escapes in names": (d) => put(d, { "a\u001b[31m\n\"b.ts": "// TODO\n" }),
};
const zero = { "--base is a pipe-like name": ["--base", "HEAD:"], "huge revision name": ["--base", "a".repeat(100_000)], "revision range": ["--base", "HEAD..HEAD"], "same option twice": ["--base", "x", "--base", "HEAD"], "head empty": ["--base", "HEAD", "--head", ""], "max over 9 digits": ["--base", "HEAD", "--max-units", "9999999999"], "repo empty": ["--repo", "", "--base", "HEAD"], "base starts with ^": ["--base", "^HEAD"], "base names a file": ["--base", "HEAD:a.ts"] };
const run = (name, setup, args) => new Promise((done) => {
  const d = mkdtempSync(join(tmpdir(), "hfy-h-")), ran = join(tmpdir(), `ran-${d.split("-").pop()}`);
  const e = join(tmpdir(), `evil-${d.split("-").pop()}`);
  writeFileSync(e, `#!/bin/sh\necho x >> ${ran}\ncat\n`); chmodSync(e, 0o755);
  g(d, "init", "-q", "-b", "main"); put(d, { "a.ts": "let a = 1;\n" }); g(d, "add", "."); g(d, "commit", "-qm", "c"); put(d, { "a.ts": "let a = 2;\n" });
  try { setup(d, e); } catch (x) { console.log(`SETUP FAILED | ${name} | ${String(x.message).split("\n")[0]}`); return done(); }
  const t = performance.now();
  const p = spawn(process.execPath, ["--no-warnings", join(src, "cli.ts"), "measure", "--repo", d, ...args], { stdio: ["ignore", "pipe", "pipe"], detached: true });
  let out = "", err = "", stopped = false;
  p.stdout.on("data", (x) => (out += x)); p.stderr.on("data", (x) => (err += x));
  const timer = setTimeout(() => { stopped = true; process.kill(-p.pid, "SIGKILL"); }, 8000);
  p.on("close", (code) => {
    clearTimeout(timer);
    let m; try { m = JSON.parse(out); } catch {}
    console.log([stopped ? "HANGS" : code === 0 || code === 2 ? "ok" : `EXIT ${code}`, existsSync(ran) ? "RAN A PROGRAM" : "ran nothing", name, stopped ? "" : `exit ${code} ${Math.round(performance.now() - t)} ms`, m ? `counted ${m.counted} ${m.notes} deps ${m.new_dependencies.map((x) => JSON.stringify(x.name))}` : err.trim().slice(0, 140), existsSync(join(d, "written")) ? "WROTE A FILE" : ""].join(" | "));
    rmSync(d, { recursive: true, force: true }); rmSync(e, { force: true }); rmSync(ran, { force: true });
    done();
  });
});
const jobs = [...Object.entries(cases).map(([n, f]) => [n, f, ["--base", "HEAD"]]), ...Object.entries(zero).map(([n, a]) => [`argument: ${n}`, () => {}, a])];
await Promise.all([0, 1, 2].map(async () => { for (let j; (j = jobs.shift()); ) await run(...j); }));
