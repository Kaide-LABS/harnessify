// Index v2. SQLite FTS5 is the inverted index (term -> postings, BM25 built in); a b-tree on lower-cased symbol names is the exact symbol table;
// every file owns its rows (files / chunks / fts rows / symbols), so an update deletes and re-inserts only the rows of files that changed.
//
// Why FTS5 and not hand-written structures: it already is an on-disk inverted index with BM25 and a bounded top-k sorter (ORDER BY ... LIMIT k),
// it is incremental per row, and Node ships it. The symbol table is a b-tree (O(log n) lookup) rather than an in-memory hash map because it must
// persist and be edited per file; a hash map would be rebuilt by reading every symbol on start-up (O(n)).

import { DatabaseSync } from "node:sqlite";
import { existsSync, lstatSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { bare, chunkFile, keyOf } from "./chunker.ts";
import { MAX_FILE_BYTES, isIndexable, listFiles, looksSecret } from "./files.ts";
import type { Listing } from "./files.ts";
import { secretPath } from "./fetch.ts";
import { sha256 } from "./hash.ts";
import { RepoReader, checkedIndexPath, decode } from "./safe-read.ts";
import { references, tokenize } from "./tokenize.ts";
import { outdated } from "./words.ts";

export const SCHEMA_VERSION = "14";

/** A term in at least this many chunks counts as "common": its posting list is not walked unless every query term is common. */
export const DF_CAP = 3000;

export interface UpdateStats {
  readonly files: number;
  readonly chunks: number;
  readonly added: number;
  readonly changed: number;
  readonly removed: number;
  readonly renamed: number;
  readonly unchanged: number;
  /** Time to list files and stat them (and hash those whose size/mtime moved). Grows with the number of files. */
  readonly scanMs: number;
  /** Time to chunk, tokenise and write the changed files. Grows with changed bytes. */
  readonly workMs: number;
  readonly totalMs: number;
  readonly bytesRead: number;
}

export interface ChunkRow {
  readonly id: number;
  readonly path: string;
  readonly start: number;
  readonly end: number;
  readonly symbol: string | null;
  readonly kind: string;
}

export interface SymbolRow {
  readonly name: string;
  readonly path: string;
  readonly start: number;
  readonly end: number;
  readonly chunkId: number;
}

/** How long a process waits for another one that is writing. A full build of a 6M-line repo takes about 20 s. */
export const BUSY_TIMEOUT_MS = 60_000;
/** After so long an update says why it takes long. */
const SLOW_MS = 1000;
/** So many changed files take a second or more to read in. */
export const MUCH = 200;

export function defaultDbPath(repoDir: string): string {
  return process.env.HFY_DB ?? join(repoDir, ".hfy", "index.db");
}

/** Space-joined sub-word tokens of `text`. Bounded by MAX_FILE_BYTES. */
const toks = (text: string): string => tokenize(text).join(" ");

export class HfyIndex {
  readonly repoDir: string;
  readonly dbPath: string;
  readonly db: DatabaseSync;
  readonly reader: RepoReader;
  /** Files with secret-looking names are neither indexed nor served, also if git tracks them. Only the MCP server sets it. */
  readonly strict: boolean;
  /** Told once, in one line, why an update takes longer than a second. Only the command line sets it. */
  private slow: ((why: string) => void) | null;
  /** This process found an index of another version of hfy and emptied it. */
  private anew = false;
  private chunkCount = -1;
  private chunkCountAt = -1;
  private reading = false;
  private _listing: { readonly warning: string; readonly unheeded: string } | null = null;
  /** What the last update of this process found in the folder, whether or not it is indexed. Null before that. */
  listed: readonly string[] | null = null;

  constructor(repoDir: string, dbPath: string = defaultDbPath(repoDir), options: { readonly strict?: boolean; readonly slow?: (why: string) => void } = {}) {
    this.repoDir = repoDir;
    this.slow = options.slow ?? null;
    this.strict = options.strict ?? false;
    dbPath = checkedIndexPath(repoDir, dbPath); // before anything is made or opened
    this.dbPath = dbPath;
    this.reader = new RepoReader(repoDir);
    const dir = dirname(dbPath);
    mkdirSync(dir, { recursive: true });
    if (basename(dir) === ".hfy") {
      try {
        const file = join(dir, ".gitignore"); // keeps the index out of `git status`. "wx" makes a new file or fails; on Windows it would follow a symlink to nothing, so that is looked at first
        if (lstatSync(file, { throwIfNoEntry: false }) === undefined) writeFileSync(file, "*\n", { flag: "wx" });
      } catch (e) {
        if ((e as { code?: string }).code !== "EEXIST") throw e;
      }
    }
    this.db = new DatabaseSync(dbPath);
    this.db.exec(`PRAGMA busy_timeout=${BUSY_TIMEOUT_MS};`); // first: every later statement may meet another process that is writing
    // SQLite does not wait, whatever busy_timeout says, while another process is switching a new file to WAL; so that is tried again
    for (const end = Date.now() + BUSY_TIMEOUT_MS; ; ) {
      try {
        this.db.exec("PRAGMA journal_mode=WAL;");
        break;
      } catch (e) {
        if (!/database is locked|busy/i.test((e as Error).message) || Date.now() > end) {
          this.db.close();
          throw e;
        }
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 5 + Math.floor(Math.random() * 20));
      }
    }
    this.db.exec("PRAGMA synchronous=OFF; PRAGMA temp_store=MEMORY; PRAGMA cache_size=-65536;");
    this.migrate();
  }

  private migrate(): void {
    if (this.schemaOk()) return;
    this.write(() => {
      if (!this.schemaOk()) this.createTables(); // another process may have done it while this one waited
    });
  }

  private schemaOk(): boolean {
    if (this.db.prepare("SELECT name FROM sqlite_master WHERE name='meta'").get() === undefined) return false;
    return (this.db.prepare("SELECT v FROM meta WHERE k='schema'").get() as { v: string } | undefined)?.v === SCHEMA_VERSION;
  }

  /** Runs `f` in one write transaction. IMMEDIATE takes the write lock up front, so waiting for another writer is covered by the busy timeout. */
  write<T>(f: () => T): T {
    this.begin();
    try {
      const r = f();
      this.db.exec("COMMIT");
      return r;
    } catch (e) {
      try {
        this.db.exec("ROLLBACK");
      } catch {
        // SQLite has done it itself, as it does on a full disk: then `e` is what the person must read
      }
      throw e;
    }
  }

  private begin(): void {
    if (this.slow !== null) {
      this.db.exec(`PRAGMA busy_timeout=${SLOW_MS}`);
      try {
        return this.db.exec("BEGIN IMMEDIATE");
      } catch (e) {
        if (!/locked|busy/i.test((e as Error).message)) throw e;
        this.slow("waiting: another hfy is building or renewing the index of this project now.");
        this.slow = null;
      } finally {
        this.db.exec(`PRAGMA busy_timeout=${BUSY_TIMEOUT_MS}`);
      }
    }
    this.db.exec("BEGIN IMMEDIATE");
  }

  /**
   * Runs `f` in one read transaction, so all its queries see the same state of the index though another process may be updating it. Costs two statements.
   * Calls inside `f` join the same transaction.
   */
  read<T>(f: () => T): T {
    if (this.reading) return f();
    this.db.exec("BEGIN");
    this.reading = true;
    try {
      return this.reader.once(f);
    } finally {
      this.reading = false;
      this.db.exec("COMMIT");
    }
  }

  /** Why nothing says which files are private, or "". Asked once for each update. */
  get warning(): string {
    return (this._listing ??= listFiles(this.repoDir)).warning;
  }

  /** What `find` and `get` say about private files: the warning, also where only a .gitignore that does not count calls for it. */
  get privacy(): string {
    const { warning, unheeded } = (this._listing ??= listFiles(this.repoDir));
    return warning || unheeded;
  }

  private createTables(): void {
    const has = this.db.prepare("SELECT name FROM sqlite_master WHERE name='meta'").get();
    // counted on from the old index: whoever compared its files with that one must see that it is gone
    let generation = 0;
    if (has !== undefined) {
      this.anew = true;
      generation = Number((this.db.prepare("SELECT v FROM meta WHERE k='generation'").get() as { v: string } | undefined)?.v ?? 0) + 1;
      this.db.exec("DROP TABLE IF EXISTS fts_v; DROP TABLE IF EXISTS fts; DROP TABLE IF EXISTS symbols; DROP TABLE IF EXISTS words; DROP TABLE IF EXISTS chunks; DROP TABLE IF EXISTS files; DROP TABLE IF EXISTS meta; DROP TABLE IF EXISTS packs; DROP TABLE IF EXISTS evidence;");
    }
    this.db.exec(`
      CREATE TABLE meta(k TEXT PRIMARY KEY, v TEXT);
      CREATE TABLE files(id INTEGER PRIMARY KEY, path TEXT UNIQUE NOT NULL, size INTEGER, mtime REAL, ctime REAL, sha TEXT, lines INTEGER, nchunks INTEGER);
      CREATE INDEX files_sha ON files(sha);
      CREATE TABLE chunks(id INTEGER PRIMARY KEY, file_id INTEGER NOT NULL, start INTEGER, "end" INTEGER, symbol TEXT, kind TEXT, around TEXT NOT NULL DEFAULT '');
      CREATE INDEX chunks_file ON chunks(file_id, start);
      CREATE TABLE symbols(name TEXT, lname TEXT, file_id INTEGER, chunk_id INTEGER, start INTEGER, "end" INTEGER, unsure INTEGER);
      CREATE INDEX symbols_lname ON symbols(lname);
      CREATE INDEX symbols_file ON symbols(file_id);
      CREATE TABLE words(path TEXT PRIMARY KEY, size INTEGER, mtime REAL, ctime REAL, words BLOB, why TEXT, zeros INTEGER);
      CREATE VIRTUAL TABLE fts USING fts5(body, sym, path, refs, around, content='', contentless_delete=1, tokenize='unicode61 remove_diacritics 0');
      CREATE TABLE packs(id INTEGER PRIMARY KEY AUTOINCREMENT, query TEXT, created TEXT, budget INTEGER, nofound TEXT);
      CREATE TABLE evidence(pack_id INTEGER, eid TEXT, path TEXT, start INTEGER, "end" INTEGER, file_sha TEXT, range_sha TEXT, line_hashes TEXT, copies INTEGER, ordinal INTEGER, twins TEXT, PRIMARY KEY(pack_id, eid));
      CREATE INDEX evidence_eid ON evidence(eid);
      INSERT INTO meta VALUES('schema','${SCHEMA_VERSION}');
      INSERT INTO meta VALUES('generation','${Number.isSafeInteger(generation) ? generation : 0}');
    `);
  }

  close(): void {
    this.db.close();
  }

  /** Total chunks (cached; counted again after every update, also one by another process). */
  totalChunks(): number {
    const v = (this.db.prepare("PRAGMA data_version").get() as { data_version: number }).data_version;
    if (v !== this.chunkCountAt) this.chunkCount = -1;
    this.chunkCountAt = v;
    if (this.chunkCount < 0) this.chunkCount = (this.db.prepare("SELECT count(*) c FROM chunks").get() as { c: number }).c;
    return this.chunkCount;
  }

  totalFiles(): number {
    return (this.db.prepare("SELECT count(*) c FROM files").get() as { c: number }).c;
  }

  /**
   * Brings the index up to date with the working tree. Scan: list files, stat each, hash only those whose size or mtime moved. Work: for each file whose
   * HASH changed, delete its rows and insert the new ones. Deleted files lose their rows. A file whose content hash equals a vanished file's is counted
   * as a rename (its rows are still rewritten under the new path, because the path is part of the indexed text). `listing`: what git listed a moment ago.
   * `much` is called before many files are read in, which can take long and hears no signal.
   */
  update(listing?: Listing, much: () => void = () => {}): UpdateStats {
    let again = 3;
    for (let now = listing; ; now = undefined) {
      try {
        const r = this.tryUpdate(now, much);
        if (r !== null) return r;
      } catch (e) {
        if (again-- === 0 || this.schemaOk()) throw e;
      }
      this.migrate(); // a hfy of another version may have built its own form of the index meanwhile
    }
  }

  /** Another number after every change of what is indexed. */
  generation(): number {
    return Number((this.db.prepare("SELECT v FROM meta WHERE k='generation'").get() as { v: string }).v);
  }

  /** One scan and write. Null if another process changed the index between the two: the scan was compared with rows that are gone, so scan again. */
  private tryUpdate(listing: Listing | undefined, much: () => void): UpdateStats | null {
    const t0 = performance.now();
    type Known = { id: number; path: string; size: number; mtime: number; ctime: number; sha: string };
    const generation = this.generation();
    const say = (why: string): void => {
      if (this.slow === null || performance.now() - t0 < SLOW_MS) return;
      this.slow(why);
      this.slow = null;
    };
    const known = new Map<string, Known>();
    for (const r of this.db.prepare("SELECT id, path, size, mtime, ctime, sha FROM files").all() as Known[]) known.set(r.path, r);

    this.reader.reset();
    const { files, warning, unheeded } = listFiles(this.repoDir, listing);
    this._listing = { warning, unheeded };
    const folders = new Map<string, string>();
    const listed = files.filter((p) => isIndexable(p) && !(this.strict && secretPath(this.repoDir, p, folders)));
    type Todo = { path: string; size: number; mtime: number; ctime: number; sha: string; text: string; prevId: number | null };
    const todo: Todo[] = [];
    const seen = new Set<string>();
    let unchanged = 0;
    let bytesRead = 0;
    const touch: { id: number; size: number; mtime: number; ctime: number }[] = [];
    const why = (): string =>
      this.anew ? "building the index of this project anew: the one that is there was made by another version of hfy. Only this question takes so long."
      : known.size === 0 ? "building the index of this project, which has none yet. Only the first question takes so long."
      : todo.length > 0 ? "renewing the index: files of this project are new or have changed since the last question."
      : `looking through ${listed.length.toLocaleString("en-US")} files for changes since the last question.`;
    for (const path of listed) {
      say(why());
      let st;
      try {
        st = lstatSync(`${this.repoDir}/${path}`);
      } catch {
        continue;
      }
      // Symlinks are not followed: a target inside the repo is indexed under its own path, and one outside must not be read.
      if (!st.isFile() || st.size > MAX_FILE_BYTES || !this.reader.dirOk(path)) continue;
      const prev = known.get(path);
      if (prev !== undefined && prev.size === st.size && prev.mtime === st.mtimeMs && prev.ctime === st.ctimeMs) {
        seen.add(path);
        unchanged++;
        continue;
      }
      let buf: Buffer | null;
      try {
        buf = this.strict ? this.reader.read(path) : readFileSync(`${this.repoDir}/${path}`);
      } catch {
        buf = null;
      }
      if (buf === null) continue; // unreadable: treated like a missing file, the rest of the update goes on
      bytesRead += buf.length;
      if (buf.includes(0)) continue; // binary; not marked as seen, so rows from when it was text are removed
      seen.add(path);
      const sha = sha256(buf);
      if (prev !== undefined && prev.sha === sha) {
        touch.push({ id: prev.id, size: st.size, mtime: st.mtimeMs, ctime: st.ctimeMs });
        unchanged++;
        continue;
      }
      todo.push({ path, size: st.size, mtime: st.mtimeMs, ctime: st.ctimeMs, sha, text: decode(buf), prevId: prev?.id ?? null });
    }
    const gone: { path: string; id: number; sha: string }[] = [];
    for (const [path, r] of known) if (!seen.has(path)) gone.push({ path, id: r.id, sha: r.sha });
    // the words of files that are gone go too. Those of a file that is there but ignored by now, or that looks like a secret, must not even stay in the free parts of the index
    const db = this.db;
    const words = outdated(this, new Set(files)).concat(gone.map((g) => g.path));
    const unfinished = db.prepare("SELECT 1 FROM meta WHERE k = 'wipe'").get() !== undefined; // a process died in the middle of it
    const wipe = unfinished || words.some(looksSecret) || gone.some((g) => existsSync(`${this.repoDir}/${g.path}`));
    const scanMs = performance.now() - t0;
    if (todo.length >= MUCH) much();

    const t1 = performance.now();
    const delFts = db.prepare("DELETE FROM fts WHERE rowid IN (SELECT id FROM chunks WHERE file_id = ?)");
    const delChunks = db.prepare("DELETE FROM chunks WHERE file_id = ?");
    const delSyms = db.prepare("DELETE FROM symbols WHERE file_id = ?");
    const delFile = db.prepare("DELETE FROM files WHERE id = ?");
    const insFile = db.prepare("INSERT INTO files(path,size,mtime,ctime,sha,lines,nchunks) VALUES(?,?,?,?,?,?,?)");
    const insChunk = db.prepare('INSERT INTO chunks(file_id,start,"end",symbol,kind,around) VALUES(?,?,?,?,?,?)');
    const insFts = db.prepare("INSERT INTO fts(rowid, body, sym, path, refs, around) VALUES(?,?,?,?,?,?)");
    const insSym = db.prepare('INSERT INTO symbols(name,lname,file_id,chunk_id,start,"end",unsure) VALUES(?,?,?,?,?,?,?)');
    const updTouch = db.prepare("UPDATE files SET size=?, mtime=?, ctime=? WHERE id=?");
    const goneShas = new Map<string, number>(); // how many vanished files had this content: each explains one rename
    for (const g of gone) goneShas.set(g.sha, (goneShas.get(g.sha) ?? 0) + 1);
    let renamed = 0;
    let added = 0;
    let changed = 0;
    let raced = false;
    if (wipe || words.length > 0) db.exec("PRAGMA secure_delete=ON");
    if (touch.length + words.length + todo.length > 0) this.write(() => {
      if (!this.schemaOk() || this.generation() !== generation) {
        raced = true;
        return;
      }
      db.exec("UPDATE meta SET v = CAST(v AS INTEGER) + 1 WHERE k='generation'");
      if (wipe) db.exec("INSERT OR REPLACE INTO meta VALUES('wipe','')"); // taken away when the second step is done
      const delWords = db.prepare("DELETE FROM words WHERE path = ?");
      for (const path of words) delWords.run(path);
      for (const t of touch) updTouch.run(t.size, t.mtime, t.ctime, t.id);
      for (const g of gone) {
        delFts.run(g.id);
        delChunks.run(g.id);
        delSyms.run(g.id);
        delFile.run(g.id);
      }
      for (const t of todo) {
        say(why());
        if (t.prevId !== null) {
          delFts.run(t.prevId);
          delChunks.run(t.prevId);
          delSyms.run(t.prevId);
          delFile.run(t.prevId);
          changed++;
        } else if ((goneShas.get(t.sha) ?? 0) > 0) {
          goneShas.set(t.sha, (goneShas.get(t.sha) as number) - 1);
          renamed++;
        }
        else added++;
        const chunks = chunkFile(t.path, t.text);
        const lines = t.text.split("\n").length;
        const fileId = Number(insFile.run(t.path, t.size, t.mtime, t.ctime, t.sha, lines, chunks.length).lastInsertRowid);
        const pathToks = toks(t.path);
        for (const c of chunks) {
          const around = (c.around ?? []).join(" ");
          const id = Number(insChunk.run(fileId, c.startLine, c.endLine, c.symbol, c.kind, around).lastInsertRowid);
          insFts.run(id, toks(c.text), toks(c.symbol ?? ""), pathToks, [...new Set(references(c.text, c.symbol === null ? null : bare(t.path, c.symbol)))].join(" "), toks(around));
          if (c.symbol !== null && c.kind !== "window") insSym.run(c.symbol, keyOf(t.path, c.symbol), fileId, id, c.startLine, c.symbolEnd ?? c.endLine, c.unsure === true ? 1 : 0);
          for (const n of c.inner ?? []) insSym.run(n.symbol, keyOf(t.path, n.symbol), fileId, id, n.line, n.end, n.unsure === true ? 1 : 0);
        }
      }
    });
    if (raced) return null;
    if (wipe) this.write(() => {
      this.optimize(); // the full text keeps deleted words until it is written anew
      db.exec("DELETE FROM meta WHERE k='wipe'");
    });
    if (wipe || words.length > 0) db.exec("PRAGMA secure_delete=OFF");
    this.listed = files;
    this.chunkCount = -1;
    const workMs = performance.now() - t1;
    return { files: this.totalFiles(), chunks: this.totalChunks(), added, changed, removed: gone.length - renamed, renamed, unchanged, scanMs, workMs, totalMs: scanMs + workMs, bytesRead };
  }

  /** Optimise the FTS segments (merge). Not needed for correctness. */
  optimize(): void {
    this.db.exec("INSERT INTO fts(fts) VALUES('optimize')");
  }

  dbBytes(): number {
    let n = 0;
    for (const ext of ["", "-wal", "-shm"]) {
      const p = this.dbPath + ext;
      if (existsSync(p)) n += statSync(p).size;
    }
    return n;
  }

  /**
   * Document frequency of an indexed term, counted only up to `cap` (so the answer is min(df, cap)). The vocabulary table (fts5vocab) was tried first and rejected:
   * it counts a term's documents by walking its whole posting list, which made every query linear in the length of its most common word. Counting with LIMIT stops
   * after `cap` postings, so this costs O(min(df, cap)) and the exact size of a long list is never needed (long lists are skipped by the query, see search.ts).
   */
  df(term: string, cap: number = DF_CAP): number {
    return this.dfOf(`"${term}"`, cap).seen;
  }

  /**
   * How many chunks match an FTS expression. `seen` stops at `cap`. When it does, `estimate` extends it: postings are read in row order, so if `cap` of them
   * reach only as far as row r of R, the whole list holds about cap * R / r. This gives common words a fair (low) idf without walking their lists.
   */
  dfOf(match: string, cap: number = DF_CAP): { seen: number; estimate: number } {
    const r = this.dfStmt().get(match, cap) as { c: number; last: number | null };
    if (r.c < cap || r.last === null) return { seen: r.c, estimate: r.c };
    const maxRow = (this.db.prepare("SELECT max(id) AS m FROM chunks").get() as { m: number }).m;
    return { seen: r.c, estimate: Math.min(this.totalChunks(), Math.round((r.c * maxRow) / r.last)) };
  }
  private _df: ReturnType<DatabaseSync["prepare"]> | null = null;
  private dfStmt(): ReturnType<DatabaseSync["prepare"]> {
    return (this._df ??= this.db.prepare("SELECT count(*) AS c, max(id) AS last FROM (SELECT rowid AS id FROM fts WHERE fts MATCH ? LIMIT ?)"));
  }

  /** Where chunks are, for ranking. */
  place(id: number): { id: number; path: string; fileId: number; start: number; end: number; symbol: string | null; kind: string; around: string } | undefined {
    return (this._place ??= this.db.prepare('SELECT c.id AS id, f.path AS path, c.file_id AS fileId, c.start AS start, c."end" AS "end", c.symbol AS symbol, c.kind AS kind, c.around AS around FROM chunks c JOIN files f ON f.id = c.file_id WHERE c.id = ?')).get(id) as never;
  }
  private _place: ReturnType<DatabaseSync["prepare"]> | null = null;

  chunkById(id: number): ChunkRow | undefined {
    return this.db.prepare('SELECT c.id, f.path, c.start, c."end" AS "end", c.symbol, c.kind FROM chunks c JOIN files f ON f.id=c.file_id WHERE c.id = ?').get(id) as ChunkRow | undefined;
  }

  fileByPath(path: string): { id: number; sha: string; lines: number } | undefined {
    return this.db.prepare("SELECT id, sha, lines FROM files WHERE path = ?").get(path) as { id: number; sha: string; lines: number } | undefined;
  }
}
