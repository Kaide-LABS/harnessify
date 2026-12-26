// An update leaves the recorder of an earlier version, which stores words, running in Claude Code until somebody types an `adapt` command. `hfy` and the scout's hook run without one, so they end it as well.
// They look at one small file, and only settings of the earlier version make them do more. A fault here never stops what they are for.

import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { isAbsolute, join } from "node:path";

/** Gives a sentence for the person if something was stopped, else "". */
export async function stopEarlier(env: NodeJS.ProcessEnv = process.env): Promise<string> {
  try {
    // the folder of `homeOf`, which is not loaded here: these commands are called often
    const home = env.ADAPT_HOME !== undefined && isAbsolute(env.ADAPT_HOME) ? env.ADAPT_HOME : join(homedir(), ".adapt");
    if ((JSON.parse(readFileSync(join(home, "collect", "config.json"), "utf8")) as { v?: unknown } | null)?.v !== 1) return "";
    const [{ pause }, { homeOf, Store }] = await Promise.all([import("./old.ts"), import("./store.ts")]);
    return pause(new Store(homeOf(env))) ? "The recorder of `adapt` that an earlier version put into Claude Code is stopped, because it stored words that you typed. `adapt status` says what is still there, `adapt on hooks` puts the new one in its place.\n" : "";
  } catch {
    return ""; // no settings, or none that an earlier version could read either
  }
}
