// Live: Claude Code calls us at the moments below, and we read what its file of this session has gained since. The input of the hook alone is not enough: it does not say who wrote a prompt.

import { draft, EMITS, fresh, instructions, SETUP } from "../claude.ts";
import { git } from "../gitrun.ts";
import { printOf } from "../seal.ts";
import type { Desk, Draft, HookEvent, Source } from "../types.ts";

const all = function* (facts: ReturnType<typeof fresh>): Generator<Draft> {
  for (const f of facts) {
    const d = draft(f, "session file");
    if (d !== null) yield d;
  }
};

/** What a prompt was sent under. Stored when it is not the same as at the prompt before. */
function* setup(event: HookEvent, desk: Desk): Generator<Draft> {
  type Last = [session: string, body: string, slow: boolean];
  const last = desk.load<Last[]>("setup.json", []);
  const before = last.find(([session]) => session === event.session_id);
  let slow = before?.[2] === true;
  let [commit, branch]: (string | undefined)[] = [];
  try {
    if (desk.git !== null && !slow) [commit, branch] = git(desk.git, desk.project, ["rev-parse", "HEAD", "--symbolic-full-name", "HEAD"], "", 700)?.toString("utf8").trim().split("\n") ?? [];
  } catch {
    slow = true; // not asked again in this session
  }
  const print = (text: string | undefined): string | null => (text === undefined || text === "" ? null : printOf(desk.key, text));
  const body = { time_zone: Intl.DateTimeFormat().resolvedOptions().timeZone ?? null, branch: print(branch?.replace(/^refs\/heads\//, "")), commit: print(commit), instructions: instructions(desk) };
  const now = JSON.stringify(body);
  if (before?.[1] === now) return;
  desk.save("setup.json", [...last.filter((l) => l !== before), [event.session_id, now, slow]].slice(-20));
  const at = new Date().toISOString();
  yield { kind: "session.setup", at, session: event.session_id, key: `${event.session_id}:${at}:setup`, origin: event.hook_event_name, author: "host", body };
}

export const source: Source = {
  manifest: {
    name: "hooks", version: "0.1.0", host: "claude-code",
    collects: "From now on, in this project: what you type to Claude Code (short prompts, through the filter, without what you paste or quote), when you stop it, that it answered, and the names of the tools and skills it uses with success or failure. To know who wrote a prompt it reads the new lines of the session's own file. Also small facts without words: model, effort, version, permission mode, tokens and time of each turn, whether Claude ended with a question, your time zone, and fingerprints of the git branch, the commit and your standing instructions (CLAUDE.md), in place of their names and contents. Never what a tool returned, never a file.",
    used_for: "Counting how often you have to correct Claude, and later which standing instruction would save you that.",
    emits: [...EMITS, SETUP],
  },
  hooks: ["SessionStart", "UserPromptSubmit", "Stop", "Interrupt", "SessionEnd"],
  *onHook(event: HookEvent, desk) {
    const reason = /^[\w-]{1,40}$/.test(event.reason ?? "") ? (event.reason as string) : null;
    // The file of the session does not say why a turn was stopped, or that it was stopped by something else than the person.
    if (event.hook_event_name === "Interrupt" && event.prompt_id !== undefined && desk.owns(event.cwd))
      yield { kind: "action.interrupted", at: new Date().toISOString(), session: event.session_id, ref: `turn:${event.prompt_id}`, key: `${event.prompt_id}:interrupted`, origin: "Interrupt", author: event.source === "user" ? "person" : "host", body: { reason } };
    yield* all(fresh(desk, event));
    if (event.hook_event_name === "UserPromptSubmit" && desk.owns(event.cwd)) yield* setup(event, desk);
  },
  read: (desk) => all(fresh(desk)),
};
