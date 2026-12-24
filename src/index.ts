// Index v2. SQLite FTS5 is the inverted index (term -> postings, BM25 built in); a b-tree on lower-cased symbol names is the exact symbol table;
// every file owns its rows (files / chunks / fts rows / symbols), so an update deletes and re-inserts only the rows of files that changed.
//
// Why FTS5 and not hand-written structures: it already is an on-disk inverted index with BM25 and a bounded top-k sorter (ORDER BY ... LIMIT k),
// it is incremental per row, and Node ships it. The symbol table is a b-tree (O(log n) lookup) rather than an in-memory hash map because it must
// persist and be edited per file; a hash map would be rebuilt by reading every symbol on start-up (O(n)).

import { DatabaseSync } from "node:sqlite";
import { existsSync, mkdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { chunkFile } from "./chunker.ts";
import { MAX_FILE_BYTES, isIndexable, listCandidateFiles } from "./files.ts";
import { sha256 } from "./hash.ts";
import { tokenize } from "./tokenize.ts";

export const SCHEMA_VERSION = "2";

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

const MAX_TOKEN_CHARS = 24_000;

export function defaultDbPath(repoDir: string): string {
  return process.env.HFY_DB ?? join(repoDir, ".hfy", "index.db");
}

/** Space-joined sub-word tokens of `text`, capped. */
function toks(text: string): string {
  return tokenize(text.length > MAX_TOKEN_CHARS ? text.slice(0, MAX_TOKEN_CHARS) : text).join(" ");
}

export class HfyIndex {
  readonly repoDir: string;
  readonly dbPath: string;
  readonly db: DatabaseSync;
  private chunkCount = -1;

  constructor(repoDir: string, dbPath: string = defaultDbPath(repoDir)) {
    this.repoDir = repoDir;
    this.dbPath = dbPath;
    mkdirSync(dirname(dbPath), { recursive: true });
    this.db = new DatabaseSync(dbPath);
    this.db.exec("PRAGMA journal_mode=WAL; PRAGMA synchronous=OFF; PRAGMA temp_store=MEMORY; PRAGMA cache_size=-65536;");
    this.migrate();
  }

  private migrate(): void {
    const has = this.db.prepare("SELECT name FROM sqlite_master WHERE name='meta'").get();
    if (has !== undefined) {
      const v = this.db.prepare("SELECT v FROM meta WHERE k='schema'").get() as { v: string } | undefined;
      if (v?.v === SCHEMA_VERSION) return;
      this.db.exec("DROP TABLE IF EXISTS fts_v; DROP TABLE IF EXISTS fts; DROP TABLE IF EXISTS symbols; DROP TABLE IF EXISTS chunks; DROP TABLE IF EXISTS files; DROP TABLE IF EXISTS meta; DROP TABLE IF EXISTS packs; DROP TABLE IF EXISTS evidence;");
    }
    this.db.exec(`
      CREATE TABLE meta(k TEXT PRIMARY KEY, v TEXT);
      CREATE TABLE files(id INTEGER PRIMARY KEY, path TEXT UNIQUE NOT NULL, size INTEGER, mtime REAL, sha TEXT, lines INTEGER, nchunks INTEGER);
      CREATE INDEX files_sha ON files(sha);
      CREATE TABLE chunks(id INTEGER PRIMARY KEY, file_id INTEGER NOT NULL, start INTEGER, "end" INTEGER, symbol TEXT, kind TEXT);
      CREATE INDEX chunks_file ON chunks(file_id, start);
      CREATE TABLE symbols(name TEXT, lname TEXT, file_id INTEGER, chunk_id INTEGER, start INTEGER, "end" INTEGER);
      CREATE INDEX symbols_lname ON symbols(lname);
      CREATE INDEX symbols_file ON symbols(file_id);
      CREATE VIRTUAL TABLE fts USING fts5(body, sym, path, content='', contentless_delete=1, tokenize='unicode61 remove_diacritics 0');
      CREATE TABLE packs(id INTEGER PRIMARY KEY AUTOINCREMENT, query TEXT, created TEXT, budget INTEGER, nofound TEXT, weak INTEGER);
      CREATE TABLE evidence(pack_id INTEGER, eid TEXT, path TEXT, start INTEGER, "end" INTEGER, file_sha TEXT, range_sha TEXT, line_hashes TEXT, PRIMARY KEY(pack_id, eid));
      INSERT INTO meta VALUES('schema','${SCHEMA_VERSION}');
    `);
  }

  close(): void {
    this.db.close();
  }

  /** Total chunks (cached; refreshed after every update). */
  totalChunks(): number {
    if (this.chunkCount < 0) this.chunkCount = (this.db.prepare("SELECT count(*) c FROM chunks").get() as { c: number }).c;
    return this.chunkCount;
  }

  totalFiles(): number {
    return (this.db.prepare("SELECT count(*) c FROM files").get() as { c: number }).c;
  }

  /**
   * Brings the index up to date with the working tree. Scan: list files, stat each, hash only those whose size or mtime moved. Work: for each file whose
   * HASH changed, delete its rows and insert the new ones. Deleted files lose their rows. A file whose content hash equals a vanished file's is counted
   * as a rename (its rows are still rewritten under the new path, because the path is part of the indexed text).
   */
  update(): UpdateStats {
    const t0 = performance.now();
    const known = new Map<string, { id: number; size: number; mtime: number; sha: string }>();
    for (const r of this.db.prepare("SELECT id, path, size, mtime, sha FROM files").all() as { id: number; path: string; size: number; mtime: number; sha: string }[]) known.set(r.path, r);

    const listed = listCandidateFiles(this.repoDir).filter(isIndexable);
    type Todo = { path: string; size: number; mtime: number; sha: string; text: string; prevId: number | null };
    const todo: Todo[] = [];
    const seen = new Set<string>();
    let unchanged = 0;
    let bytesRead = 0;
    const touch: { id: number; size: number; mtime: number }[] = [];
    for (const path of listed) {
      let st;
      try {
        st = statSync(`${this.repoDir}/${path}`);
      } catch {
        continue;
      }
      if (!st.isFile() || st.size > MAX_FILE_BYTES) continue;
      seen.add(path);
      const prev = known.get(path);
      if (prev !== undefined && prev.size === st.size && prev.mtime === st.mtimeMs) {
        unchanged++;
        continue;
      }
      const buf = readFileSync(`${this.repoDir}/${path}`);
      bytesRead += buf.length;
      if (buf.includes(0)) continue; // binary
      const sha = sha256(buf);
      if (prev !== undefined && prev.sha === sha) {
        touch.push({ id: prev.id, size: st.size, mtime: st.mtimeMs });
        unchanged++;
        continue;
      }
      todo.push({ path, size: st.size, mtime: st.mtimeMs, sha, text: buf.toString("utf8"), prevId: prev?.id ?? null });
    }
    const gone: { path: string; id: number; sha: string }[] = [];
    for (const [path, r] of known) if (!seen.has(path)) gone.push({ path, id: r.id, sha: r.sha });
    const scanMs = performance.now() - t0;

    const t1 = performance.now();
    const db = this.db;
    const delFts = db.prepare("DELETE FROM fts WHERE rowid IN (SELECT id FROM chunks WHERE file_id = ?)");
    const delChunks = db.prepare("DELETE FROM chunks WHERE file_id = ?");
    const delSyms = db.prepare("DELETE FROM symbols WHERE file_id = ?");
    const delFile = db.prepare("DELETE FROM files WHERE id = ?");
    const insFile = db.prepare("INSERT INTO files(path,size,mtime,sha,lines,nchunks) VALUES(?,?,?,?,?,?)");
    const insChunk = db.prepare('INSERT INTO chunks(file_id,start,"end",symbol,kind) VALUES(?,?,?,?,?)');
    const insFts = db.prepare("INSERT INTO fts(rowid, body, sym, path) VALUES(?,?,?,?)");
    const insSym = db.prepare('INSERT INTO symbols(name,lname,file_id,chunk_id,start,"end") VALUES(?,?,?,?,?,?)');
    const updTouch = db.prepare("UPDATE files SET size=?, mtime=? WHERE id=?");
    const goneShas = new Set(gone.map((g) => g.sha));
    let renamed = 0;
    let added = 0;
    let changed = 0;
    db.exec("BEGIN");
    try {
      for (const t of touch) updTouch.run(t.size, t.mtime, t.id);
      for (const g of gone) {
        delFts.run(g.id);
        delChunks.run(g.id);
        delSyms.run(g.id);
        delFile.run(g.id);
      }
      for (const t of todo) {
        if (t.prevId !== null) {
          delFts.run(t.prevId);
          delChunks.run(t.prevId);
          delSyms.run(t.prevId);
          delFile.run(t.prevId);
          changed++;
        } else if (goneShas.has(t.sha)) renamed++;
        else added++;
        const chunks = chunkFile(t.path, t.text);
        const lines = t.text.split("\n").length;
        const fileId = Number(insFile.run(t.path, t.size, t.mtime, t.sha, lines, chunks.length).lastInsertRowid);
        const pathToks = toks(t.path);
        for (const c of chunks) {
          const id = Number(insChunk.run(fileId, c.startLine, c.endLine, c.symbol, c.kind).lastInsertRowid);
          insFts.run(id, toks(c.text), c.symbol === null ? "" : toks(c.symbol), pathToks);
          if (c.symbol !== null && c.kind !== "window") insSym.run(c.symbol, c.symbol.toLowerCase(), fileId, id, c.startLine, c.endLine);
        }
      }
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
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
    const r = this.dfStmt().get(`"${term}"`, cap) as { c: number };
    return r.c;
  }
  private _df: ReturnType<DatabaseSync["prepare"]> | null = null;
  private dfStmt(): ReturnType<DatabaseSync["prepare"]> {
    return (this._df ??= this.db.prepare("SELECT count(*) AS c FROM (SELECT 1 FROM fts WHERE fts MATCH ? LIMIT ?)"));
  }

  chunkById(id: number): ChunkRow | undefined {
    return this.db.prepare('SELECT c.id, f.path, c.start, c."end" AS "end", c.symbol, c.kind FROM chunks c JOIN files f ON f.id=c.file_id WHERE c.id = ?').get(id) as ChunkRow | undefined;
  }

  fileByPath(path: string): { id: number; sha: string; lines: number } | undefined {
    return this.db.prepare("SELECT id, sha, lines FROM files WHERE path = ?").get(path) as { id: number; sha: string; lines: number } | undefined;
  }
}
