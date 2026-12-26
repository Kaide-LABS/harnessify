// Shared by the tests of the scout: a project and a home of their own, both with a space in their path.
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { commit, git, put, tmp } from "../limit/testkit.ts";
import type { Files } from "../limit/testkit.ts";
import { CLI, HOOK, NODE, HFY } from "./texts.ts";

export interface Ran { status: number | null; stdout: string; stderr: string }
export function desk(files: Files = { "a.js": "export const a = 1;\n" }, isGit = true) {
  const base = tmp();
  const dir = join(base, "a project");
  const home = join(base, "my home");
  mkdirSync(dir);
  mkdirSync(home);
  if (isGit) {
    git(dir, "init", "-q", "-b", "main");
    commit(dir, files);
  } else put(dir, files);
  const env: NodeJS.ProcessEnv = { ...process.env, HOME: home, USERPROFILE: home, XDG_STATE_HOME: join(home, "state"), XDG_CONFIG_HOME: join(home, ".config"), CLAUDE_CONFIG_DIR: join(home, ".claude"), CLAUDE_PROJECT_DIR: undefined, CLAUDE_CODE_SUBAGENT_MODEL: undefined, CLAUDE_CODE_SUBAGENT_MODEL_FORCE: undefined, HFY_DB: undefined, NODE_TEST_CONTEXT: undefined, CLAUDECODE: undefined, AI_AGENT: undefined };
  const hfy = (...args: string[]): Ran => spawnSync(NODE, ["--no-warnings", CLI, ...args], { cwd: dir, env, encoding: "utf8", maxBuffer: 1 << 26 });
  const later = (...args: string[]): Promise<Ran> =>
    new Promise((done) => {
      const p = spawn(NODE, ["--no-warnings", CLI, ...args], { cwd: dir, env });
      let stdout = "";
      let stderr = "";
      p.stdout.on("data", (b) => (stdout += b));
      p.stderr.on("data", (b) => (stderr += b));
      p.on("close", (status) => done({ status, stdout, stderr }));
    });
  /** What Claude Code would hand to a hook, and what the hook answers. */
  const hook = (input: object): Ran & { out: any } => {
    const r = spawnSync(NODE, ["--no-warnings", HOOK, "hfy-scout"], { cwd: dir, env, input: JSON.stringify({ session_id: "s1", cwd: dir, ...input }), encoding: "utf8" });
    return { ...r, out: r.stdout === "" ? null : JSON.parse(r.stdout).hookSpecificOutput };
  };
  const bash = (command: string, agent?: string) => hook({ hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: { command }, ...(agent === undefined ? {} : { agent_type: agent, agent_id: `id-${agent}` }) });
  return { base, dir, home, env, hfy, later, hook, bash, put: (more: Files) => put(dir, more) };
}
export { HFY };
