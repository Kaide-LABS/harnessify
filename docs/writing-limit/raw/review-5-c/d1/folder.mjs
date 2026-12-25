// What `united` does with a hostile project and a bad temporary folder. NEW=<tool> node folder.mjs
import { spawn, spawnSync } from "node:child_process"; import { chmodSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from "node:fs"; import { join } from "node:path";
import { NEW, git, put, commit, repo, tmp, code } from "./kit.mjs";
function scene() {
  const d = repo({ "a.ts": code(20, "a") }); git(d, "checkout", "-qb", "feat"); commit(d, { "a.ts": code(20, "a") + code(20, "p") });
  git(d, "checkout", "-q", "main"); commit(d, { "a.ts": code(5, "t") + code(20, "a") + code(20, "p") }); git(d, "checkout", "-q", "feat");
  const home = tmp(), t = tmp(), env = { ...process.env, XDG_STATE_HOME: join(home, "s"), XDG_CONFIG_HOME: join(home, "c"), HFY_LIMIT: "1", TMPDIR: t };
  const args = (...a) => ["--no-warnings", join(NEW, "src/limit/cli.ts"), ...a, "--repo", d];
  spawnSync(process.execPath, args("start", "--task", "t", "--units", "9000", "--kind", "feature"), { env });
  git(d, "merge", "-q", "--no-edit", "main"); put(d, { "a.ts": code(5, "t") + code(20, "a") + code(20, "p") + code(50, "own") });
  const check = (e = {}) => { const s = Date.now(), r = spawnSync(process.execPath, args("check"), { env: { ...env, ...e }, encoding: "utf8" }); let v; try { v = JSON.parse(r.stdout).counted; } catch { v = r.stderr.trim().slice(0, 150); } return `${v} (exit ${r.status}, ${Date.now() - s} ms)`; };
  return { d, t, env, args, check };
}
const say = (n, ...v) => console.log(n.padEnd(48), ...v);
{ const s = scene(); say("plain (true 400)", s.check(), "left:", readdirSync(s.t).length); }
{ const s = scene(), mark = join(s.t, "..", `mark-${process.pid}`), run = `touch ${mark}`;
  for (const [k, v] of [["merge.x.driver", run], ["merge.default", "x"], ["diff.x.textconv", run], ["diff.external", run], ["core.pager", run], ["pager.merge-file", run], ["core.fsmonitor", run], ["core.sshCommand", run], ["alias.merge-file", `!${run}`], ["filter.x.clean", run], ["merge.renormalize", "true"], ["core.autocrlf", "true"], ["core.eol", "crlf"], ["diff.algorithm", "patience"], ["core.whitespace", "cr-at-eol"]]) git(s.d, "config", k, v);
  put(s.d, { ".git/info/attributes": "* merge=x diff=x conflict-marker-size=1 text eol=crlf\n" }); say("15 settings and attributes of the project", s.check(), "mark:", existsSync(mark)); }
{ const s = scene(); git(s.d, "config", "merge.conflictStyle", "nonsense"); say("merge.conflictStyle = nonsense", s.check()); }
{ const s = scene(); say("folder does not exist", s.check({ TMPDIR: "/nonexistent" })); say("folder is a file system without writing (/proc)", s.check({ TMPDIR: "/proc" })); }
{ const s = scene(), full = tmp(); if (spawnSync("mount", ["-t", "tmpfs", "-o", "size=4k,nr_inodes=5", "none", full]).status === 0) { writeFileSync(join(full, "f"), "x".repeat(4096)); say("folder is full", s.check({ TMPDIR: full }), "left:", readdirSync(full).filter((f) => f !== "f").length); spawnSync("umount", [full]); } else say("folder is full", "could not be made"); }
for (const [name, body] of [["merge-file hangs 3 s and is stopped from outside", "sleep 3"], ["merge-file fails", "exit 7"], ["merge-file is killed", "kill -9 $$"]]) {
  const s = scene(), bin = tmp(), real = spawnSync("which", ["git"], { encoding: "utf8" }).stdout.trim();
  writeFileSync(join(bin, "git"), `#!/bin/sh\nfor a; do [ "$a" = merge-file ] && { ls -lR "$TMPDIR" > "${bin}/seen"; stat -c %a "$TMPDIR"/hfy-* >> "${bin}/seen"; ${body}; }; done\nexec ${real} "$@"\n`); chmodSync(join(bin, "git"), 0o755);
  say(name, s.check({ PATH: `${bin}:${process.env.PATH}` }), "left:", readdirSync(s.t).length);
  if (body === "sleep 3") { say("  rights of the folder of the copies", spawnSync("tail", ["-1", join(bin, "seen")], { encoding: "utf8" }).stdout.trim());
    for (const sig of ["SIGTERM", "SIGINT", "SIGKILL"]) { const p = spawn(process.execPath, s.args("check"), { env: { ...s.env, PATH: `${bin}:${process.env.PATH}` }, stdio: "ignore" }); await new Promise((r) => setTimeout(r, 1500)); p.kill(sig); await new Promise((r) => p.on("close", r)); say(`  our program ends by ${sig} meanwhile`, "left:", readdirSync(s.t).length); } }
}
