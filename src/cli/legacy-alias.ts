// The deprecated `multi-loopr` binary. `package.json` `bin` points `multi-loopr` here and `osa` at
// `main.ts`; this entry prints exactly one notice line (stderr -- stdout stays machine-clean, which
// matters for `mcp`'s stdio protocol) and forwards the untouched argv to the real `main`.

import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { LEGACY_CLI_NOTICE } from "../domain/brand.ts";
import { main } from "./main.ts";

/** Prints the deprecation notice via `writeNotice`, then forwards `argv` to `main`. Returns main's exit code. */
export async function runLegacyAlias(
  argv: readonly string[],
  writeNotice: (text: string) => void = (text) => {
    process.stderr.write(text);
  },
): Promise<number> {
  writeNotice(LEGACY_CLI_NOTICE);
  return main(argv);
}

const isAliasEntry = process.argv[1] !== undefined && fileURLToPath(import.meta.url) === resolve(process.argv[1]);
if (isAliasEntry) {
  runLegacyAlias(process.argv).then((code) => {
    process.exitCode = code;
  });
}
