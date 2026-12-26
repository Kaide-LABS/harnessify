// The weeks before: the session files that Claude Code has already written on this computer. They are only read.

import { basename } from "node:path";
import { EMITS, draft, here, reader, sessionFiles, tell } from "../claude.ts";
import { SESSION_FILE } from "../form.ts";
import { close, facts, start } from "../transcript.ts";
import type { Source } from "../types.ts";

export const source: Source = {
  manifest: {
    name: "history",
    collects: "The same as `hooks`, but for the sessions of this project that are already on this computer (Claude Code keeps about 30 days). It reads those files and never changes them.",
    used_for: "Counting weeks at once instead of waiting for them.",
    emits: EMITS,
  },
  *read(desk) {
    const known = desk.load<Record<string, string>>("read.json", {});
    const now: Record<string, string> = {};
    const skipped = { damaged: 0, long: 0 };
    let read = 0;
    for (const { file, size, changed } of sessionFiles(desk)) {
      const name = basename(file);
      const state = `${size} ${changed}`;
      if (known[name] === state) {
        now[name] = state;
        continue;
      }
      let mine = false; // two projects can have folders of the same name there
      let whole = true;
      const c = start();
      const all = function* () {
        yield* facts(file, c, skipped, reader(desk));
        // a session that is still at work, or was a moment ago, tells the rest later
        if (c.idle && Date.now() - changed > 60_000) yield* close(c);
        else if (Date.now() - changed <= 60_000) whole = false;
      };
      for (const f of here(desk, file, c, all())) {
        mine ||= f.cwd !== "";
        const d = draft(f, desk.names);
        if (d !== null) yield d;
      }
      // the name of a session file is a random number; one of another kind is read again each time
      if (whole && SESSION_FILE.test(name)) now[name] = state;
      if (mine) read++;
    }
    desk.note(`session files read: ${read}`);
    tell(desk, skipped);
    desk.save("read.json", now);
  },
};
