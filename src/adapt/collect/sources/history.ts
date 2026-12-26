// The weeks before: the session files that Claude Code has already written on this computer. They are only read.

import { EMITS, draft, here, reader, sessionFiles, tell } from "../claude.ts";
import { close, facts, start } from "../transcript.ts";
import type { Source } from "../types.ts";

export const source: Source = {
  manifest: {
    name: "history", version: "0.1.0", host: "claude-code",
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
      now[file] = `${size} ${changed}`;
      if (known[file] === now[file]) continue;
      let mine = false; // two projects can have folders of the same name there
      const c = start();
      const all = function* () {
        yield* facts(file, c, skipped, reader(desk));
        // a session that is still at work, or was a moment ago, tells the rest later
        if (c.idle && Date.now() - changed > 60_000) yield* close(c);
        else if (Date.now() - changed <= 60_000) now[file] = "";
      };
      for (const f of here(desk, all())) {
        mine ||= f.cwd !== "";
        const d = draft(f, "session file");
        if (d !== null) yield d;
      }
      if (mine) read++;
    }
    desk.note(`session files read: ${read}`);
    tell(desk, skipped);
    desk.save("read.json", now);
  },
};
