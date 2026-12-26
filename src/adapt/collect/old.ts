// What an earlier version left behind: records, a log and offers with words that the person typed. They are never read into the new record by themselves, and never removed unasked; every command says
// that they are there until the person has decided (rebuild.ts, or `forget`).

import { existsSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { homeOf, Store } from "./store.ts";

/** The first line of a file of offers that the person chose to keep; one without it is from before. */
export const KEPT = "# You chose to keep these words of yours.";
/** Files of the reader that hold words nobody chose to keep. */
export function oldLog(layer: string): string[] {
  const text = (name: string): string => {
    try {
      return readFileSync(join(layer, name), "utf8");
    } catch {
      return ""; // not there, or nothing that we could read
    }
  };
  const [offers, sends] = [text("offers.txt"), text("sends.jsonl")];
  const halves = existsSync(layer) ? readdirSync(layer).filter((f) => /^(?:offers\.txt|sends\.jsonl)\..*\.tmp$/.test(f)) : [];
  return [...(offers !== "" && !offers.startsWith(KEPT) ? ["offers.txt"] : []), ...(/"(?:text|system)":/.test(sends) ? ["sends.jsonl"] : []), ...halves].map((f) => join(layer, f));
}
export const oldProjects = (store: Store): string[] => store.projects().filter((id) => existsSync(store.dir(id)) && store.old(id).length > 0);

/**
 * Settings of an earlier version: a copy of the old program may still run in Claude Code and store words. It can not read the new form of our settings, so writing them anew stops it. What the sources
 * remembered, with names of files in it, goes as well; it is made anew. Gives whether that was needed.
 */
export function pause(store: Store): boolean {
  if (store.config()?.v !== 1) return false;
  return store.alone("config", 2000, () => {
    const c = store.config();
    if (c?.v !== 1) return false;
    store.saveConfig(c);
    for (const id of store.projects().filter((id) => existsSync(store.dir(id)))) for (const f of readdirSync(store.dir(id))) if (/^(?:hooks|history|git|all)-.*\.(?:json|tmp)$/.test(f)) rmSync(join(store.dir(id), f), { force: true });
    return Object.values(c.projects).some((p) => p.on.hooks !== undefined || p.on.git !== undefined);
  }) ?? false;
}

export const STOPPED = "The earlier program that Claude Code was running is stopped, because it stored words. `adapt on hooks` puts the new one in its place.";
/** What every command says first, "" if there is nothing from before. `only`: for the commands that promise to write nothing, so the earlier program is not stopped by them. */
export function notice(env: NodeJS.ProcessEnv = process.env, only: "say" | "say and stop" = "say and stop"): string {
  const store = new Store(homeOf(env));
  let [stopped, projects, log]: [boolean, string[], string[]] = [false, [], []];
  try {
    if (!existsSync(dirname(store.home))) return "";
    log = oldLog(dirname(store.home));
    projects = oldProjects(store);
    stopped = only === "say and stop" && pause(store);
  } catch {
    // settings that can not be read are said by the commands themselves
  }
  const words = [...(projects.length === 0 ? [] : [`records of ${projects.length} ${projects.length === 1 ? "project" : "projects"} (${projects.map((id) => store.dir(id)).join(", ")})`]), ...log];
  return [
    words.length === 0 ? "" : `Files of an earlier version still hold words that you typed: ${words.join(", ")}.\n`
      + (projects.length === 0 ? "" : "Adapt now keeps labels only. It does not use these records, and records nothing new for these projects until you decide.\n")
      + "`adapt rebuild` makes labels of what Claude Code still has and removes the words. It says first what will be lost, and asks. `adapt forget project` or `adapt forget everything` removes them without that.\n",
    stopped ? `${STOPPED}\n` : "",
  ].join("");
}
