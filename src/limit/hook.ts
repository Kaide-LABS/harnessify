// What Claude Code starts at fixed moments of a session (SPEC.md 9.5): one event as JSON comes in, at most one JSON object goes out. It must never hold up the
// person's work: whatever goes wrong here, the exit code is 0, the write goes ahead, the person is told once, and for the rest of the session
// the limit stays out of the way. So a git that hangs or is slow costs its wait once and not at every write.

import { appendFileSync, existsSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type * as Copy from "./copy.ts";
import { logError, readSettings, stateHome } from "./state.ts";
import type * as Tasks from "./task.ts";
import type * as Texts from "./text.ts";
import { DEADLINE, enclosing, mainOf } from "./tree.ts";

interface Event {
  readonly hook_event_name: string;
  readonly session_id: string;
  readonly cwd: string;
  readonly source?: string;
  readonly tool_name?: string;
  readonly tool_input?: Record<string, unknown>;
  readonly background_tasks?: readonly { readonly type?: string }[];
}

const load = createRequire(import.meta.url);
/** Claude Code tells the programs it starts who it is: `claude-code_2-1-358_harness`. */
const VERSION = /^claude-code_(\d+-\d+-\d+)/.exec(process.env.AI_AGENT ?? "")?.[1]?.replaceAll("-", ".") ?? null;
/** Our own commands need no question to the person, if nothing else is in the line. Before the name stands only what a shell takes for a blank: any other sign would become part of
 * the path put in there. And nothing in it may make the shell look into a folder, which can be one of another computer: no patterns, no `~`, no braces, no backslash. */
const OWN = /^[ \t\n]*hfy-limit (plan|replan|except|status)( [^\n\r;&|<>$`(){}\\*?[~]*)?$/;
/** Agents at work in the background: the turn ends, the work does not. */
const AGENTS = ["subagent", "teammate", "workflow"];
/** The folder beside this one with our command in it, as Bash writes it, also on Windows. */
const BIN = fileURLToPath(new URL("../bin", import.meta.url)).replaceAll("\\", "/");
const quoted = (path: string): string => `'${path.replaceAll("'", "'\\''")}'`;

/** Puts our command before any other of its name for every shell command of the session. So a longer line, which the person is asked about or has allowed, starts ours as well. */
function firstOnPath(): void {
  const file = process.env.CLAUDE_ENV_FILE; // Claude Code runs what is in it before each command
  if (!file) return;
  const line = `export PATH=${quoted(process.platform === "win32" ? BIN.replace(/^([A-Za-z]):/, (_, drive: string) => `/${drive.toLowerCase()}`) : BIN)}:"$PATH"\n`;
  if (!existsSync(file) || !readFileSync(file, "utf8").includes(line)) appendFileSync(file, line);
}

function answer(e: Event): object | null {
  const folder = process.env.CLAUDE_PROJECT_DIR ?? e.cwd;
  if (!existsSync(folder)) return null;
  const here = realpathSync.native(folder);
  const root = enclosing(here) ?? here;
  const prompt = e.hook_event_name === "UserPromptSubmit";
  // Other folders pay for this look and no more.
  if (!readSettings(root).enabled) {
    const main = prompt ? mainOf(root) : null;
    if (main === null || !readSettings(main).enabled) return null;
    return (load("./task.ts") as typeof Tasks).unlimited(main, e.session_id, VERSION) ? { systemMessage: (load("./text.ts") as typeof Texts).inWorktree(main) } : null;
  }
  const says = (more: object): object => ({ hookSpecificOutput: { hookEventName: e.hook_event_name, ...more } });
  const input = e.tool_input ?? {};
  if (typeof input.command === "string") {
    if (!OWN.test(input.command)) return null;
    // By its full path, so that nothing else of that name on the PATH is run without a question. The name stays the last part of it: by that Claude Code finds the person's own rules for it.
    return says({ permissionDecision: "allow", updatedInput: { ...input, command: input.command.replace("hfy-limit", () => quoted(`${BIN}/hfy-limit`)) } });
  }

  if (e.hook_event_name === "SessionStart") {
    firstOnPath();
    if (e.source !== "compact") return null;
  }

  const T = load("./task.ts") as typeof Tasks;
  T.host.here = true;
  DEADLINE.ms = e.hook_event_name === "PreToolUse" ? 3000 : 5000;
  DEADLINE.at = Date.now() + DEADLINE.ms;
  const ending = e.hook_event_name === "SessionEnd";
  if (failedBefore(e)) {
    if (!ending) return null;
    DEADLINE.at = 0; // git is not waited for again: what is open is closed without a count
  }
  const a = T.at(folder, "none", ending);
  if (a === null) return null;
  const t = T.latest(a, e.session_id);
  const open = t !== null && !t.closed;
  const number = t === null ? 1 : Number(t.task.split(".").at(-1)) + (open ? 0 : 1);
  const id = `${e.session_id}.${number}`;
  const mine = { ...a, id };
  const start = (): ReturnType<typeof Tasks.start> => {
    const begun = T.start(mine, undefined, "claude-code", VERSION);
    if (begun.notes.includes("unmeasured")) uncounted(begun.notes);
    return begun;
  };

  switch (e.hook_event_name) {
    case "UserPromptSubmit": {
      // A turn that was interrupted, or waits for agents or an answer, goes on with its task.
      if (open && t.starting === null) return null;
      const { message, mode } = start();
      if (number > 1) return null;
      const from = (load("./copy.ts") as typeof Copy).outdated();
      const old = from === null ? null : { systemMessage: (load("./text.ts") as typeof Texts).outdatedCopy(from) };
      return mode === "limit" ? { ...old, ...says({ additionalContext: message }) } : old;
    }
    case "SessionStart": {
      // Only after the conversation was compacted: what was said before may be gone from it.
      const text = T.again(a.settings, open ? t : null);
      return text === "" ? null : says({ additionalContext: text });
    }
    case "PreToolUse": {
      if (typeof input.file_path !== "string") return null;
      // After the last line someone else's hook, or a message, can make Claude go on: that is a task of its own.
      if (!open) {
        try {
          start();
        } catch (error) {
          if (/is being started/.test((error as Error).message)) return null; // two writes at once
          throw error;
        }
      }
      const { decision, text } = T.write(mine, input.file_path, (now) => {
        if (typeof input.content === "string") return input.content;
        const [plain, from, to] = [now.replaceAll("\r\n", "\n"), input.old_string, input.new_string];
        if (typeof from !== "string" || typeof to !== "string" || !plain.includes(from)) return null;
        return input.replace_all === true ? plain.split(from).join(to) : plain.replace(from, () => to);
      });
      // A write that goes ahead gets no decision of ours, so that the person's own rules and questions stay as they are.
      if (decision === "allow") return text === "" ? null : says({ additionalContext: text });
      return says({ permissionDecision: decision === "ask" ? "ask" : "deny", permissionDecisionReason: text });
    }
    case "Stop": {
      if (!open || e.background_tasks?.some((b) => AGENTS.includes(b.type ?? ""))) return null;
      const v = T.check(mine, false);
      // As added context it makes the agent go on just as "block" does, but it is put into the conversation once and not twice.
      if (v.verdict === "send_back") return says({ additionalContext: v.message });
      // A plan with nothing written yet waits for the answer to a question; a task without a count has been spoken of.
      if (v.counted === null || (v.counted === 0 && t.plan !== null)) return null;
      const { summary, counted, notes } = T.close(mine);
      if (counted === null) uncounted(notes);
      return counted === 0 ? null : { systemMessage: summary };
    }
    case "SessionEnd":
      for (const folder of places()) rmSync(told(e, folder), { force: true });
      if (open) T.close(mine);
  }
  return null;
}

const uncounted = (notes: readonly string[]): never => {
  throw new Error(notes.find((n) => n.startsWith("count-failed:"))?.slice(13));
};
const places = (): string[] => [stateHome(), tmpdir()];
const told = (e: Event, folder: string): string => join(folder, `hfy-limit-told-${e.session_id.replace(/[^\w-]/g, "")}`);
const failedBefore = (e: Event): boolean => places().some((folder) => existsSync(told(e, folder)));
/** Is this the first failure of the session? Where nothing can be written, it is said once for each prompt. */
function first(e: Event): boolean {
  for (const folder of places()) {
    try {
      mkdirSync(folder, { recursive: true, mode: 0o700 });
      writeFileSync(told(e, folder), "", { flag: "wx", mode: 0o600 });
      return true;
    } catch {
      if (existsSync(told(e, folder))) return false; // another hook was faster
    }
  }
  return e.hook_event_name === "UserPromptSubmit";
}

function hook(text: string): object | null {
  let e: Event;
  try {
    e = JSON.parse(text) as Event;
    if (typeof e.session_id !== "string" || typeof e.cwd !== "string") return null;
  } catch {
    return null;
  }
  try {
    return answer(e);
  } catch (error) {
    const reason = String((error as Error).message).split("\n")[0] as string;
    const say = first(e);
    try {
      logError(stateHome(), `${e.hook_event_name}: ${reason}`);
    } catch {
      // The person is told all the same.
    }
    const { w7 } = load("./text.ts") as typeof Texts;
    return say ? { systemMessage: w7(reason, stateHome()) } : null;
  }
}

const out = hook(readFileSync(0, "utf8"));
if (out !== null) process.stdout.write(`${JSON.stringify(out)}\n`);
