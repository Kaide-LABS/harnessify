// Live: Claude Code calls us at the moments below, and we read what its file of this session has gained since. The input of the hook alone is not enough: it does not say who wrote a prompt.

import { EMITS, draft, fresh } from "../claude.ts";
import type { Draft, HookEvent, Source } from "../types.ts";

const all = function* (facts: ReturnType<typeof fresh>): Generator<Draft> {
  for (const f of facts) {
    const d = draft(f, "session file");
    if (d !== null) yield d;
  }
};

export const source: Source = {
  manifest: {
    name: "hooks", version: "0.1.0", host: "claude-code",
    collects: "From now on, in this project: what you type to Claude Code (short prompts, through the filter, without what you paste or quote), when you stop it, that it answered, and the names of the tools and skills it uses with success or failure. To know who wrote a prompt it reads the new lines of the session's own file. Never what a tool returned, never a file.",
    used_for: "Counting how often you have to correct Claude, and later which standing instruction would save you that.",
    emits: EMITS,
  },
  hooks: ["SessionStart", "UserPromptSubmit", "Stop", "Interrupt", "SessionEnd"],
  *onHook(event: HookEvent, desk) {
    // The file of the session does not say why a turn was stopped, or that it was stopped by something else than the person.
    if (event.hook_event_name === "Interrupt" && event.prompt_id !== undefined)
      yield { kind: "action.interrupted", at: new Date().toISOString(), session: event.session_id, ref: `turn:${event.prompt_id}`, key: `${event.prompt_id}:interrupted`, origin: "Interrupt", author: event.source === "user" ? "person" : "host", body: { reason: event.reason ?? null } };
    yield* all(fresh(desk, event));
  },
  read: (desk) => all(fresh(desk)),
};
