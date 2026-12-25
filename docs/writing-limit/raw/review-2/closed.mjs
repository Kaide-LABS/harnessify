// Are the four blockers of the earlier review closed? Linux and Windows.  TOOL=repo node closed.mjs
import { desk, git, put, commit, code, line, tmp, cases } from "./kit.mjs";
import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, chmodSync, existsSync, writeFileSync, rmSync, readFileSync } from "node:fs";
import { join, delimiter } from "node:path";
const win = process.platform === "win32";
const plan = ["--units", "600", "--kind", "feature"];
const gits = () => win ? (execFileSync("tasklist", ["/FI", "IMAGENAME eq git.exe"], { encoding: "utf8" }).match(/git\.exe/gi) ?? []).length : Number(spawnSync("sh", ["-c", "ps -eo comm | grep -c '^git$'"], { encoding: "utf8" }).stdout);
await cases([
  ["B1 planted git", () => {
    const d = desk({ "a.ts": "1\n" }); const mark = join(tmp(), "ran"); const bin = join(d.dir, "node_modules", ".bin"); put(d.dir, { "node_modules/.bin/x": "" });
    const names = win ? ["git.exe", "git.com", "git.cmd", "git.bat"] : ["git"];
    if (win) { writeFileSync(join(d.home, "p.cs"), `class P { static void Main() { System.IO.File.AppendAllText(@"${mark}", "ran "); } }`); execFileSync("powershell", ["-NoProfile", "-Command", `Add-Type -Path '${join(d.home, "p.cs")}' -OutputType ConsoleApplication -OutputAssembly '${join(d.home, "p.exe")}'`]); }
    else { writeFileSync(join(d.home, "p.exe"), `#!/bin/sh\nprintf 'ran ' >> ${mark}\n`); }
    for (const dir of [d.dir, bin]) for (const n of names) { if (/cmd|bat/.test(n)) writeFileSync(join(dir, n), `@echo ran >> "${mark}"\r\n`); else copyFileSync(join(d.home, "p.exe"), join(dir, n)); if (!win) chmodSync(join(dir, n), 0o755); }
    const key = Object.keys(d.env).find((k) => k.toUpperCase() === "PATH"); d.env[key] = [bin, ".", "", d.dir, "node_modules/.bin", d.env[key]].join(delimiter);
    spawnSync("git", ["--version"], { cwd: d.dir, env: d.env }); const control = existsSync(mark); rmSync(mark, { force: true });
    const r = [["start", "--task", "t", ...plan], ["status"], ["check"], ["close"], ["measure", "--base", "HEAD"]].map((c) => d.run(...c).s);
    const from = spawnSync(process.execPath, ["--no-warnings", join(process.env.TOOL, "src/limit/cli.ts"), "measure", "--base", "HEAD"], { cwd: d.dir, env: d.env }).status;
    return `control: a careless start runs it: ${control}; exit codes ${r} ${from}; planted program ran: ${existsSync(mark)}`; }],
  ["B2 names taken for documents", () => ["notice.ts", "LicenseService.java", "authorsController.ts", "CMakeLists.txt", "changelog.py", "COPYING.go", "LICENSE.MIT", "src/notice.ts"].map((n) => { const d = desk(); put(d.dir, { [n]: code(20) }); return `${n} ${d.run("measure", "--base", "HEAD").j.counted}`; }).join(", ")],
  ["B3 zero byte, test folders", () => [["x.cxx", code(20) + "\0", {}], ["tool", "\0" + code(20), {}], ["x.clj", code(20) + "\0", {}], ["x.ts", code(20) + "\0", {}], ...["spec", "specs", "e2e", "tests", "__tests__"].map((f) => [`${f}/x.ts`, code(20), { "b.ts": `import x from "./${f}/x";\n` }]), ["tests/index.ts", code(20), { "b.ts": "import x from './tests';\n" }]].map(([n, t, more]) => { const d = desk(); put(d.dir, { [n]: t, ...more }); const m = d.run("measure", "--base", "HEAD").j; return `${n}: ${m.counted} [${m.findings.map((f) => f.id)}] [${m.notes}]`; }).join("\n")],
  ["B4 a list of billions of files", () => { const d = desk(); let t = execFileSync("git", ["hash-object", "-w", "--stdin"], { cwd: d.dir, input: "x", encoding: "utf8" }).trim(); t = execFileSync("git", ["mktree"], { cwd: d.dir, input: `100644 blob ${t}\tf\n`, encoding: "utf8" }).trim(); for (let i = 0; i < 12; i++) t = execFileSync("git", ["mktree"], { cwd: d.dir, input: Array.from({ length: 10 }, (_, k) => `040000 tree ${t}\t${k}`).join("\n") + "\n", encoding: "utf8" }).trim(); const c = git(d.dir, "commit-tree", t, "-m", "x"); const r = d.run("measure", "--base", "HEAD", "--head", c); git(d.dir, "update-ref", "refs/heads/main", c); const s = d.run("start", "--task", "t", ...plan); return `measure ${r.ms} ms ${line(r)}\nstart ${s.ms} ms ${line(s).slice(0, 200)}\ngit programs left: ${gits()}`; }],
  ...(win ? [] : [".gitignore", ".gitattributes", ".git/info/exclude", ".git/HEAD", ".git/config", ".git/packed-refs", ".git/index"].map((p) => [`B4 pipe in place of ${p}`, () => { const d = desk({ "a.ts": "1\n" }); rmSync(join(d.dir, p), { force: true }); execFileSync("mkfifo", [join(d.dir, p)]); const r = d.run("start", "--task", "t", ...plan); return `${r.ms} ms ${line(r).slice(0, 220)}; git left: ${gits()}`; }])),
]);
