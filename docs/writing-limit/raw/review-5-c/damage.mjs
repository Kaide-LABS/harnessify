// Eight small damages to the lines changed since e218828; the whole test files of the hook, the switch and Claude Code are run for each. TOOL=<repository> HFY_CLAUDE=<program> node damage.mjs EMPTY_FOLDER
import { spawn } from "node:child_process"; import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"; import { join } from "node:path";
const work = process.argv[2], T = process.env.TOOL;
const D = [
  ["hook", "the line is added again at each start", ' || !readFileSync(file, "utf8").includes(line)', " || true"],
  ["hook", "what another hook had written to the file is lost", "appendFileSync(file, line)", "writeFileSync(file, line)"],
  ["hook", "the rest of the person's path is dropped", ':"$PATH"\\n`', '\\n`'],
  ["hook", "a quote in the home is not guarded", "path.replaceAll(\"'\", \"'\\\\''\")", "path"],
  ["hook", "put on the path also where the limit is off", "  const here = realpathSync.native(folder);", "  if (e.hook_event_name === \"SessionStart\") firstOnPath();\n  const here = realpathSync.native(folder);"],
  ["hook", "after compaction the budget is not told again", 'if (e.source !== "compact") return null;', "return null;"],
  ["copy", "one name is missing in the fixed list", '"stranded", ', ""],
  ["switch", "a link that leads nowhere is replaced by a file", "?.isSymbolicLink() ?", "?.isSymbolicLink() && existsSync(file) ?"],
];
const test = (dir, f) => new Promise((ok) => { const p = spawn(process.execPath, ["--no-warnings", "--test", "--test-reporter=tap", "--test-skip-pattern=the time of each hook", `src/limit/${f}.test.ts`], { cwd: dir, env: { ...process.env, NODE_TEST_CONTEXT: undefined } }); let o = ""; p.stdout.on("data", (b) => (o += b)); p.on("close", () => ok([...o.matchAll(/not ok \d+ - (.*)/g)].map((m) => m[1]).filter((n) => n !== "in Claude Code"))); });
const jobs = D.entries(), out = [];
const worker = async () => { for (const [i, [f, what, from, to]] of jobs) { const dir = join(work, String(i)); mkdirSync(dir, { recursive: true }); for (const x of ["src", "package.json"]) cpSync(join(T, x), join(dir, x), { recursive: true }); const at = join(dir, `src/limit/${f}.ts`), t = readFileSync(at, "utf8"); if (t.split(from).length !== 2) { console.log("BAD", what); continue; } writeFileSync(at, t.replace(from, () => to)); let by = []; for (const x of ["hook", "switch", "claude"]) if (by.length === 0) by = await test(dir, x); console.log(by.length ? "noticed    " : "NOT NOTICED", "|", f, "|", what, "|", (by[0] ?? "").slice(0, 100)); rmSync(dir, { recursive: true, force: true }); } };
await Promise.all([worker(), worker(), worker()]);
