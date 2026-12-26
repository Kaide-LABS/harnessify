// Live: Claude Code calls us at the moments below, and we read what its file of this session has gained since. The input of the hook alone is not enough: it does not say who wrote a prompt.

import { draft, EMITS, fresh, instructions } from "../claude.ts";
import { numberOf, pick, STOPS } from "../form.ts";
import type { Desk, Draft, HookEvent, Source } from "../types.ts";

const all = function* (facts: ReturnType<typeof fresh>, names: readonly string[]): Generator<Draft> {
  for (const f of facts) {
    const d = draft(f, names);
    if (d !== null) yield d;
  }
};

/** Whether there are standing instructions, and whether they changed since the last message. Stored at the first message of a session and at a change. */
function* setup(event: HookEvent, desk: Desk): Generator<Draft> {
  const last = desk.load<[session: string, state: string][]>("setup.json", []);
  const session = numberOf(event.session_id);
  const [files, bytes, changed] = instructions(desk);
  // sizes and a time, no content: a file that was only saved again counts as changed
  const now = `${bytes} ${changed}`;
  const before = last.find(([s]) => s === session);
  if (before?.[1] === now) return;
  const newest = last.at(-1)?.[1];
  desk.save("setup.json", [...last.filter((l) => l !== before), [session, now]].slice(-20));
  const at = new Date().toISOString();
  yield { kind: "session.setup", at, session, key: `${event.session_id}:${at}:setup`, author: "host", body: { instructions: files > 0, changed: newest !== undefined && newest !== now } };
}

export const source: Source = {
  manifest: {
    name: "hooks",
    collects: "From now on, in this project: what your messages to Claude Code are about, as labels from fixed lists (such as fix, test, corrected Claude, python, short). Each message is read in memory; its words are not stored, and a message that seems private gets no label. Also when you stop Claude, that it answered, which of its own tools it used and whether that worked, that a skill was used, and small facts of each turn: kind of model, effort, permission mode, tokens (rounded), whether it ended with a question, whether your standing instructions (CLAUDE.md) changed. Never a word, a name of yours, a file, or what a tool returned.",
    used_for: "Counting how often you have to correct Claude, and later which standing instruction would save you that.",
    emits: [...EMITS, "session.setup"],
  },
  hooks: ["SessionStart", "UserPromptSubmit", "Stop", "Interrupt", "SessionEnd"],
  *onHook(event: HookEvent, desk) {
    // The file of the session does not say why a turn was stopped, or that it was stopped by something else than the person.
    if (event.hook_event_name === "Interrupt" && event.prompt_id !== undefined && desk.owns(event.cwd)) {
      const turn = numberOf(event.prompt_id);
      yield { kind: "action.interrupted", at: new Date().toISOString(), session: numberOf(event.session_id), turn, key: `${turn}:interrupted`, author: event.source === "user" ? "person" : "host", body: { reason: pick(STOPS, event.reason) } };
    }
    yield* all(fresh(desk, event), desk.names);
    if (event.hook_event_name === "UserPromptSubmit" && desk.owns(event.cwd)) yield* setup(event, desk);
  },
  read: (desk) => all(fresh(desk), desk.names),
};
