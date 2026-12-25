// Damages the lines of this round in one place at a time and looks whether a test notices. node damage.mjs EMPTY_FOLDER [part of a name]
// HFY_CLAUDE set: also the tests in Claude Code. First the test that should notice is run, and only if it does not, all of them.
import { spawn } from "node:child_process";
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../../../../", import.meta.url));
const [work, pick = ""] = process.argv.slice(2);
// file, what, from, to, test file, words of the test's name
const DAMAGE = [
  ["hook", "B1: allowed, but not by the full path", ", updatedInput: { ...input, command: input.command.replace(\"hfy-limit\", () => `'${program}'`) }", "", "claude", "a program of our name"],
  ["hook", "B1: the full path of Node, so that a deny rule no longer fits", "() => `'${program}'`", "() => `'${process.execPath}' '--no-warnings' '${program.replace(\"bin/hfy-limit\", \"lib/cli.mjs\")}'`", "claude", "a program of our name"],
  ["hook", "B1: a quote in the path is not guarded", `.replaceAll("'", "'\\\\''")`, "", "switch", "spaces, quotes"],
  ["hook", "B1: the rest of the call is lost", "updatedInput: { ...input, ", "updatedInput: { ", "hook", "started by the full path"],
  ["switch", "B2: whatever has our file names is ours", ".includes(MARK)", ".includes(\"\")", "switch", "what is not ours"],
  ["switch", "B2: any temporary file is ours", "size === 0 ? /", "size < 9 && /tmp$/.test(path) ? /", "switch", "what is not ours"],
  ["switch", "B2: a link is followed", "lstatSync(path, { throwIfNoEntry: false });\n    if (st?", "statSync(path, { throwIfNoEntry: false });\n    if (st?", "switch", "a link in place"],
  ["switch", "B2: off says nothing is left when something is", "theirs.length === 0 ?", "theirs.length >= 0 ?", "switch", "what is not ours"],
  ["switch", "the manifest is removed last", "Number(b.endsWith(MANIFEST)) - Number(a.endsWith(MANIFEST))", "Number(a.endsWith(MANIFEST)) - Number(b.endsWith(MANIFEST))", "switch", "killed at any step"],
  ["budget", "B3a: the old line of 683 for a job without a plan", "Math.max(s.default_estimate, s.plan_above);", "s.default_estimate;", "budget", "the line for the person is true|up to plan_above"],
  ["text", "B3b: within the budget where nothing was limited", ' || v.notes.includes("shared-tree") ?', " ?", "budget", "the line for the person"],
  ["text", "B3b: a budget is named where there was none", 'v.budget === null ? "" : own <= v.budget', "own <= (v.budget ?? Infinity)", "budget", "the line for the person"],
  ["text", "B3b: refusals before a second session came are not told", "touched ?", "false ?", "budget", "the line for the person"],
  ["budget", "B3c: a small plan is refused below what needs no plan", ": 0, s.plan_above);", ": 0);", "budget", "never worse than none"],
  ["budget", "B3d: the ceiling of a kind refuses", "Math.max(cap, estimate) : 0", "cap : 0", "budget", "no ceiling"],
  ["budget", "B3d: a raise adds nothing above the ceiling", "t.settings.factor) + t.raised;", "t.settings.factor);", "budget", "no ceiling"],
  ["tree", "S1: each call of git has the whole time", "timeout: Math.min(GIT_MS, left)", "timeout: DEADLINE.ms || GIT_MS", "hook", "a slow git"],
  ["tree", "S1: git is started after the time is over", "  if (left <= 0) throw late();\n", "", "review", "when the time of a hook"],
  ["hook", "S1: the end of the session waits for git again", "    DEADLINE.at = 0;", "    ", "hook", "a slow git|after a failure the end"],
  ["hook", "S1: a last count that failed is not said, so nothing rests", "      if (counted === null) uncounted(notes);\n", "", "hook", "a slow git"],
  ["cli", "S2: --repo is open in a session", "(one.repo ?? one.task) !== undefined", "one.task !== undefined", "hook", "inside a session the commands"],
  ["cli", "S2: --task is open in a session", "(one.repo ?? one.task) !== undefined", "one.repo !== undefined", "hook", "inside a session the commands"],
  ["cli", "S2: closed from the terminal too", "process.env.CLAUDE_CODE_SESSION_ID !== undefined && [", "[", "hook", "inside a session the commands"],
  ["hook", "S3: a write after the last line is not seen", "      if (!open) {", "      if (!open) return null;\n      if (!open) {", "hook", "after the last line"],
  ["copy", "S5: the copy never says that it is old", "=== print ? null : from", "=== print ? null : null", "switch", "a copy that no longer"],
  ["copy", "S5: a repository that is gone is not noticed", "  } catch {\n    return from;", "  } catch {\n    return null;", "switch", "a copy that no longer"],
  ["copy", "S5: the names of the files are left out, so the copy starts nothing", '"$1$2.mjs$1"', '"$1$2.ts$1"', "switch", "spaces, quotes"],
  ["switch", "S6: a write waits for a hanging program for a minute", "timeout: 6 }", "timeout: 60 }", "switch", "what Claude Code is told"],
  ["switch", "Edit has no hook", '"Write|Edit"', '"Write"', "switch", "what Claude Code is told"],
  ["switch", "a failing hook blocks", 'onFailure: "continue"', 'onFailure: "block"', "switch", "what Claude Code is told"],
  ["switch", "S7: open sessions are not named", " Sessions that are still open are not limited any more either, but may report a failed hook until you start them anew.", "", "switch", "on and off touch"],
  ["switch", "S8: two switches do not wait for each other", "  return alone(dirname(settingsFile()), () => {\n    readSettings(root);", "  return ((_: string, f: () => string) => f())(\"\", () => {\n    readSettings(root);", "switch", "two switches"],
  ["switch", "enabled for all is forgotten by off", "enabled === true || Object", "Object", "switch", "on for every folder"],
  ["hook", "replace_all replaces once", "input.replace_all === true ?", "false ?", "hook", "replace_all"],
  ["hook", "a prompt without a count is not reported", 'if (begun.notes.includes("unmeasured"))', "if (false)", "hook", "a prompt whose count"],
  ["hook", "a failure is not written down", "logError(stateHome(), `${e.hook_event_name}: ${reason}`);", "", "hook", "a prompt whose count"],
  ["hook", "the mark of a failure stays after the session", "for (const folder of places()) rmSync(told(e, folder), { force: true });", "", "hook", "after a failure the end"],
  ["hook", "a session in a worktree is not recorded", "prompt ? mainOf(root) : null", "null", "hook", "worktrees"],
  ["task", "a write into a worktree is not recorded", "mainOf(own) === root", "false", "hook", "worktrees"],
  ["hook", "the version is not kept", '?.[1]?.replaceAll("-", ".") ?? null', "?.[2] ?? null", "hook", "the version of"],
  ["cli", "ten lines are taken for ten units", 'whole("lines") * UNITS_PER_LINE', 'whole("lines")', "hook", "an estimate in lines"],
  ["text", "the first text asks for units", "plan --lines N --kind K\\` before", "plan --units N --kind K\\` before", "budget", "R-H1: every"],
  ["measure", "findings are left out of the end too", "options.brief ? []", "true ? []", "budget", "R-"],
];
const run = (dir, file, words) =>
  new Promise((done) => {
    const p = spawn(process.execPath, ["--no-warnings", "--test", "--test-reporter=tap", ...(words ? [`--test-name-pattern=${words}`] : []), `src/limit/${file}.test.ts`], { cwd: dir, env: { ...process.env, NODE_TEST_CONTEXT: undefined } });
    let out = "";
    p.stdout.on("data", (b) => (out += b));
    p.on("close", (code) => done(code === 0 ? "" : ([...out.matchAll(/not ok \d+ - (.*)/g)].map((m) => m[1]).find((n) => n !== "in Claude Code") ?? "error")));
  });
const list = DAMAGE.map((d, i) => [i, ...d]).filter((d) => d[2].includes(pick));
const said = [];
async function next() {
  for (let d; (d = list.shift()); ) {
    const [i, file, what, from, to, test, words] = d;
    const dir = join(work, String(i));
    mkdirSync(dir, { recursive: true });
    for (const f of ["src", "package.json"]) cpSync(join(ROOT, f), join(dir, f), { recursive: true });
    const at = join(dir, `src/limit/${file}.ts`);
    const text = readFileSync(at, "utf8");
    let by = "";
    if (text.split(from).length !== 2) by = `BAD DAMAGE (${text.split(from).length - 1} places)`;
    else {
      writeFileSync(at, text.replace(from, () => to).replace(/import \{ (.*)lstatSync, /, (m, a) => (to.startsWith("statSync") ? `import { ${a}lstatSync, statSync, ` : m)));
      by = await run(dir, test, words);
      for (const t of by === "" ? ["budget", "hook", "switch", "claude"] : []) if ((by = await run(dir, t)) !== "") break;
    }
    said[i] = `${by === "" ? "NOT NOTICED" : "noticed    "} | ${file.padEnd(7)} | ${what} | ${by.slice(0, 110)}`;
    console.error(said[i]);
    rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
  }
}
await Promise.all([1, 2, 3, 4].map(next));
console.log(said.filter(Boolean).join("\n"));
console.log(`\n${said.filter((s) => s?.startsWith("noticed ")).length} of ${said.filter(Boolean).length} noticed`);
