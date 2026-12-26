// Work that is too large for its plan, on a copy of a repository: 300 lines are planned, then one file of 1.2 to 6 times as many is written, and written again
// if refused. The lines are the repository's own product code.
//   node --no-warnings oversized.mjs REPO_OF_THE_VERSION REPOSITORY NEW_WORK_FOLDER
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const [given, repository, work] = process.argv.slice(2);
const tool = realpathSync(given);
const { units } = await import(pathToFileURL(join(tool, "src/limit/units.ts")).href);
mkdirSync(work, { recursive: true });
const source = execFileSync("git", ["-C", repository, "ls-files", "src/*.ts"], { encoding: "utf8" }).split("\n").filter((p) => p && !p.includes("test"))
  .flatMap((p) => readFileSync(join(repository, p), "utf8").split("\n")).filter((l) => l.trim() && !/^\s*(\/\/|\/\*|\*|import )/.test(l));
for (const times of [1.2, 1.4, 2, 6]) {
  const dir = join(realpathSync(work), `x${times}`);
  execFileSync("git", ["-c", "core.hooksPath=/dev/null", "clone", "-q", "--no-hardlinks", repository, dir]);
  const home = `${dir}.home`;
  const env = { PATH: process.env.PATH, HOME: home, XDG_CONFIG_HOME: join(home, "config"), XDG_STATE_HOME: join(home, "state") };
  mkdirSync(join(home, "config/hfy-limit"), { recursive: true });
  writeFileSync(join(home, "config/hfy-limit/config.json"), JSON.stringify({ repos: { [dir]: { enabled: true } } }));
  const hook = (event, more = {}) => {
    const r = spawnSync(process.execPath, ["--no-warnings", join(tool, "src/limit/hook.ts")], { input: JSON.stringify({ session_id: "s", cwd: dir, hook_event_name: event, ...more }), encoding: "utf8", env, cwd: dir });
    return r.stdout === "" ? {} : JSON.parse(r.stdout);
  };
  hook("UserPromptSubmit");
  const plan = spawnSync(process.execPath, ["--no-warnings", join(tool, "src/limit/cli.ts"), "plan", "--lines", "300", "--kind", "feature"], { cwd: dir, encoding: "utf8", env: { ...env, CLAUDE_CODE_SESSION_ID: "s" } }).stdout;
  const line = Number(/above ([\d,]+)|The line is ([\d,]+)/.exec(plan)?.slice(1).find(Boolean)?.replaceAll(",", ""));
  const content = `${source.slice(0, Math.round(300 * times)).join("\n")}\n`;
  const said = [1, 2].map(() => {
    const s = hook("PreToolUse", { tool_name: "Write", tool_input: { file_path: join(dir, "src/new.ts"), content } }).hookSpecificOutput;
    return s?.permissionDecision === "deny" ? "refused" : /over its limit/.test(s?.additionalContext ?? "") ? "let in, cut asked" : s?.additionalContext ? "let in with a remark" : "let in";
  });
  if (said[0] !== "refused") said.length = 1;
  if (said.at(-1) !== "refused") writeFileSync(join(dir, "src/new.ts"), content);
  const end = hook("Stop", { background_tasks: [] });
  console.log(`${times} x 300 lines = ${units(content)} units, ${(units(content) / line).toFixed(2)} x the line of ${line}: ${said.join(", then the same again: ")}; at the end ${end.hookSpecificOutput?.additionalContext ? "sent back" : "not sent back"}`);
}
