// B2: foreign files and links in the folder of the plugin and around it. A print of everything of the person's before `on` and after `off` must be the same.
import * as L from "./lib.mjs"; import { join, relative } from "node:path"; import { createHash } from "node:crypto";
import { existsSync, linkSync, lstatSync, mkdirSync, readFileSync, readdirSync, readlinkSync, symlinkSync, writeFileSync } from "node:fs"; import { execFileSync } from "node:child_process";
const { desk, put, tmp, git } = L;
const MARK = "Made by `hfy-limit on`, removed by `hfy-limit off`.";
const print = (root, out = {}, at = root) => { const st = lstatSync(at, { throwIfNoEntry: false }); if (!st) return out; const n = relative(root, at) || "."; const kind = st.isSymbolicLink() ? `link ${readlinkSync(at)}` : st.isDirectory() ? "folder" : st.isFile() ? `file ${createHash("sha1").update(readFileSync(at)).digest("hex").slice(0, 8)} ${st.size}` : "other"; out[n] = `${kind} ${(st.mode & 0o777).toString(8)}`; if (st.isDirectory()) for (const f of readdirSync(at)) print(root, out, join(at, f)); return out; };
const diff = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => a[k] !== b[k]).map((k) => `${k}: ${a[k] ?? "-"} => ${b[k] ?? "GONE"}`);
const P = (d) => join(d.home, ".claude/skills/hfy-limit");
const KINDS = {
  "a note of the person that quotes our sentence": (p) => put(p, { "notes.md": `My notes.\nThe files here say: ${MARK}\nI must remember this.\n` }),
  "an edited copy of our file under another name": (p) => put(p, { "hooks/hooks.json.mine": `{"description":"${MARK}","mine":1}` }),
  "a pipe under the name of our command": (p) => { mkdirSync(join(p, "bin"), { recursive: true }); execFileSync("mkfifo", [join(p, "bin/hfy-limit")]); },
  "a hard link to a file elsewhere": (p, d) => { put(d.home, { "mine.mjs": "mine\n" }); mkdirSync(join(p, "lib"), { recursive: true }); linkSync(join(d.home, "mine.mjs"), join(p, "lib/hook.mjs")); },
  "a link that leads nowhere": (p) => { mkdirSync(join(p, "hooks"), { recursive: true }); symlinkSync("/nowhere/x", join(p, "hooks/hooks.json")); },
  "a folder in place of the manifest": (p) => put(p, { ".claude-plugin/plugin.json/inner.txt": "mine" }),
  "an empty note": (p) => put(p, { "todo.txt": "" }),
  "a repository in the folder": (p) => { mkdirSync(p, { recursive: true }); git(p, "init", "-q"); put(p, { "x.md": "x" }); },
  "a large file with our sentence": (p) => put(p, { "log.txt": MARK + "x".repeat(1_200_000) }),
  "a link to a file of the person that holds our sentence": (p, d) => { put(d.home, { "keep.mjs": `// ${MARK}\nmine\n` }); mkdirSync(join(p, "lib"), { recursive: true }); symlinkSync(join(d.home, "keep.mjs"), join(p, "lib/cli.mjs")); },
};
const rows = [];
for (const [name, make] of Object.entries(KINDS)) for (const when of ["before on", "between on and off"]) {
  const d = desk({ on: false }); const p = P(d);
  let r1, before;
  if (when === "before on") { make(p, d); before = print(d.home); r1 = d.hfy(["on"]); }
  else { const clean = print(d.home); r1 = d.hfy(["on"]); const there = print(d.home); try { make(p, d); } catch { rows.push(`${name} | ${when} | (our own file is there, cannot be laid)`); continue; } const now = print(d.home); before = { ...clean, ...Object.fromEntries(Object.entries(now).filter(([k, v]) => there[k] !== v)) }; }
  const r2 = d.hfy(["off"]); const after = print(d.home);
  const changed = diff(before, after).filter((x) => !/^\.config|^\.local|^\.claude(\/skills(\/hfy-limit(\/(lib|bin|hooks|\.claude-plugin))?)?)?:/.test(x));
  rows.push(`${name} | ${when} | on: ${r1.status === 0 ? "done" : "refused"} | changed: ${changed.length ? changed.join("; ") : "nothing"} | off: ${(r2.stdout + r2.stderr).replaceAll(d.home, "~").split(". ").slice(1).join(". ").slice(0, 150)}`);
}
// Around it: links in the way to the folder, and the settings of the limit kept elsewhere by a link.
for (const what of ["skills is a link into another repository", ".claude is a link", "the settings of the limit are a link"]) {
  const d = desk({ on: false }); const other = tmp(); put(other, { "x/SKILL.md": "mine", "config.json": readFileSync(join(d.home, ".config/hfy-limit/config.json"), "utf8") });
  if (what.startsWith("skills")) { mkdirSync(join(d.home, ".claude")); symlinkSync(other, join(d.home, ".claude/skills")); }
  if (what.startsWith(".claude")) symlinkSync(other, join(d.home, ".claude"));
  if (what.startsWith("the settings")) { execFileSync("rm", [join(d.home, ".config/hfy-limit/config.json")]); symlinkSync(join(other, "config.json"), join(d.home, ".config/hfy-limit/config.json")); }
  const [h, o] = [print(d.home), print(other)]; const r = [d.hfy(["on"]), d.hfy(["off"])].map((x) => x.status);
  rows.push(`${what} | on ${r[0]}, off ${r[1]} | home: ${diff(h, print(d.home)).filter((x) => !x.startsWith(".local")).join("; ") || "same"} | elsewhere: ${diff(o, print(other)).join("; ") || "same"}`);
}
console.log(rows.join("\n"));
