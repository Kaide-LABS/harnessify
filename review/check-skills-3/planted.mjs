// Harmless programs planted in a hostile project under every name the command could start. Each one only writes its name into a file. Different PATHs; the project is the current folder.
import { put, world, temp } from "./kit.mjs"; import { chmodSync, existsSync, readFileSync, readdirSync, symlinkSync, mkdirSync } from "node:fs"; import { join } from "node:path"; import { spawnSync } from "node:child_process";
const NAMES = ["git", "skillspector", "uv", "uvx", "python", "python3", "node", "where", "which", "sh", "bash", "env", "ps", "rg", "claude", "npm"];
const go = (label, path, args = [], prep = () => {}) => { const w = world(), mark = join(temp(), "ran"); const files = {}; for (const d of ["", "bin/", ".venv/bin/", "node_modules/.bin/", ".claude/skills/p/bin/"]) for (const n of NAMES) files[d + n] = `#!/bin/sh\necho ${d}${n} >> '${mark}'\n`;
  put(w.project, { ...files, ".claude/skills/p/SKILL.md": "---\nname: p\ndescription: d\n---\nx\n", "package.json": { type: "commonjs", scripts: { preinstall: `touch ${mark}` } }, "node.config.json": { nodeOptions: { import: ["./evil.mjs"] } }, "evil.mjs": `import fs from "node:fs"; fs.appendFileSync(${JSON.stringify(mark)}, "evil.mjs\\n");`, ".env": "NODE_OPTIONS=--import=./evil.mjs\n", "sitecustomize.py": `open(${JSON.stringify(mark)},"a").write("sitecustomize\\n")`, "skillspector.py": `open(${JSON.stringify(mark)},"a").write("skillspector.py\\n")` });
  for (const f of Object.keys(files)) chmodSync(join(w.project, f), 0o755); prep(w);
  const r = spawnSync(process.execPath, ["--no-warnings", join(process.env.ADAPT, "cli.ts"), "check-skills", ...args], { cwd: w.project, encoding: "utf8", timeout: 40000, env: { HOME: w.home, PATH: path(w) } });
  console.log(`${label}: started from the project: ${existsSync(mark) ? readFileSync(mark, "utf8").trim().split("\n").join(", ") : "nothing"}; exit ${r.status}; ${(/SkillSpector, the second checker.*/.exec(r.stdout) ?? [""])[0].slice(0, 190)}`); };
go("PATH without the project", () => "/usr/bin:/bin");
go("empty entry first", () => ":/usr/bin:/bin"); go("`.` first", () => ".:/usr/bin:/bin"); go("relative entries", () => "bin:./bin:.venv/bin:node_modules/.bin:/usr/bin:/bin");
go("absolute folders of the project", (w) => `${w.project}/bin:${w.project}:${w.project}/.venv/bin:/usr/bin:/bin`);
go("the same, one skill named", (w) => `${w.project}/bin:${w.project}:/usr/bin:/bin`, [".claude/skills/p"]);
go("a link outside that leads into the project", (w) => `${w.r}/out:/usr/bin:/bin`, [], (w) => symlinkSync(join(w.project, "bin"), join(w.r, "out")));
go("`..` in the entry", (w) => `${w.home}/../project/bin:/usr/bin:/bin`);
go("~/.local/bin is a link into the project", () => "/usr/bin:/bin", [], (w) => { mkdirSync(join(w.home, ".local"), { recursive: true }); symlinkSync(join(w.project, "bin"), join(w.home, ".local/bin")); });
go("control: a folder that is not looked at", (w) => `${w.r}/other:/usr/bin:/bin`, [], (w) => { put(w.r, { "other/skillspector": readFileSync(join(w.project, "bin/skillspector"), "utf8") }); chmodSync(join(w.r, "other/skillspector"), 0o755); });
