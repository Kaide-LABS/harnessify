// What Claude Code starts at fixed moments of a session (SPEC.md 9.5): one event as JSON comes in, at most one JSON object goes out. It must never hold up the
// person's work: whatever goes wrong here, the exit code is 0, the write goes ahead, the person is told once, and for the rest of the session
// the limit stays out of the way. So a git that hangs costs its wait once and not at every write.

import { existsSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { logError, readSettings, stateHome } from "./state.ts";
import type * as Tasks from "./task.ts";
import type * as Texts from "./text.ts";
import { GIT_TIME, enclosing } from "./tree.ts";

interface Event {
  readonly hook_event_name: string;
  readonly session_id: string;
  readonly cwd: string;
  readonly tool_name?: string;
  readonly tool_input?: Record<string, unknown>;
  readonly background_tasks?: readonly { readonly type?: string }[];
}

const load = createRequire(import.meta.url);
/** Our own commands need no question to the person, if nothing else is in the line. */
const OWN = /^\s*hfy-limit (plan|replan|except|status)( [^\n\r;&|<>$`(){}\\]*)?$/;
/** Agents at work in the background: the turn ends, the work does not. */
const AGENTS = ["subagent", "teammate", "workflow"];

function answer(e: Event): object | null {
  const folder = process.env.CLAUDE_PROJECT_DIR ?? e.cwd;
  if (!existsSync(folder)) return null;
  const here = realpathSync.native(folder);
  // Other folders pay for this look and no more.
  if (!readSettings(enclosing(here) ?? here).enabled) return null;
  const says = (more: object): object => ({ hookSpecificOutput: { hookEventName: e.hook_event_name, ...more } });
  const input = e.tool_input ?? {};
  const shell = typeof input.command === "string";
  if (shell) return OWN.test(input.command as string) ? says({ permissionDecision: "allow" }) : null;

  const T = load("./task.ts") as typeof Tasks;
  T.host.here = true;
  GIT_TIME.ms = e.hook_event_name === "PreToolUse" ? 3000 : 5000;
  const ending = e.hook_event_name === "SessionEnd";
  if (!ending && failedBefore(e)) return null;
  const a = T.at(folder, "none", ending);
  if (a === null) return null;
  const t = T.latest(a, e.session_id);
  const open = t !== null && !t.closed;
  const mine = { ...a, id: t?.task };

  switch (e.hook_event_name) {
    case "UserPromptSubmit": {
      // A turn that was interrupted, or waits for agents or an answer, goes on with its task.
      if (open && t.starting === null) return null;
      const number = t === null ? 1 : Number(t.task.split(".").at(-1)) + (open ? 0 : 1);
      const { notes, message, mode } = T.start({ ...a, id: `${e.session_id}.${number}` }, undefined, "claude-code");
      if (notes.includes("unmeasured")) throw new Error(notes.find((n) => n.startsWith("count-failed:"))?.slice(13));
      return number === 1 && mode === "limit" ? says({ additionalContext: message }) : null;
    }
    case "SessionStart": {
      // Only after the conversation was compacted: what was said before may be gone from it.
      const text = T.again(a.settings, open ? t : null);
      return text === "" ? null : says({ additionalContext: text });
    }
    case "PreToolUse": {
      if (!open || typeof input.file_path !== "string") return null;
      const { decision, text } = T.write(mine, input.file_path, (now) => {
        if (typeof input.content === "string") return input.content;
        const [plain, from, to] = [now.replaceAll("\r\n", "\n"), input.old_string, input.new_string];
        if (typeof from !== "string" || typeof to !== "string" || !plain.includes(from)) return null;
        return input.replace_all === true ? plain.split(from).join(to) : plain.replace(from, () => to);
      });
      return decision === "allow" ? null : says({ permissionDecision: decision === "ask" ? "ask" : "deny", permissionDecisionReason: text });
    }
    case "Stop": {
      if (!open || e.background_tasks?.some((b) => AGENTS.includes(b.type ?? ""))) return null;
      const v = T.check(mine, false);
      // As added context it makes the agent go on just as "block" does, but it is put into the conversation once and not twice.
      if (v.verdict === "send_back") return says({ additionalContext: v.message });
      // A plan with nothing written yet waits for the answer to a question; a task without a count has been spoken of.
      if (v.counted === null || (v.counted === 0 && t.plan !== null)) return null;
      const { summary, counted } = T.close(mine);
      return counted === 0 ? null : { systemMessage: summary };
    }
    case "SessionEnd":
      for (const folder of places()) rmSync(told(e, folder), { force: true });
      if (open) T.close(mine);
  }
  return null;
}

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
