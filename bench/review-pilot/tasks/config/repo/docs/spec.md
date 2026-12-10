# Phase 1: config loader

Module `src/config.js` exports `ConfigError`, `DEFAULTS`, `parseConfig(text)` and `loadConfig(path)`.
`DEFAULTS` is `{ port: 3000, host: "localhost", debug: false }`.

## Acceptance criteria

1. `parseConfig(text)` parses JSON text and returns the defaults overlaid with the file's values.
2. Text that is not valid JSON, or valid JSON that is not an object, makes `parseConfig` throw a `ConfigError`.
3. An unknown key makes `parseConfig` throw a `ConfigError` whose message names the key.
4. `port` must be an integer from 1 to 65535, `host` a non-empty string, `debug` a boolean; anything else throws a `ConfigError` naming the field.
5. `loadConfig(path)` reads the file and returns `parseConfig` of its contents.
6. When the file does not exist, `loadConfig` resolves to a copy of `DEFAULTS`.
7. Any other failure to read the file (for example the path is a directory, or permission is denied) makes `loadConfig` reject with a `ConfigError` whose `cause` is the original error.
8. `loadConfig` never modifies `DEFAULTS`.
