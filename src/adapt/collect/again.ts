// The words of a message are kept nowhere by us. Where they are needed again, to compare messages with each other or to show one to the person, they are read from Claude Code's own files at that moment.

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { messagesAgain } from "./claude.ts";
import { REPEATS, wording } from "./count.ts";
import { memo } from "./form.ts";
import { idOf } from "./seal.ts";
import { replaceFile } from "./store.ts";
import type { Store } from "./store.ts";
import type { Desk, Envelope } from "./types.ts";

/** Messages of 40 characters or more that came often, word for word: marked in the record, so that they are taken for scheduled ones. The words are compared in memory, in Claude Code's own files. */
export function repeats(store: Store, id: string, desk: Desk): void {
  const mark = join(store.dir(id), "all-repeats.json");
  const open = new Map(store.read(id).records.filter((r) => r.kind === "prompt.submitted" && r.author === "person").map((r) => [r.id, r]));
  const state = memo([open.size, open.size === 0 ? "" : ([...open.values()].reduce((a, r) => (r.at > a ? r.at : a), ""))]);
  if (open.size < REPEATS || (existsSync(mark) && readFileSync(mark, "utf8") === state)) return;
  const same = new Map<string, Set<string>>();
  for (const f of messagesAgain(desk)) {
    const sig = idOf(desk.key, f.key);
    const words = f.author === "person" && open.has(sig) ? wording(f.typed) : null;
    if (words !== null) same.set(words, (same.get(words) ?? new Set()).add(sig));
  }
  const often = [...same.values()].filter((s) => s.size >= REPEATS).flatMap((s) => [...s]).filter((sig) => open.get(sig)?.body.repeated !== true);
  store.replace(id, new Map(often.map((sig) => [sig, { ...(open.get(sig) as Envelope), body: { ...open.get(sig)?.body, repeated: true } }])));
  replaceFile(mark, state);
}

/** The words of these events, as far as Claude Code still has them. For the person's own screen; null: they were too long to have been typed. */
export function wordsOf(desk: Desk, events: ReadonlySet<string>): Map<string, { readonly text: string | null; readonly before: string | null }> {
  const found = new Map<string, { text: string | null; before: string | null }>();
  if (events.size === 0) return found;
  for (const f of messagesAgain(desk)) {
    const sig = idOf(desk.key, f.key);
    if (f.author === "person" && events.has(sig) && !found.has(sig)) found.set(sig, { text: f.typed.text, before: f.before ?? null });
  }
  return found;
}
