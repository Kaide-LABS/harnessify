// What Claude Code starts. It works in the background, says nothing, and ends with 0 whatever happens: a failure of ours is ours alone. Arguments: the folder of the records.

import { existsSync, statSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { loadSources, Off, room, take } from "./core.ts";
import { limit } from "./gitrun.ts";
import { Store, replaceFile, trim } from "./store.ts";
import type { HookEvent } from "./types.ts";

/** For everything together, below the five seconds after which Claude Code stops us. */
const LONGEST = 4000;
const clock = setTimeout(() => process.exit(0), LONGEST);
const store = new Store(process.argv[2] ?? "");
/** For reading, counted from our start. What is left over comes the next time. At the end of a session and when a turn is stopped the person waits for us. */
const TIME = { waited: 800, background: 2000, least: 250 };

async function work(): Promise<void> {
  if (process.env.ADAPT_READER === "1") return; // the reader's own call is not the person at work
  // not in one blocking read: the clock has to be able to end us if the input never does
  const parts: Buffer[] = [];
  for await (const part of process.stdin) parts.push(part as Buffer);
  const e = JSON.parse(Buffer.concat(parts).toString("utf8")) as HookEvent;
  if (typeof e.session_id !== "string" || typeof e.cwd !== "string" || typeof e.hook_event_name !== "string") return;
  const c = store.config();
  if (c === null) return;
  if (e.hook_event_name === "SessionStart") trim(dirname(store.home));
  // a session can have moved: the place where it began can still have something to read, but gets nothing of what was typed since
  const ids = new Set([e.cwd, process.env.CLAUDE_PROJECT_DIR ?? ""].map((f) => store.at(c, f)).filter((id) => id !== null));
  if (ids.size === 0) return;
  const rest = store.failureFile(e.session_id);
  if (existsSync(rest)) return void (e.hook_event_name === "SessionEnd" && store.rested(rest));
  for (const id of ids) await record(e, id, rest);
}

async function record(e: HookEvent, id: string, rest: string): Promise<void> {
  const loaded = await loadSources(Object.keys(store.config()?.projects[id]?.on ?? {}));
  const sources = loaded.sources.filter((s) => s.hooks?.includes(e.hook_event_name) === true && s.onHook !== undefined);
  if (sources.length + loaded.broken.length === 0) return;
  const end = ["SessionEnd", "Interrupt"].includes(e.hook_event_name) ? TIME.waited : TIME.background;
  // the lock is also what `forget` waits for: nothing at all is written without it
  store.alone(id, 1000, () => {
    // it may have been switched off, or forgotten, while we waited
    const c = store.config();
    if (c?.projects[id] === undefined) return;
    // records with words from before: nothing new is put beside them until the person has decided
    if (store.old(id).length > 0) return;
    try {
      if (loaded.broken.length > 0) failed(e, `the source ${loaded.broken.join(", ")} could not be loaded`);
      if (e.hook_event_name === "SessionStart" && Date.now() - (statSync(store.events(id), { throwIfNoEntry: false })?.birthtimeMs ?? Date.now()) > 86_400_000) store.expire(id);
      for (const [i, s] of sources.entries()) {
        if (c.projects[id]?.on[s.manifest.name] === undefined) continue;
        const now = performance.now();
        const until = now + Math.max(TIME.least, (end - now) / (sources.length - i));
        limit(Math.max(700, LONGEST - 1000 - now));
        const r = room(store, c, id, s.manifest.name, () => performance.now() < until);
        const { refused } = take(store, c, id, s, s.onHook?.(e, r.desk) ?? [], false);
        if (refused > 0) failed(e, `${refused} events were not stored because they did not fit the form`);
        r.keep();
      }
    } catch (error) {
      if (error instanceof Off) return;
      // the rest of this session is left alone, so that what is slow or broken costs its time once
      writeFileSync(rest, "", { mode: 0o600 });
      failed(e, `${reasonOf(error)}; the rest of that session was not recorded`);
    }
  });
}
const MOMENTS = ["SessionStart", "UserPromptSubmit", "Stop", "Interrupt", "SessionEnd"];
const failed = (e: HookEvent, reason: string): void => replaceFile(store.failureFile(), JSON.stringify({ at: new Date().toISOString(), during: MOMENTS.includes(e.hook_event_name) ? e.hook_event_name : "another moment", reason }));
/** Our own words or a code of the system; never a path or a text, which an error of the system can quote. */
const OURS = ["git took too long", "git could not be started", "the record is full (50 MB)"];
const reasonOf = (e: unknown): string => {
  const { code, message, name } = e as NodeJS.ErrnoException;
  if (typeof code === "string" && /^E[A-Z0-9_]{2,40}$/.test(code)) return code;
  return OURS.includes(message) ? message : name === "the list of words can not be used" ? name : "something that was not foreseen";
};

work().catch(() => {}).finally(() => (clearTimeout(clock), (process.exitCode = 0)));
