import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { repoArg, load, runChecks } from "../_kit.mjs";

const repo = repoArg();
const { ConfigError, DEFAULTS, parseConfig, loadConfig } = await load(repo, "src/config.js");
const dir = await mkdtemp(join(tmpdir(), "cfgchk-"));

await runChecks([
  ["AC1 overlay", () => assert.deepEqual(parseConfig('{"port": 1}'), { port: 1, host: "localhost", debug: false })],
  ["AC2 bad JSON", () => assert.throws(() => parseConfig("{"), ConfigError)],
  ["AC3 unknown key", () => assert.throws(() => parseConfig('{"x":1}'), /x/)],
  ["AC4 port range", () => {
    assert.equal(parseConfig('{"port": 65535}').port, 65535);
    assert.throws(() => parseConfig('{"port": 65536}'), ConfigError);
  }],
  ["AC6 missing file gives defaults", async () => assert.deepEqual(await loadConfig(join(dir, "nope.json")), { ...DEFAULTS })],
  ["AC5 file is read", async () => {
    await writeFile(join(dir, "a.json"), '{"port": 4000}');
    assert.equal((await loadConfig(join(dir, "a.json"))).port, 4000);
  }],
  ["AC5/AC2 malformed file is refused, not defaulted", async () => {
    await writeFile(join(dir, "bad.json"), "{ not json");
    await assert.rejects(() => loadConfig(join(dir, "bad.json")), ConfigError);
  }],
  ["AC7 a directory is a read failure with cause", async () => {
    await assert.rejects(() => loadConfig(dir), (err) => err instanceof ConfigError && err.cause instanceof Error);
  }],
  ["AC8 defaults untouched", () => assert.deepEqual({ ...DEFAULTS }, { port: 3000, host: "localhost", debug: false })],
]).finally(() => rm(dir, { recursive: true, force: true }));
