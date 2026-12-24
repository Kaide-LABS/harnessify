# Harnessify

Cut the tokens an AI coding agent spends reading, without making its answers worse.

A cheap model does the reading and searching. Plain code fetches the exact text and checks it. The strong model gets short pointers plus real evidence. Works with any provider, as a command line tool and an MCP server.

**Status: planning.** Nothing is built here yet. See [PLAN.md](PLAN.md). The first job is to measure whether the saving is real.

The full spec / swarm / review stack that used to be called Harnessify now lives in [Kaide-LABS/kstack](https://github.com/Kaide-LABS/kstack).

Apache-2.0.

## Stage 1a: index v2, pack, fetch (this branch: `feat/index-v2`)

Deterministic code only. No model calls, no paid dependencies. Node 22.18+ (`node:sqlite` with FTS5). Run the TypeScript files directly, no build step.

```
hfy index                     # full build (also what `update` does on an empty index)
hfy update                    # only changed, new, deleted and renamed files are touched
hfy pack "where do we hash the PRD" --budget 8000 [--no-grep] [--json]
hfy fetch E3                  # exact current lines of evidence E3 from the latest pack
hfy fetch src/osa/lock.ts:75-87
hfy stats
```

Index lives in `<repo>/.hfy/index.db` (override with `HFY_DB`). Tests: `npm test`. CI runs them on every push.

### What it is

- **Inverted index with BM25**: SQLite FTS5 (contentless, with per-row delete). Three columns: chunk text, symbol name, path. Text is split into sub-words and light-stemmed by KStack's tokenizer, so `parseArgs` and "parse args" meet. Terms are real strings, not hash buckets.
- **Exact symbol table**: name to definitions, a b-tree index on the lower-cased name. (A hash map would have to be rebuilt by reading every symbol at start-up. A b-tree persists and is edited per file. Lookup is O(log S) instead of O(1).)
- **Top-k**: FTS5 `ORDER BY bm25() LIMIT k` keeps a bounded sorter. The fused candidate set is at most channels x k rows, so the final sort does not grow with the repo.
- **Per-file segments**: every file owns its rows. An update deletes and re-inserts only files whose content hash changed. Change detection is size + mtime first, SHA-256 only if those moved.
- **Channels, fused by reciprocal rank**: BM25 on text, BM25 on symbol names, exact symbol table, a within-file channel (other relevant chunks of the best files), low-weight concept expansion, and optionally `git grep` for literal text.
- **Pack**: live lines read from disk at pack time (nothing stored), ids `E1..`, path, line range, file hash, hash of the range text, sorted by path then line (never by score), inside the token budget (chars/4), a "searched but not found" list, a NO STRONG MATCH flag, and a marker where the guard replaced instruction-like lines (replaced in place, so line numbers stay true).
- **Fetch**: OK, MOVED (same text now at other lines, or in a renamed file) or STALE (text changed or gone; nothing is served). The pointer stores the hash of the range text and cheap per-line hashes to find the text again, never the text itself.

### Complexity

Let L = lines, F = files, C = chunks (about L/12), P = postings, T = query terms (at most 12 used).

| | time | notes |
|---|---|---|
| full build | O(L) tokenise and chunk, plus O(P log P) inside FTS5 segment merges | measured log-log slope of build time vs lines: 0.997 (27k to 6.1M lines) |
| update | scan O(F) (list + one stat per file) plus work O(changed bytes x log C) | scan is the only part that grows with the repo; work does not (see results) |
| query, BM25 channels | O(T log C) to size the terms, then at most T x 3000 postings, then O(k log k) | terms found in 3000+ chunks (or over 30% of all chunks) are skipped unless every term is that common. Then the two rarest are used and the cost is linear in those two lists |
| query, symbol channel | O(log S) per identifier | |
| query, grep channel | O(repository bytes) | a literal scan. Optional (`--no-grep`). It is the only linear part |
| pack | O(selected files) to read live lines | at most 10 ranges |
| fetch | O(range) to check, O(file lines) to re-locate | |

Details, tables and what failed: `docs/results/PHASE1A_RESULTS.md`.
