// `hfy remove`: everything off, on request the saved data too, and the uninstall last, because the program's own files are gone afterwards.

import { existsSync, lstatSync, readFileSync, readdirSync, realpathSync } from "node:fs";
import { basename, dirname, join, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { connections, plugged } from "../adapt/collect/plugin.ts";
import { homeOf, Store } from "../adapt/collect/store.ts";
import { settingsFile, stateHome } from "../limit/state.ts";
import { everywhere } from "../scout/install.ts";
import { FEATURES } from "./features.ts";
import { agreed, isEmpty, loads, show } from "./main.ts";
import type { Io } from "./main.ts";
import { forget, saved } from "./saved.ts";
import type { Saved } from "./saved.ts";

const UNINSTALL = "npm uninstall -g harnessify";
const typed = (): string => (process.platform === "win32" ? `${UNINSTALL} (or npm.cmd uninstall -g harnessify)` : UNINSTALL);

/** How this copy of the program came here: a global npm install, some other install, or a plain folder. */
function installed(io: Io): { here: string; kind: "global" | "other" | "folder" } {
  const here = realpathSync.native(fileURLToPath(new URL("../../", import.meta.url)));
  if (basename(dirname(here)) !== "node_modules") return { here, kind: "folder" }; // no npm for a checkout
  try {
    if (basename(here) === "harnessify" && realpathSync.native(io.npm("root -g").trim()) === dirname(here)) return { here, kind: "global" };
  } catch {
    // npm does not answer: then it is not known to be a global install
  }
  return { here, kind: "other" };
}

/** The package folder and the command files npm made for it. */
function installFiles(here: string): string[] {
  const modules = dirname(here);
  const names = Object.keys(JSON.parse(readFileSync(join(here, "package.json"), "utf8")).bin);
  const commands = process.platform === "win32"
    ? names.flatMap((n) => ["", ".cmd", ".ps1"].map((end) => join(dirname(modules), n + end)))
    : names.map((n) => join(dirname(dirname(modules)), "bin", n));
  return [...commands.filter((c) => lstatSync(c, { throwIfNoEntry: false }) !== undefined), here];
}

/** What `--data` deletes: the listed files, what switching off makes among them, and each folder that is empty then. */
function dataPlan(all: readonly Saved[], made: readonly string[]): string[] {
  // Our folders may not be there yet: switching off makes the one for records. The base folders above them stay.
  const own = [dirname(settingsFile()), stateHome()];
  const gone = new Set([...all.flatMap((s) => s.files), ...made.filter((p) => own.some((o) => p === o || p.startsWith(o + sep)))]);
  for (const folder of all.flatMap((s) => s.folders)) if (readdirSync(folder).every((n) => gone.has(join(folder, n)))) gone.add(folder);
  return [...gone];
}

/** The recorder of `adapt` runs from a copy in Claude Code's folder. It would go on without this program, and nothing would be left to stop it. Null: it is not there. */
function recorder(): string | null {
  const store = new Store(homeOf());
  if (!connections(store.configFile).some(plugged)) return null;
  let where: string[] = [];
  try {
    where = Object.values(store.config()?.projects ?? {}).filter((p) => Object.keys(p.on).length > 0).map((p) => p.path);
  } catch {
    // its settings can not be read; `adapt forget everything` works all the same
  }
  const off = where.length === 0 ? "" : `\`adapt off\` in each of these folders first: ${where.join(", ")}. Or type `;
  return `The recorder of \`adapt\` is still on. Type ${off}\`adapt forget everything\`${where.length === 0 ? " first" : ""}, which also deletes what it recorded. Without this program it would go on recording, with no command to stop it. Nothing was changed.`;
}

export async function remove(data: boolean, yes: boolean, io: Io): Promise<number> {
  const scouts = everywhere();
  if (scouts.length > 0) {
    io.err(`The scout is still on in ${scouts.join(", ")}. Type \`hfy scout off\` in each of these folders first: its hooks there would fail without this program. Nothing was changed.`);
    return 2;
  }
  const on = recorder();
  if (on !== null) {
    io.err(on);
    return 2;
  }
  const plans = FEATURES.map((f) => ({ f, plan: f.planOff(null) })); // reads the settings, so a mistake in them stops here
  const all = saved();
  const { here, kind } = installed(io);
  const make = plans.flatMap((p) => p.plan.make);
  const stays = [...new Set([...plans.flatMap((p) => p.plan.stays), ...all.flatMap((s) => s.theirs)])];
  const plan = {
    make,
    change: plans.flatMap((p) => p.plan.change),
    remove: [...plans.flatMap((p) => p.plan.remove), ...(data ? dataPlan(all, make) : []), ...(kind === "global" ? installFiles(here) : [])],
    stays,
  };
  const nothing = isEmpty(plan);
  if (nothing) io.out("There is nothing to switch off, delete or uninstall.");
  else {
    show(plan, io);
    if (existsSync(homeOf())) io.out(`What \`adapt\` recorded is not deleted by this. To delete it, answer no and type \`adapt forget everything\` first: ${homeOf()}`);
    const stop = await agreed(yes, io);
    if (stop !== null) return stop;
  }

  let changed = false;
  for (const { f, plan } of plans) {
    if (isEmpty(plan)) continue;
    try {
      io.out(f.off(null));
      changed = true;
    } catch (e) {
      const why = (e as Error).message.split("\n")[0] as string;
      const refused = why === "This command is for the person or the host.";
      io.err(`${why} ${changed || !refused ? "No saved data was deleted and nothing was uninstalled." : "Nothing was changed."}${refused ? " `hfy remove` has to be run in an ordinary terminal." : ""}`);
      return 2;
    }
  }

  let code = 0;
  if (data) {
    for (const path of forget()) {
      io.err(`${path} could not be deleted; it has to be deleted by hand.`);
      code = 1;
    }
  } else {
    // Listed anew: switching off may have added a copy of the settings. A folder with nothing of ours in it is not worth a line; settings that are a link are.
    const keeps = saved().filter((s) => s.files.length > 0 || s.theirs.includes(settingsFile()));
    for (const s of keeps) io.out(`Kept: ${s.what}, in ${s.at}`);
    if (keeps.length > 0)
      io.out(`The records of the writing limit can hold copies of project files. Its settings and their copies can hold the host key. \`hfy remove --data\` deletes them${kind === "folder" ? "" : " (after an uninstall, install again first)"}.`);
  }
  io.out("`.hfy` folders inside projects are not tracked.");
  for (const path of stays) io.out(`Left where it is, because it is yours: ${path}${loads(path)}`);

  if (kind === "folder") io.out(`This copy runs from a folder of its own, which can be deleted: ${here}`);
  else if (kind === "other") io.out(`This is not known to be a global npm install, so nothing was uninstalled. To uninstall, type: ${typed()}`);
  else {
    try {
      io.npm("uninstall -g harnessify");
      if (existsSync(here)) throw new Error("still there");
      io.out("Harnessify is uninstalled.");
    } catch {
      io.err(`The uninstall did not work. Type: ${typed()}`);
      code = 1;
    }
  }
  return code;
}
