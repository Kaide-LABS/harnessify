// What Claude Code starts. It works in the background, says nothing, and ends with 0 whatever happens: a failure of ours is ours alone. Arguments: the folder of the records.

import { existsSync, statSync, writeFileSync } from "node:fs";
import { loadSource, room, take } from "./core.ts";
import { limit } from "./gitrun.ts";
import { Store, replaceFile } from "./store.ts";
import type { HookEvent } from "./types.ts";

/** For everything together. A second hook waits for the first for a part of it, then leaves the work to the next one. */
const LONGEST = 3000;
const clock = setTimeout(() => process.exit(0), LONGEST);
const store = new Store(process.argv[2] ?? "");

async function work(): Promise<void> {
  // not in one blocking read: the clock has to be able to end us if the input never does
  const parts: Buffer[] = [];
  for await (const part of process.stdin) parts.push(part as Buffer);
  const e = JSON.parse(Buffer.concat(parts).toString("utf8")) as HookEvent;
  if (typeof e.session_id !== "string" || typeof e.cwd !== "string" || typeof e.hook_event_name !== "string") return;
  const id = ((c) => (c === null ? null : store.find(c, process.env.CLAUDE_PROJECT_DIR ?? e.cwd)))(store.config());
  if (id === null) return;
  const rest = store.failureFile(e.session_id);
  if (existsSync(rest)) return void (e.hook_event_name === "SessionEnd" && store.rested(rest));
  limit(2000);
  const names = Object.keys(store.config()?.projects[id]?.on ?? {});
  const sources = (await Promise.all(names.map(loadSource))).filter((s) => s?.hooks?.includes(e.hook_event_name) === true && s.onHook !== undefined);
  if (sources.length === 0) return;
  try {
    store.alone(id, 1000, () => {
      // it may have been switched off, or forgotten, while we waited
      const c = store.config();
      if (c?.projects[id] === undefined) return;
      if (e.hook_event_name === "SessionStart" && Date.now() - (statSync(store.events(id), { throwIfNoEntry: false })?.birthtimeMs ?? Date.now()) > 86_400_000) store.expire(id);
      for (const s of sources) {
        if (s === null || c.projects[id]?.on[s.manifest.name] === undefined) continue;
        const r = room(store, c, id, s.manifest.name);
        const { refused } = take(store, c, id, s, s.onHook?.(e, r.desk) ?? [], false);
        if (refused > 0) failed(e, `${refused} events were not stored because the filter or a rule refused them`);
        r.keep();
      }
    });
  } catch (error) {
    // the rest of this session is left alone, so that what is slow or broken costs its time once
    writeFileSync(rest, "", { mode: 0o600 });
    failed(e, `${reasonOf(error)}; the rest of that session was not recorded`);
  }
}
const failed = (e: HookEvent, reason: string): void => replaceFile(store.failureFile(), JSON.stringify({ at: new Date().toISOString(), during: e.hook_event_name, reason }));
/** Our own words or a code of the system; never a path or a text. */
const reasonOf = (e: unknown): string => (e as NodeJS.ErrnoException).code ?? (/^[a-z ()0-9A-Z]{1,60}$/.test((e as Error).message) ? (e as Error).message : (e as Error).name);

work().catch(() => {}).finally(() => (clearTimeout(clock), (process.exitCode = 0)));
