// The search itself, on a thread of its own, so that the server answers the protocol at any time: also while a large project is read for the first time.
// The index is open only during a call, so that `hfy remove --data` can delete it on Windows too.

import type { DatabaseSync } from "node:sqlite";
import { chmodSync, existsSync, lstatSync, mkdirSync, readdirSync, realpathSync, rmSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { parentPort } from "node:worker_threads";
import { sha256, short } from "../hash.ts";
import { HfyIndex, SCHEMA_VERSION } from "../index.ts";
import { stopAll } from "../scout/back.ts";
import { BUDGET, findNow, get, ownWords, render, timeLine, timed, tools } from "../scout/find.ts";
import type { Tools } from "../scout/find.ts";
import { find as whereOn } from "../scout/install.ts";
import { note } from "../scout/log.ts";
import { layer, project, stateHome, tooWide } from "../scout/state.ts";
import type { Project } from "../scout/state.ts";
import { indexFolder } from "../setup/saved.ts";

export interface Call { readonly n: number; readonly repo: string | undefined; readonly name: string; readonly args: { readonly question: string; /** As it came: what is wrong in it is left out. */ readonly words?: unknown; readonly ref: string; readonly around?: number }; /** When the server stops waiting. */ readonly until: number }
/** `ready`: the index is up to date, only the search is left. */
export type Said = { readonly n: number; readonly ready: true } | { readonly n: number; readonly text: string; readonly isError: boolean } | "stopped";

/** What says where a repository begins and ends: its .git and the settings in it, and that no other one has come to stand nearer. */
function marks(from: string, root: string): string {
  const look = (path: string): string => {
    const s = statSync(path, { bigint: true, throwIfNoEntry: false });
    return s === undefined ? "-" : `${s.dev}:${s.ino}:${s.isFile() ? `${s.size}:${s.mtimeNs}` : ""}`;
  };
  const out = [look(join(root, ".git")), look(join(root, ".git", "config"))];
  for (let d = from; d !== root && dirname(d) !== d; d = dirname(d)) out.push(look(join(d, ".git")));
  return out.join();
}
/** The project of the last call: git is asked again only if one of its marks has changed. */
let last: { from: string; marks: string; p: Project } | null = null;
function projectOf(from: string): Project {
  if (last !== null && last.from === from && last.marks === marks(from, last.p.root)) return last.p;
  const p = project(from);
  last = p.exclude === null ? null : { from, marks: marks(from, p.root), p }; // where there is no repository, one can be made at any time
  return p;
}

/** The folder that was asked for and the project it lies in. Chosen anew at each call. */
function chosen(repo: string | undefined): { asked: string; p: Project } {
  const asked = repo ?? (process.env.CLAUDE_PROJECT_DIR || process.cwd());
  let real: string;
  try {
    real = realpathSync.native(asked);
    if (!statSync(real).isDirectory()) throw new Error();
  } catch {
    throw new Error(`There is no folder ${JSON.stringify(asked)}.`);
  }
  if (tooWide(real)) throw new Error(`${real} is ${dirname(real) === real ? "the root of a disk" : "your home folder"}, which is not searched; name the folder of one project with --repo.`);
  const p = projectOf(real);
  // a home folder that is itself a repository: then only the folder that was asked for
  return { asked: real, p: tooWide(p.root) ? { root: real, dir: join(stateHome(), sha256(real).slice(0, 16)), exclude: null } : p };
}

/** So long after it was last written the index of another version goes. */
const LEFT_MS = 7 * 86_400_000;
/** Takes away what other versions of hfy have left of a project's index and no longer write. */
function tidy(folder: string, id: string, mine: string): void {
  for (const name of readdirSync(folder)) {
    if (!name.startsWith(id) || name === mine || !/^[0-9a-f]{16}(?:-\d+)?\.db$/.test(name)) continue;
    const file = join(folder, name);
    try {
      const at = (f: string): number => lstatSync(f, { throwIfNoEntry: false })?.mtimeMs ?? 0; // what is written stands in the -wal first
      if (!lstatSync(file).isFile() || Date.now() - Math.max(at(file), at(`${file}-wal`)) < LEFT_MS) continue;
      for (const end of ["", "-wal", "-shm"]) rmSync(file + end, { force: true });
    } catch {
      // the next question tries again
    }
  }
}
/**
 * The index of the project, in the person's state folder and never in the project. Its name holds the version of its form: a server of an older hfy lives as long as its
 * session, and with one file for both each of them would build the whole index anew after every question to the other.
 */
function open(p: Project): HfyIndex {
  const folder = indexFolder();
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  if (lstatSync(folder).isDirectory()) chmodSync(folder, 0o700); // it may have been there; a link of the person's is left as it is
  const id = short(p.root);
  const mine = `${id}-${SCHEMA_VERSION}.db`;
  tidy(folder, id, mine);
  return new HfyIndex(p.root, join(folder, mine), { strict: true });
}

/** Why the cheap model was not asked, for an AI: what the person could do about it is not said here, so that the AI does not do it. */
function scoutOf(p: Project, ix: HfyIndex, db: DatabaseSync | null): Tools {
  let t: Tools;
  try {
    t = tools(p, ix, db);
  } catch {
    t = tools(p, ix, db, "its settings can not be read");
  }
  const why = (t.why.split(/[;:]/)[0] as string).replace("the record of `hfy scout on`", "its record");
  return t.ask !== null ? t : { ...t, why: `${why}; plain code searched alone` };
}

async function answer(c: Call): Promise<{ text: string; isError: boolean }> {
  const from = Date.now();
  const start = performance.now();
  let ix: HfyIndex | null = null;
  let db: DatabaseSync | null = null;
  let t: Tools | null = null;
  let accepted = false; // a folder that is refused leaves nothing on the disk
  const log = (path: 0 | 1 | 2 | 3 | 4 | 5, text = "", usd = 0): void => {
    if (accepted && c.name === "find") note({ path: Date.now() > c.until ? 0 : path, ms: Date.now() - from, tokens: Math.ceil(text.length / 4), usd });
  };
  try {
    const { asked, p } = chosen(c.repo);
    accepted = true;
    ix = open(p);
    try {
      if (existsSync(join(p.dir, "layer.db")) || whereOn(p) !== null) db = layer(p);
      db?.exec("PRAGMA busy_timeout=2000");
    } catch {
      db = null; // then no answer is kept, and nobody is asked
    }
    if (c.name === "get") {
      const g = get(ix, db, c.args.ref.trim(), c.args.around ?? 0);
      return g.code === 1 ? { text: "This key is not known here. Take one that find gave, or path:10-40.", isError: true } : { text: g.text, isError: false };
    }
    t = { ...scoutOf(p, ix, db), until: c.until - 3000 };
    const watch = timed(t.ask ?? (() => Promise.reject(new Error("nobody to ask"))), start);
    const r = await findNow(t.ask === null ? t : { ...t, ask: watch.ask }, c.args.question, BUDGET.usual, undefined, () => parentPort?.postMessage({ n: c.n, ready: true } satisfies Said), ownWords(c.args.words));
    const time = watch.time(); // told only if the cheap model was asked: plain code is quick
    const text = render({ ...r, notes: [...(p.root === asked ? [] : [`paths begin at ${p.root}`]), ...r.notes] }, { lines: "get with a key", words: "`words`" }, time.calls.length === 0 ? "" : timeLine(time));
    log(r.path, text, t.paid?.usd);
    return { text, isError: false };
  } catch (e) {
    log(0);
    const why = (e as Error).message;
    if (/not a database|malformed/i.test(why)) return { text: `The search index is damaged. The person can delete the folder ${indexFolder()}; the index is built anew. Search yourself until then.`, isError: true };
    // one sentence: what follows in a refusal of the index is about options that the server does not have. Not cut at any ". ": a folder can be called "J. Smith"
    const said = why.replace(/ Nothing was opened or written\. .*$/s, "").replace(/\s*[\r\n]+\s*/g, " ");
    return { text: /[.?!]$/.test(said) ? said : `${said}.`, isError: true };
  } finally {
    void t?.talk?.close(); // the answer does not wait for it; `stopAll` ends it if the server ends first
    db?.close();
    ix?.close();
  }
}

parentPort?.on("message", (m: Call | "stop") => {
  if (m === "stop") {
    stopAll();
    parentPort?.postMessage("stopped" satisfies Said);
  } else void answer(m).then((a) => parentPort?.postMessage({ n: m.n, ...a } satisfies Said));
});
