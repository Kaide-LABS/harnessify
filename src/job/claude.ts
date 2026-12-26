// Starts Claude Code for one job and reads what it left behind.
import { spawn } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

/** The request goes through standard input: a long one does not fit on every command line, and an option such as `--allowedTools` would swallow it. */
export function start(request: string, options: string[]): Promise<{ status: number; printed: string }> {
  return new Promise((done) => {
    const p = spawn("claude", ["-p", "--output-format", "json", ...options], { stdio: ["pipe", "pipe", "inherit"] });
    const printed: Buffer[] = [];
    p.stdout.on("data", (b) => printed.push(b));
    p.stdin.on("error", () => {}); // it ended before it read the request
    p.stdin.end(request);
    // At the terminal Ctrl-C reaches Claude Code too. We wait for it, so that the job is still counted.
    process.on("SIGINT", () => {});
    process.on("SIGTERM", () => p.kill());
    p.on("error", (e) => {
      console.error(`hfy-job: claude could not be started (${(e as NodeJS.ErrnoException).code})`);
      done({ status: 127, printed: "" });
    });
    p.on("close", (code) => done({ status: code ?? 1, printed: Buffer.concat(printed).toString("utf8") }));
  });
}

const list = (dir: string): string[] => {
  try {
    return readdirSync(dir);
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
    return { record, helpers: list(dir).filter((f) => f.endsWith(".jsonl")).flatMap((f) => read(join(dir, f)) ?? []) };
  }
  return { record: null, helpers: [] };
}
