// Where the scout keeps what it knows: outside the project, one folder per repository, readable by its owner only. One SQLite file holds the findings (the
// index layer), the check runs and which model a helper really ran on. Work folders of one repository share it; what is switched on is kept per work folder.

import { chmodSync, mkdirSync, realpathSync, renameSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { askGit } from "../git.ts";
import { sha256 } from "../hash.ts";

export interface Project {
  /** The top of the work folder, with links resolved. */
  readonly root: string;
  /** The state folder of the repository. */
  readonly dir: string;
  /** git's own list of files to leave out, or null without git. */
  readonly exclude: string | null;
}

const states = (): string => {
  const xdg = process.env.XDG_STATE_HOME ?? "";
  return isAbsolute(xdg) ? xdg : join(homedir(), ".local/state");
};
export const stateHome = (): string => join(states(), "hfy");
/** The log of the search, for all projects of the person. */
export const logFolder = (): string => join(states(), "harnessify", "log");

/** The home folder or the root of a disk: no project. By device and number too, so that another spelling of the home folder does not get through. */
export function tooWide(dir: string): boolean {
  if (dirname(dir) === dir) return true;
  const [x, y] = [dir, homedir()].map((p) => statSync(p, { bigint: true, throwIfNoEntry: false }));
  return x !== undefined && y !== undefined && x.dev === y.dev && x.ino === y.ino;
}

const ASKED = [["--show-toplevel"], ["--git-common-dir"], ["--git-path", "info/exclude"]];
export function project(folder: string): Project {
  const here = realpathSync.native(folder);
  // all in one start of git; one by one if a name holds a line break or something is wrong
  const all = askGit(here, ["rev-parse", ...ASKED.flat()]);
  const lines = all.out.replace(/\r?\n$/, "").split(/\r?\n/);
  const known = new Map(all.status === 0 && lines.length === ASKED.length ? ASKED.map((a, i) => [a.join(), lines[i] as string]) : []);
  const git = (...args: string[]): string | null => {
    const had = known.get(args.join());
    if (had !== undefined) return had;
    const r = askGit(here, ["rev-parse", ...args]);
    return r.status === 0 ? r.out.replace(/\r?\n$/, "") : null;
  };
  const top = git("--show-toplevel");
  const root = top === null ? here : realpathSync.native(top);
  const common = top === null ? null : git("--git-common-dir");
  const exclude = top === null ? null : git("--git-path", "info/exclude");
  const dir = join(stateHome(), sha256(common === null ? root : realpathSync.native(resolve(here, common))).slice(0, 16));
  return { root, dir, exclude: exclude === null ? null : resolve(here, exclude) };
}

const TABLES = `
CREATE TABLE IF NOT EXISTS evidence(eid TEXT PRIMARY KEY, path TEXT, start INTEGER, "end" INTEGER, file_sha TEXT, range_sha TEXT, line_hashes TEXT, copies INTEGER, ordinal INTEGER, twins TEXT);
CREATE TABLE IF NOT EXISTS finding(qid TEXT PRIMARY KEY, question TEXT, eids TEXT, digest TEXT, created INTEGER, used INTEGER, names TEXT, words TEXT, first TEXT);
CREATE TABLE IF NOT EXISTS spent(day TEXT PRIMARY KEY, calls INTEGER, usd REAL);
CREATE TABLE IF NOT EXISTS run(id TEXT PRIMARY KEY, created INTEGER, command TEXT, exit INTEGER, signal TEXT, verdict TEXT, report TEXT);
CREATE TABLE IF NOT EXISTS agent_run(agent TEXT, run TEXT, PRIMARY KEY(agent, run));
CREATE TABLE IF NOT EXISTS asked(session TEXT, prompt TEXT, created INTEGER);
CREATE TABLE IF NOT EXISTS helper(root TEXT, name TEXT, model TEXT, at INTEGER, PRIMARY KEY(root, name));
`;

/** The layer of a repository. A file that SQLite can not read is put aside and a new one is begun: a damaged layer must not stop a command. */
export function layer(p: Project): DatabaseSync {
  mkdirSync(p.dir, { recursive: true, mode: 0o700 });
  const file = join(p.dir, "layer.db");
  const open = (): DatabaseSync => {
    const db = new DatabaseSync(file);
    try {
      db.exec("PRAGMA busy_timeout=20000;");
      db.exec(`PRAGMA journal_mode=WAL; ${TABLES}`);
      chmodSync(file, 0o600);
      // a layer made before `hfy find` has no names, one made before the scout guessed words has no words, one made before it looked twice has no first picks; two processes may both see that
      for (const column of ["names", "words", "first"]) {
        if (db.prepare("SELECT 1 FROM pragma_table_info('finding') WHERE name = ?").get(column) !== undefined) continue;
        try {
          db.exec(`ALTER TABLE finding ADD COLUMN ${column} TEXT`);
        } catch (e) {
          if (!/duplicate column/i.test((e as Error).message)) throw e;
        }
      }
      return db;
    } catch (e) {
      db.close();
      throw e;
    }
  };
  // SQLite does not wait, whatever busy_timeout says, while another process is switching a new file to WAL; so the opening is tried again
  const patiently = (): DatabaseSync => {
    for (const end = Date.now() + 20_000; ; ) {
      try {
        return open();
      } catch (e) {
        if (!/database is locked|busy/i.test((e as Error).message) || Date.now() > end) throw e;
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 5 + Math.floor(Math.random() * 20));
      }
    }
  };
  try {
    return patiently();
  } catch (e) {
    if (!/not a database|malformed/i.test((e as Error).message)) throw e;
    renameSync(file, `${file}.bad-${Date.now()}`);
    console.error(`hfy: warning: ${file} could not be read; it was put aside and a new one begun.`);
    return patiently();
  }
}
