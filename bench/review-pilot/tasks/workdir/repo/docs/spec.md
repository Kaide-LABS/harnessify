# Phase 1: temporary working folder

Module `src/workdir.js` exports `withTempDir(fn, options)` and `listFiles(dir)`.

## Acceptance criteria

1. `withTempDir(fn)` creates a new empty folder under the system temp folder, calls `fn(dir)` with its absolute path, and resolves to what `fn` resolves to.
2. The folder is removed after `fn` finishes, both when it resolves and when it rejects (or throws).
3. When `fn` fails, `withTempDir` rejects with that same error.
4. A failure while removing the folder is ignored (best effort). It never replaces `fn`'s result and never replaces `fn`'s error.
5. `options.prefix` (default `"work-"`) is the start of the folder's name. `options.remove` (default `fs.rm` with `{ recursive: true, force: true }`) is the function used to remove the folder, so callers and tests can replace it. It is called with the folder path.
6. `listFiles(dir)` returns the names of the entries in `dir`, sorted.
