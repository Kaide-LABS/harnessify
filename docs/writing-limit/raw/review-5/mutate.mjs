// Small damages in the code of phase 5, each in a copy; do the tests notice? node mutate.mjs [part/of]. Other damages than those of raw/phase-5/damage.txt.
import { cpSync, readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs"; import { spawnSync } from "node:child_process"; import { join } from "node:path"; import { tmpdir } from "node:os"; import { ROOT } from "./lib.mjs";
const M = [
 ["hook", "the plan command is let through with a bracket", "<>$`(){}", "<>$`){}"],
 ["hook", "a backslash is let through", "{}\\\\]*", "{}]*"],
 ["hook", "background shells keep nothing open, teammates neither", '["subagent", "teammate", "workflow"]', '["subagent"]'],
 ["hook", "a waiting git gets a minute in a prompt", '? 3000 : 5000', '? 3000 : 60000'],
 ["hook", "the session's folder is taken from cwd only", "process.env.CLAUDE_PROJECT_DIR ?? e.cwd", "e.cwd"],
 ["hook", "a deleted folder is an error", "if (!existsSync(folder)) return null;", ""],
 ["hook", "the first text also in show mode", ' && mode === "limit" ?', " ?"],
 ["hook", "the number of the next task is always one higher", "+ (open ? 0 : 1)", "+ 1"],
 ["hook", "a prompt without a count is not reported", 'if (notes.includes("unmeasured")) throw', 'if (false) throw'],
 ["hook", "replace_all replaces once", "input.replace_all === true ?", "false ?"],
 ["hook", "ask becomes a refusal", 'decision === "ask" ? "ask" : "deny"', '"deny"'],
 ["hook", "the end is judged as final at once", "T.check(mine, false)", "T.check(mine, true)"],
 ["hook", "a send-back is a message to the person", "return says({ additionalContext: v.message })", "return { systemMessage: v.message }"],
 ["hook", "a line for tasks with nothing written", "return counted === 0 ? null :", "return"],
 ["hook", "a plan with nothing written is closed", "|| (v.counted === 0 && t.plan !== null)", ""],
 ["hook", "the mark of a failure stays after the session", "for (const folder of places()) rmSync(told(e, folder), { force: true });", ""],
 ["hook", "a failure is not written into errors.log", "logError(stateHome(), `${e.hook_event_name}: ${reason}`);", ""],
 ["hook", "the mark of a failure is only in the records' folder", "[stateHome(), tmpdir()]", "[stateHome()]"],
 ["hook", "after a failure the end closes nothing", "if (!ending && failedBefore(e))", "if (failedBefore(e))"],
 ["switch", "hooks run without a limit of time", "timeout: 30, ", ""],
 ["switch", "a write waits up to a minute", "timeout: 10 }", "timeout: 60 }"],
 ["switch", "a failing hook blocks", 'onFailure: "continue"', 'onFailure: "block"'],
 ["switch", "Edit has no hook", '"Write|Edit"', '"Write"'],
 ["switch", "the text comes at every start of a session", 'matcher: "compact", ', ""],
 ["switch", "our hook runs for every shell command", ", if: `Bash(${NAME} *)`", ""],
 ["switch", "quotes in a path break the command", `.replaceAll("'", "'\\\\''")`, ""],
 ["switch", "the manifest is removed last", "  rmSync(join(plugin(), MANIFEST), { force: true });\n", ""],
 ["switch", "CLAUDE_CONFIG_DIR is not looked at", "process.env.CLAUDE_CONFIG_DIR || ", ""],
 ["switch", "a folder reached by a link is another folder", "(existsSync(k) ? realpathSync.native(k) : k) === root", "k === root"],
 ["switch", "enabled for all is forgotten by off", "enabled === true || Object", "Object"],
 ["switch", "settings readable by everyone", "0o600);\n  return now", "0o644);\n  return now"],
 ["switch", "on in a folder below stands for that folder", "return enclosing(here) ?? here;", "return here;"],
 ["task", "a folder below without git closes nothing", "(closing || id === undefined)", "(id === undefined)"],
 ["task", "a link is weighed", "!there.isFile() || ", ""],
 ["task", "a write is not kept in the sum when it lies near the line", "t.most = t.counted + (answer", "t.most = 0 * (answer"],
 ["task", "the other session's newest task is taken for the last", "Math.max(...numbers)", "Math.min(...numbers)"],
 ["budget", "the estimate also moves the line of refuse_at budget", 's.refuse_at === "estimate" ? cap : 0', "cap"],
 ["budget", "without a plan 700 is assumed", "Math.max(t.settings.default_estimate, t.settings.plan_above)", "t.settings.default_estimate"],
 ["text", "the text names no limit of lines", "plan_above / 10", "plan_above"],
 ["text", "a refusal offers what cannot help", "exceptionLimit(t) > (t.refuse_above as number)", "true"],
];
const [part = 1, of = 1] = (process.argv[2] ?? "1/1").split("/").map(Number);
for (const [i, [file, what, from, to]] of M.entries()) { if (i % of !== part - 1) continue;
  const dir = mkdtempSync(join(tmpdir(), "hfy-m-")); cpSync(join(ROOT, "src/limit"), join(dir, "src/limit"), { recursive: true }); cpSync(join(ROOT, "package.json"), join(dir, "package.json"));
  const f = join(dir, `src/limit/${file}.ts`); const s = readFileSync(f, "utf8"); if (s.split(from).length !== 2) { console.log(`BAD (${s.split(from).length - 1}) | ${file} | ${what}`); rmSync(dir, { recursive: true }); continue; }
  writeFileSync(f, s.replace(from, () => to));
  let by = ""; for (const t of file === "budget" || file === "text" ? ["hook", "budget"] : file === "switch" ? ["switch", "hook"] : ["hook"]) { const r = spawnSync(process.execPath, ["--no-warnings", "--test", `src/limit/${t}.test.ts`], { cwd: dir, encoding: "utf8", env: { ...process.env, NODE_TEST_CONTEXT: undefined } }); if (r.status !== 0) { by = /not ok \d+ - (.*)/.exec(r.stdout)?.[1] ?? "error"; break; } }
  if (by === "" && process.env.HFY_CLAUDE) { const r = spawnSync(process.execPath, ["--no-warnings", "--test", "src/limit/claude.test.ts"], { cwd: dir, encoding: "utf8" }); if (r.status !== 0) by = "in Claude Code: " + (/ {4}not ok \d+ - (.*)/.exec(r.stdout)?.[1] ?? "error"); }
  console.log(`${by === "" ? "NOT NOTICED" : "noticed"} | ${file} | ${what} | ${by.slice(0, 110)}`); rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
}
