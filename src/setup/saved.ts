// What Harnessify keeps for a person, outside the program itself, and how it goes again. Only files with one of our names are deleted; links are never followed.

import { lstatSync, readFileSync, readdirSync, rmSync, rmdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { recordPath } from "../adapt/record.ts";
import { jobFolder } from "../job/history.ts";
import { leanFolder } from "../lean/switch.ts";
import { settingsFile, stateHome } from "../limit/state.ts";
import { logFolder, stateHome as scoutHome } from "../scout/state.ts";

export interface Saved {
  readonly what: string; // in plain words, for the person
  readonly at: string; // the folder or file, full path
  readonly files: readonly string[]; // exactly what --data deletes
  readonly folders: readonly string[]; // ours, deepest first; deleted only when empty
  readonly theirs: readonly string[]; // anything else found there
}

/** The names of our files in a folder, and of our folders in it. */
interface Rule { readonly file?: RegExp; readonly folders?: readonly (readonly [RegExp, Rule])[] }
const ID = "[A-Za-z0-9._-]+";
const UUID = "[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}";
const SETTINGS: Rule = { file: /^(?:config\.json(?:\.before-hfy-\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d-\d{3}Z|\.\d+\.tmp)?|lock(?:\.break)?)$/ };
const RECORDS: Rule = {
  file: new RegExp(`^(?:ledger\\.jsonl|ledger\\.last(?:\\.${UUID}\\.tmp)?|errors\\.log|lock(?:\\.break)?)$`),
  folders: [
    [/^tasks$/, { file: new RegExp(`^${ID}\\.json(?:\\.bad|\\.${UUID}\\.tmp)?$`) }],
    [/^base$/, { folders: [[new RegExp(`^${ID}$`), { file: /^[0-9a-f]{64}$/ }]] }],
  ],
};
const STATE: Rule = { file: /^(?:errors\.log|hfy-limit-told-[\w-]*)$/, folders: [[/^[0-9a-f]{16}$/, RECORDS]] };
const INDEX: Rule = { folders: [[/^index$/, { file: /^[0-9a-f]{16}(?:-\d+)?\.db(?:-wal|-shm|-journal)?$/ }]] };
const JOBS: Rule = { file: /^history\.jsonl$/ };
const LEAN: Rule = { file: /^[0-9a-f]{16}\.json(?:\.\d+\.tmp)?$/ };
const LOG: Rule = { file: /^(?:\d{4}-\d\d-\d\d\.jsonl|off)$/ };
/** What src/scout keeps for each repository. */
const SCOUT: Rule = {
  folders: [[/^[0-9a-f]{16}$/, {
    file: /^(?:(?:layer|index)\.db(?:-wal|-shm|-journal)?|layer\.db\.bad-\d+|on-[0-9a-f]{16}\.json)$/,
    folders: [[/^runs$/, { file: /^R[0-9a-f]{12}\.log$/, folders: [[/^R[0-9a-f]{12}\.left$/, { file: /^/ }]] }]],
  }]],
};

/** `<state folder>/harnessify/index`, by the same XDG rule as src/limit/state.ts. */
export const indexFolder = (): string => join(dirname(stateHome()), "harnessify", "index");

interface Found { files: string[]; folders: string[]; theirs: string[] }
function walk(dir: string, rule: Rule, found: Found): void {
  let names: string[];
  try {
    if (!lstatSync(dir).isDirectory()) return void found.theirs.push(dir);
    names = readdirSync(dir);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "ENOENT") found.theirs.push(dir);
    return;
  }
  for (const name of names.sort()) {
    const path = join(dir, name);
    const st = lstatSync(path, { throwIfNoEntry: false });
    const inner = st?.isDirectory() ? rule.folders?.find(([is]) => is.test(name))?.[1] : undefined;
    if (inner !== undefined) walk(path, inner, found);
    else if (st?.isFile() && rule.file?.test(name)) found.files.push(path);
    else if (st !== undefined) found.theirs.push(path);
  }
  found.folders.push(dir);
}

/** The record of `adapt check-skills`. Its folder is ours only where it is the usual one, not one that `ADAPT_HOME` names. */
function checks(): Found {
  const record = recordPath();
  const folder = dirname(record);
  const usual = folder === dirname(recordPath({}));
  const found: Found = { files: [], folders: [], theirs: [] };
  walk(folder, { file: /^check-skills\.json(?:\.damaged|\.\d+\.tmp)?$/ }, found);
  return usual ? found : { files: found.files, folders: [], theirs: [] };
}

export function saved(): readonly Saved[] {
  const at = (what: string, folder: string, rule: Rule): Saved => {
    const found: Found = { files: [], folders: [], theirs: [] };
    walk(folder, rule, found);
    return { what, at: folder, ...found };
  };
  const record = checks();
  const all: Saved[] = [
    at("the settings of the writing limit and their copies", dirname(settingsFile()), SETTINGS),
    at("the records of the writing limit", stateHome(), STATE),
    at("the log of the search (numbers only)", logFolder(), LOG), // before the folder it lies in
    at("the records of lean, with copies of project settings as they were before", leanFolder(), LEAN),
    at("the history of `hfy job` (figures only)", jobFolder(), JOBS),
    at("the search index", dirname(indexFolder()), INDEX),
    at("what the scout keeps: questions, pointers into your projects, outputs of checks", scoutHome(), SCOUT),
    { what: "the record of adapt check-skills", at: record.folders[0] ?? record.files[0] ?? dirname(recordPath()), ...record },
  ];
  // Two of these may be one folder, if the person's variables say so: what is ours by one rule is not theirs by another.
  const ours = new Set(all.flatMap((s) => [...s.files, ...s.folders]));
  return all.map((s) => ({ ...s, theirs: s.theirs.filter((p) => !ours.has(p)) })).filter((s) => s.files.length + s.folders.length + s.theirs.length > 0);
}

/** Deletes what `saved()` lists now. Returns the paths that are left. */
export function forget(): readonly string[] {
  const left: string[] = [];
  const all = saved();
  for (const file of new Set(all.flatMap((s) => s.files))) {
    try {
      if (lstatSync(file, { throwIfNoEntry: false })?.isFile()) rmSync(file, { force: true });
    } catch {
      left.push(file);
    }
  }
  for (const folder of all.flatMap((s) => s.folders)) {
    try {
      if (lstatSync(folder, { throwIfNoEntry: false })?.isDirectory() && readdirSync(folder).length === 0) rmdirSync(folder);
    } catch {
      left.push(folder);
    }
  }
  return left;
}

/** Copies the bytes beside the file as `<name>.before-hfy-<date-time>`, mode 0600. Never overwrites. Returns the path. */
export function keepCopy(file: string): string {
  const bytes = readFileSync(file);
  for (let time = Date.now(); ; time++) {
    const copy = `${file}.before-hfy-${new Date(time).toISOString().replace(/[:.]/g, "-")}`;
    try {
      writeFileSync(copy, bytes, { flag: "wx", mode: 0o600 });
      return copy;
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "EEXIST") continue;
      rmSync(copy, { force: true }); // a part of a copy is no copy
      throw e;
    }
  }
}
