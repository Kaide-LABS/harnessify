// The one way git is started here: by the full path that was found outside the project at `adapt on`, with a time limit, and only with commands that read objects. The project's own
// settings can name programs (monitor, hooks, pager, filters, signatures); none of the commands below starts them, and the switches make sure.

import { spawnSync } from "node:child_process";

const SAFE = ["--no-pager", "-c", "core.fsmonitor=false", "-c", "core.hooksPath=", "-c", "core.pager=cat", "-c", "log.showSignature=false", "-c", "diff.external=", "-c", "core.untrackedCache=false"];
/** All calls of git in one run of our program share this time. */
export const LIMIT = { until: Infinity, ms: 30_000 };
export function limit(ms: number): void {
  LIMIT.until = Date.now() + ms;
  LIMIT.ms = ms;
}

export function git(program: string, project: string, args: readonly string[], input?: string, most = LIMIT.ms): Buffer | null {
  const left = Math.floor(Math.min(most, LIMIT.until - Date.now()));
  if (left < 50) throw new Error("git took too long");
  // whatever the project or the session has set for git is not handed on
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(?:GIT_|NODE_|LD_|DYLD_)/i.test(k)));
  const r = spawnSync(program, [...SAFE, ...args], {
    cwd: project, input: input ?? "", timeout: left, killSignal: "SIGKILL", maxBuffer: 1 << 28, windowsHide: true, stdio: ["pipe", "pipe", "ignore"],
    env: { ...env, LC_ALL: "C", GIT_OPTIONAL_LOCKS: "0", GIT_NO_LAZY_FETCH: "1", GIT_ALLOW_PROTOCOL: "none", GIT_TERMINAL_PROMPT: "0", GIT_PAGER: "cat", NoDefaultCurrentDirectoryInExePath: "1" },
  });
  if ((r.error as NodeJS.ErrnoException | undefined)?.code === "ETIMEDOUT") throw new Error("git took too long");
  if (r.error !== undefined) throw new Error("git could not be started");
  return r.status === 0 ? r.stdout : null;
}
