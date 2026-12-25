// The weeks before: the session files that Claude Code has already written on this computer. They are only read.

import { realpathSync } from "node:fs";
import { EMITS, draft, sessionFiles, tell } from "../claude.ts";
import { facts, folderOf, start } from "../transcript.ts";
import type { Desk, Source } from "../types.ts";

export const ofProject = (desk: Desk, file: string): boolean => {
  const folder = folderOf(file);
  if (folder === null) return false;
  let here = folder;
  try {
    here = realpathSync.native(folder);
  } catch {
    // the folder is gone; its name still tells
  }
  const same = (p: string): string => (process.platform === "win32" ? p.toLowerCase() : p);
  return same(here) === same(desk.project) || same(here).startsWith(same(desk.project) + (process.platform === "win32" ? "\\" : "/"));
};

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
      if (known[file] === now[file] || !ofProject(desk, file)) continue;
      read++;
      for (const f of facts(file, start(), skipped)) {
        const d = draft(f, "session file");
        if (d !== null) yield d;
      }
    }
    desk.note(`session files read: ${read}`);
    tell(desk, skipped);
    desk.save("read.json", now);
  },
};
