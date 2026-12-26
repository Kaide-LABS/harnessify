// The search itself, on a thread of its own, so that the server answers the protocol at any time: also while a large project is read for the first time.
// The index is open only during a call, so that `hfy remove --data` can delete it on Windows too.

import type { DatabaseSync } from "node:sqlite";
import { chmodSync, existsSync, lstatSync, mkdirSync, realpathSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { parentPort } from "node:worker_threads";
import { sha256, short } from "../hash.ts";
import { HfyIndex } from "../index.ts";
import { stopAll } from "../scout/back.ts";
import { BUDGET, find, get, render, tools } from "../scout/find.ts";
import type { Tools } from "../scout/find.ts";
import { find as whereOn } from "../scout/install.ts";
import { note } from "../scout/log.ts";
import { layer, project, stateHome } from "../scout/state.ts";
import type { Project } from "../scout/state.ts";
import { indexFolder } from "../setup/saved.ts";

export interface Call { readonly n: number; readonly repo: string | undefined; readonly name: string; readonly args: { readonly question: string; readonly ref: string; readonly around?: number }; /** When the server stops waiting. */ readonly until: number }
/** `ready`: the index is up to date, only the search is left. */
export type Said = { readonly n: number; readonly ready: true } | { readonly n: number; readonly text: string; readonly isError: boolean } | "stopped";

const same = (a: string, b: string): boolean => {
  const [x, y] = [a, b].map((p) => statSync(p, { bigint: true, throwIfNoEntry: false }));
  return x !== undefined && y !== undefined && x.dev === y.dev && x.ino === y.ino;
};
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
  // by device and number too, so that another spelling of the home folder does not get through
  const tooWide = (dir: string): boolean => dirname(dir) === dir || same(dir, homedir());
  if (tooWide(real)) throw new Error(`${real} is ${dirname(real) === real ? "the root of a disk" : "your home folder"}, which is not searched; name the folder of one project with --repo.`);
  const p = project(real);
  // a home folder that is itself a repository: then only the folder that was asked for
  return { asked: real, p: tooWide(p.root) ? { root: real, dir: join(stateHome(), sha256(real).slice(0, 16)), exclude: null } : p };
}

/** The index of the project, in the person's state folder and never in the project. */
function open(p: Project): HfyIndex {
  const folder = indexFolder();
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  if (lstatSync(folder).isDirectory()) chmodSync(folder, 0o700); // it may have been there; a link of the person's is left as it is
  return new HfyIndex(p.root, join(folder, `${short(p.root)}.db`), { strict: true });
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
  let ix: HfyIndex | null = null;
  let db: DatabaseSync | null = null;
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
    ix.update();
    parentPort?.postMessage({ n: c.n, ready: true } satisfies Said);
    const t = { ...scoutOf(p, ix, db), until: c.until - 3000 };
    const r = await find(t, c.args.question, BUDGET.usual);
    const text = render({ ...r, notes: [...(p.root === asked ? [] : [`paths begin at ${p.root}`]), ...(ix.warning === "" ? [] : [`WARNING: ${ix.warning}.`]), ...r.notes] }, "get with a key");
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
