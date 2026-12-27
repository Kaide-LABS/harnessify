// Starts Claude Code for one job and reads what it left behind.
import { spawn } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { running } from "./stop.ts";

/** The request goes through standard input: a long one does not fit on every command line, and an option such as `--allowedTools` would swallow it. */
export function start(request: string, options: readonly string[]): Promise<{ status: number; printed: string; started: boolean }> {
  return new Promise((done) => {
    const env = { ...process.env };
    process.env.NoDefaultCurrentDirectoryInExePath = "1"; // else Windows would take a claude.exe that lies in the project
    const p = spawn("claude", ["-p", "--output-format", "json", ...options], { env, stdio: ["pipe", "pipe", "inherit"] });
    // only for that start: the person's check may well be a program of the project
    if (env.NoDefaultCurrentDirectoryInExePath === undefined) delete process.env.NoDefaultCurrentDirectoryInExePath;
    const printed: Buffer[] = [];
    p.stdout.on("data", (b) => printed.push(b));
    p.stdin.on("error", () => {}); // it ended before it read the request
    p.stdin.end(request);
    // We always wait for Claude Code, so that the job is still counted. After a SIGINT it says what it used; after a SIGTERM it does not.
    // On Windows it hears Ctrl-C and the closed window itself, and `kill` would end it at once and leave what it started.
    const late: NodeJS.Timeout[] = [];
    const end = (signal: NodeJS.Signals, ms: number): void => void late.push(setTimeout(() => p.kill(signal), ms));
    running((signal) => {
      if (process.platform === "win32") return;
      if (signal === "SIGINT") return end("SIGINT", 1000); // at the terminal Ctrl-C has reached it already
      end("SIGINT", 0);
      end("SIGTERM", 5000);
    });
    p.on("error", (e) => {
      console.error(`hfy-job: claude could not be started (${(e as NodeJS.ErrnoException).code})`);
      running(null);
      done({ status: 127, printed: "", started: false });
    });
    p.on("close", (code) => (late.forEach(clearTimeout), running(null), done({ status: code ?? 1, printed: Buffer.concat(printed).toString("utf8"), started: true })));
  });
}

const list = (dir: string, recursive = false): string[] => {
  try {
    return readdirSync(dir, { recursive, encoding: "utf8" });
  } catch {
    return [];
  }
};
const read = (file: string): string | null => {
  try {
    return readFileSync(file, "utf8");
  } catch {
    return null;
  }
};
/** The record of a session, and those of its helpers. */
export function records(session: unknown): { record: string | null; helpers: string[] } {
  if (typeof session !== "string" || !/^[\w-]+$/.test(session)) return { record: null, helpers: [] };
  const projects = join(process.env.CLAUDE_CONFIG_DIR || join(homedir(), ".claude"), "projects");
  for (const project of list(projects)) {
    const record = read(join(projects, project, `${session}.jsonl`));
    if (record === null) continue;
    const dir = join(projects, project, session, "subagents");
    return { record, helpers: list(dir, true).filter((f) => f.endsWith(".jsonl")).flatMap((f) => read(join(dir, f)) ?? []) };
  }
  return { record: null, helpers: [] };
}
