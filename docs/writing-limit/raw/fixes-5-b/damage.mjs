// Damages the lines of this round in one place at a time (12), and again those that the review saw go unnoticed (9: the tenth cannot show for an administrator), and looks whether a test notices. node damage.mjs EMPTY_FOLDER [part of a name]
// HFY_CLAUDE set: also the tests in Claude Code. Only the test that should notice is run: a damage it misses counts as missed.
import { spawn } from "node:child_process";
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../../../../", import.meta.url));
const [work, pick = ""] = process.argv.slice(2);
// file, what, from, to, test file, words of the test's name
const DAMAGE = [
  ["hook", "1: any blank before the command (as before)", "/^[ \\t\\n]*hfy", "/^\\s*hfy", "hook", "before our command stands"],
  ["hook", "1: the same, seen in Claude Code", "/^[ \\t\\n]*hfy", "/^\\s*hfy", "claude", "no odd blank"],
  ["hook", "1: a line end before the command is no longer taken", "/^[ \\t\\n]*hfy", "/^[ \\t]*hfy", "hook", "before our command stands"],
  ["hook", "2: patterns are allowed (as before)", "\\\\*?[~]*)?$/", "\\\\]*)?$/", "hook", "no command without a question"],
  ["hook", "2: braces are allowed", "$`(){}\\\\*?", "$`()\\\\*?", "hook", "no command without a question"],
  ["hook", "2: a backslash is allowed", "{}\\\\*?[~]", "{}*?[~]", "hook", "no command without a question"],
  ["switch", "3: the sentence is enough, whatever the name (as before)", "  if (!OURS.some((f) => join(plugin(), f) === name)) return false;\n", "", "switch", "a file is ours only"],
  ["switch", "3: the name is enough, whatever is in it", ".includes(MARK)", ".includes(\"\")", "switch", "what is not ours"],
  ["switch", "3: half a file of ours counts as the person's", 'path.replace(/\\.\\d+\\.tmp$/, "")', "path", "switch", "our names are"],
  ["hook", "longer line: our folder is not put first on the path (as before)", "    firstOnPath();\n", "", "claude", "a longer line"],
  ["hook", "longer line: our folder comes last on the path", 'BIN)}:"$PATH"\\n`', 'BIN)}:"$PATH"\\n`.replace(/PATH=(.*):("\\$PATH")/, "PATH=$2:$1")', "claude", "a longer line"],
  ["switch", "link: replaced by a file (as before)", "lstatSync(file, { throwIfNoEntry: false })?.isSymbolicLink() ?", "false ?", "switch", "settings of the limit that are kept"],
  // The ones of the review.
  ["hook", "review: a line may follow", "[^\\n\\r;&|", "[^\\r;&|", "hook", "only our own commands"],
  ["switch", "review: a very large file with the sentence is ours", "size < 1_000_000 &&", "true &&", "switch", "a file is ours only"],
  ["switch", "review: a folder of the person below ours is emptied too", "FOLDERS.some((f) => join(plugin(), f) === path)", "true", "switch", "a file is ours only"],
  ["switch", "review: off that fails says nothing of the reason", ': ${(e as Error).message.split("\\n")[0]}.', ".", "switch", "a full disk"],
  ["state", "review: a lock is waited for beyond the time of the hook", "Math.min(WAIT_MS, Math.max(1000, DEADLINE.at - Date.now()))", "WAIT_MS", "state", "in a hook the lock"],
  ["hook", "review: after a failure the limit goes on", "    if (!ending) return null;", "", "hook", "after a failure the limit rests"],
  ["hook", "review: two writes at once after the last line are a failure", 'if (/is being started/.test((error as Error).message)) return null; // two writes at once', "", "hook", "two writes at once"],
  ["text", "review: with a request for a plan before a second session it says nothing was limited", "v.plan_refused || v.refusals + v.send_backs_used > 0", "v.refusals + v.send_backs_used > 0", "budget", "the line for the person"],
  ["text", "review: the send-back names an estimate nobody gave", 'v.notes.includes("no-plan") ? "there was no plan"', 'false ? "there was no plan"', "budget", "R-H1"],
];
const run = (dir, file, words) =>
  new Promise((done) => {
    const p = spawn(process.execPath, ["--no-warnings", "--test", "--test-reporter=tap", `--test-name-pattern=${words}`, `src/limit/${file}.test.ts`], { cwd: dir, env: { ...process.env, NODE_TEST_CONTEXT: undefined } });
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
      writeFileSync(at, text.replace(from, () => to));
      by = await run(dir, test, words);
    }
    said[i] = `${by === "" ? "NOT NOTICED" : "noticed    "} | ${file.padEnd(6)} | ${what} | ${by.slice(0, 110)}`;
    console.error(said[i]);
    rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
  }
}
await Promise.all([1, 2, 3].map(next));
console.log(said.filter(Boolean).join("\n"));
console.log(`\n${said.filter((s) => s?.startsWith("noticed ") && !s.includes("| BAD DAMAGE")).length} of ${said.filter(Boolean).length} noticed`);
