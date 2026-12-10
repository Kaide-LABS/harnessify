# Phase 1: tagged logger

Module `src/logger.js` exports `createLogger(options)` and `LEVELS`. `LEVELS` is `["debug", "info", "warn", "error"]`, lowest first.
`options` is optional: `{ level, tags }`. The default level is `"info"` and the default tags are none.

## Acceptance criteria

1. `createLogger()` returns a logger with `log(level, message)`, `withTag(tag)`, `lines()` and `options`.
2. `log` stores a line `[LEVEL] message`, or `[LEVEL] [tag1,tag2] message` when the logger has tags. `LEVEL` is the level in upper case.
3. `log` drops a message whose level is lower than the logger's level, and throws a `RangeError` for a level that is not in `LEVELS`.
4. `withTag(tag)` adds a tag to this logger and returns the same logger, so calls can be chained. Tags keep the order they were added in.
5. Every logger is independent: tags, level and stored lines of one logger never show up in another logger, including loggers created later.
6. `createLogger` never modifies the `options` object (or its `tags` array) it is given.
7. `lines()` returns a copy; changing the returned array does not change the logger.
