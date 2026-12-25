// Is a program of the project ever started in place of git? Eight ways to plant one, in the reviewed code and in the joined code.  node planted.mjs REPO...
import { spawnSync, execFileSync } from "node:child_process"; import { chmodSync, existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs"; import { tmpdir } from "node:os"; import { dirname, join } from "node:path";
const real = dirname(execFileSync("which", ["git"], { encoding: "utf8" }).trim());
for (const tool of process.argv.slice(2)) {
  const box = realpathSync(mkdtempSync(join(tmpdir(), "rd-"))), dir = join(box, "p"), out = join(box, "out"), mark = join(box, "STARTED");
  for (const d of [dir, join(dir, "bin"), join(dir, "sub/deep"), out, join(out, "isdir/git")]) mkdirSync(d, { recursive: true });
  for (const f of ["git", "bin/git", "sub/git"]) { writeFileSync(join(dir, f), `#!/bin/sh\necho x >> ${mark}\nexec ${real}/git "$@"\n`); chmodSync(join(dir, f), 0o755); }
  symlinkSync(join(dir, "bin"), join(out, "linkdir")); mkdirSync(join(out, "linkfile")); symlinkSync(join(dir, "bin/git"), join(out, "linkfile/git")); mkdirSync(join(out, "dead")); symlinkSync(join(out, "nothing"), join(out, "dead/git"));
  const g = (...a) => execFileSync(join(real, "git"), ["-c", "user.name=t", "-c", "user.email=t@example.invalid", ...a], { cwd: dir }); g("init", "-q"); g("add", "-A"); g("commit", "-qm", "c"); writeFileSync(join(dir, "a.ts"), "const a = f(1);\n");
  const node = process.execPath, cases = { "folder in the project": join(dir, "bin"), "empty entry": "", "dot": ".", "relative": "bin", "link to the folder": join(out, "linkdir"), "link to the file": join(out, "linkfile"), "link to nothing": join(out, "dead"), "a folder called git": join(out, "isdir") };
  let ok = 0; for (const [name, entry] of Object.entries(cases)) for (const at of [dir, join(dir, "sub/deep")]) {
    const r = spawnSync(node, ["--no-warnings", join(tool, "src/limit/cli.ts"), "measure", "--base", "HEAD", "--repo", at], { cwd: at, encoding: "utf8", env: { ...process.env, PATH: `${entry}:${real}` } }); let n = null; try { n = JSON.parse(r.stdout).counted; } catch {}
    if (n === 8 && !existsSync(mark)) ok++; else console.log(`${existsSync(mark) ? "STARTED" : "stopped with an error"} | ${name} | ${n} ${r.stderr.trim().slice(0, 150)}`); rmSync(mark, { force: true });
  }
  console.log(`${tool.split("/").pop()}: ${ok} of 16 right, no planted program started unless named above`); rmSync(box, { recursive: true, force: true });
}
