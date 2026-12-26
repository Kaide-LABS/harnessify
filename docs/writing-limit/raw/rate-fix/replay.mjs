// The recorded writes of the hand sessions, given to the hook of a version of the tool, on a copy of the repository each session began with. No command of a session
// is run: of the shell lines only the estimate of `hfy-limit plan` is taken. A second write of a file that the session made only because the first was refused is left
// out where the first is let in here.
//   node --no-warnings replay.mjs REPO_OF_THE_VERSION FOLDER_OF_THE_SESSIONS NEW_WORK_FOLDER
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { read } from "./sessions.mjs";

const [given, hand, work, part = "1"] = process.argv.slice(2); // part: how much of each recorded estimate is stated
const tool = realpathSync(given); // the hook runs in the copy, which holds a tool of its own
mkdirSync(work, { recursive: true });
for (const name of ["small", "under", "big", "bigbudget"]) {
  const dir = join(realpathSync(work), name);
  execFileSync("git", ["-c", "core.hooksPath=/dev/null", "clone", "-q", "--no-hardlinks", join(hand, name), dir]);
  const home = `${dir}.home`;
  const env = { PATH: process.env.PATH, HOME: home, XDG_CONFIG_HOME: join(home, "config"), XDG_STATE_HOME: join(home, "state") };
  mkdirSync(join(home, "config/hfy-limit"), { recursive: true });
  writeFileSync(join(home, "config/hfy-limit/config.json"), JSON.stringify({ repos: { [dir]: { enabled: true } } }));
  const hook = (event, more = {}) => {
    const r = spawnSync(process.execPath, ["--no-warnings", join(tool, "src/limit/hook.ts")], { input: JSON.stringify({ session_id: name, cwd: dir, hook_event_name: event, ...more }), encoding: "utf8", env, cwd: dir });
    return r.stdout === "" ? {} : JSON.parse(r.stdout);
  };
  hook("UserPromptSubmit");
  console.log(`\n${name}`);
  const s = read(name);
  const from = /\/jobs\/hand\/[a-z]+$/;
  const refusedThen = new Set();
  const inHere = new Set();
  let denied = 0, cuts = 0, thrown = 0, wrote = 0;
  for (const c of s.calls) {
    const result = s.results.get(c.id);
    const asked = c.name === "Bash" ? /hfy-limit plan --lines (\d+) --kind (\w+)/.exec(c.input.command) : null;
    if (asked !== null) {
      const stated = String(Math.round(asked[1] * part));
      const r = spawnSync(process.execPath, ["--no-warnings", join(tool, "src/limit/cli.ts"), "plan", "--lines", stated, "--kind", asked[2]], { cwd: dir, encoding: "utf8", env: { ...env, CLAUDE_CODE_SESSION_ID: name } });
      console.log(`  plan of ${stated} lines: ${/Budget: .*?\)\./.exec(r.stdout)?.[0] ?? r.stdout.trim()}`);
    }
    if (c.name !== "Write" && c.name !== "Edit") continue;
    const path = c.input.file_path;
    const root = path.split("/").slice(0, 6).join("/");
    if (!from.test(root)) continue;
    const rel = relative(root, path);
    if (result?.error && !/Write refused/.test(result.text)) continue; // the permissions of the session did not let it
    if (c.name === "Write" && refusedThen.has(rel) && inHere.has(rel)) {
      console.log(`  ${rel}: written again in the session after a refusal; not needed here`);
      continue;
    }
    if (result?.error) refusedThen.add(rel);
    const here = join(dir, rel);
    const input = { ...c.input, file_path: here };
    const said = hook("PreToolUse", { tool_name: c.name, tool_input: input }).hookSpecificOutput;
    const size = Math.round(JSON.stringify(c.input).length / s.perToken);
    if (c.name === "Write") wrote += size;
    if (said?.permissionDecision === "deny") {
      denied++, (thrown += size);
      console.log(`  ${c.name} ${rel}: REFUSED (about ${size} output tokens thrown away)`);
      continue;
    }
    inHere.add(rel);
    const text = said?.additionalContext ?? "";
    if (/over its limit/.test(text)) cuts++;
    if (c.name === "Write" || text !== "") console.log(`  ${c.name} ${rel}: let in${/over its limit/.test(text) ? ", cut asked" : text !== "" ? ", with a remark" : ""}`);
    mkdirSync(dirname(here), { recursive: true });
    if (c.name === "Write") writeFileSync(here, c.input.content);
    else if (existsSync(here)) writeFileSync(here, readFileSync(here, "utf8").replace(c.input.old_string, () => c.input.new_string));
  }
  const end = hook("Stop", { background_tasks: [] });
  console.log(`  at the end: ${end.systemMessage ?? end.hookSpecificOutput?.additionalContext?.split("\n")[0] ?? "nothing said"}`);
  console.log(`  refusals ${denied}, cuts asked ${cuts}, output tokens thrown away about ${thrown}`);
}
