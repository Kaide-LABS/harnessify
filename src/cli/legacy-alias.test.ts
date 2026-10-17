import { test } from "node:test";
import assert from "node:assert/strict";
import { LEGACY_CLI_NOTICE } from "../domain/brand.ts";
import { runLegacyAlias } from "./legacy-alias.ts";
import pkg from "../../package.json" with { type: "json" };

test("multi-loopr alias prints exactly one deprecation notice line, then forwards argv to main", async () => {
  const notices: string[] = [];
  const written: string[] = [];
  const realWrite = process.stdout.write.bind(process.stdout);
  process.stdout.write = ((chunk: string | Uint8Array): boolean => {
    written.push(String(chunk));
    return true;
  }) as typeof process.stdout.write;
  let code: number;
  try {
    code = await runLegacyAlias(["node", "multi-loopr", "--version"], (t) => notices.push(t));
  } finally {
    process.stdout.write = realWrite;
  }
  assert.equal(code, 0);
  assert.deepEqual(notices, [LEGACY_CLI_NOTICE]);
  assert.equal(LEGACY_CLI_NOTICE.trim().split("\n").length, 1);
  assert.match(LEGACY_CLI_NOTICE, /deprecated/);
  assert.equal(written.join(""), `${pkg.version}\n`, "the forwarded command ran and printed the version on stdout");
});

test("package.json exposes both binaries: osa -> main, multi-loopr -> legacy alias", () => {
  assert.equal(pkg.bin.osa, "dist/cli/main.js");
  assert.equal(pkg.bin["multi-loopr"], "dist/cli/legacy-alias.js");
});
