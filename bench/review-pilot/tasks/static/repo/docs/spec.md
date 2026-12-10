# Phase 1: public file access

Module `src/public-files.js` exports `PathError`, `resolveInside(root, requestPath)` and `readPublic(root, requestPath)`.
Module `src/mime.js` exports `contentType(path)`.

## Acceptance criteria

1. `resolveInside(root, requestPath)` returns the absolute path of the file that `requestPath` names inside `root`.
2. A request path with `..` segments is allowed only when the result is still strictly inside `root` (`a/../b.txt` is fine).
3. Any request path that resolves to `root` itself, or to anywhere outside `root`, throws a `PathError`. This includes absolute request paths and a sibling folder whose name starts with the root's name (root `/srv/pub` and request `../pub-private/x`).
4. A request path that is not a string, is empty, or contains a NUL character throws a `PathError`.
5. `readPublic(root, requestPath)` returns the file's contents as UTF-8 text, after the checks above.
6. `contentType(path)` returns `text/html` for `.html`, `text/css` for `.css`, `application/json` for `.json`, `text/plain` for `.txt`, and `application/octet-stream` for anything else. The extension is compared case-insensitively.
