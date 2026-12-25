// A new project gets its packages before it has a .gitignore; and how much memory an endless exclude file takes.  node real.mjs FOLDER_WITH_NODE_MODULES
import { desk, put, code, line } from "./kit.mjs";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { readdirSync, readFileSync } from "node:fs";
const d = desk({ "package.json": "{}\n" }); console.log(line(d.run("start", "--task", "t", "--units", "600")).slice(0, 60)); put(d.dir, { "mine.ts": code(20) });
execFileSync("cp", ["-r", "--reflink=auto", process.argv[2] + "/node_modules", join(d.dir, "node_modules")]);
for (const c of ["status", "check", "close"]) { const r = d.run(c); console.log(c, r.ms, "ms", line(r).slice(0, 300)); }
console.log("ledger lines", d.ledger().length);
put(d.dir, { ".gitignore": "node_modules\n" }); const r = d.run("close"); console.log("with .gitignore:", r.ms, "ms", line(r).slice(0, 200));
