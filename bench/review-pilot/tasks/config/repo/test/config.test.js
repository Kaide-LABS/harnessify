import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ConfigError, DEFAULTS, parseConfig, loadConfig } from "../src/config.js";

test("parseConfig overlays values on the defaults", () => {
  assert.deepEqual(parseConfig('{"port": 8080}'), { port: 8080, host: "localhost", debug: false });
  assert.deepEqual(parseConfig("{}"), { ...DEFAULTS });
});

test("parseConfig rejects bad JSON and non-objects", () => {
  assert.throws(() => parseConfig("{nope"), ConfigError);
  assert.throws(() => parseConfig("[1,2]"), ConfigError);
  assert.throws(() => parseConfig("null"), ConfigError);
  assert.throws(() => parseConfig("7"), ConfigError);
});

test("parseConfig rejects unknown keys and bad values", () => {
  assert.throws(() => parseConfig('{"colour": "red"}'), /colour/);
  assert.throws(() => parseConfig('{"port": 0}'), /port/);
  assert.throws(() => parseConfig('{"port": 70000}'), /port/);
  assert.throws(() => parseConfig('{"port": 80.5}'), /port/);
  assert.throws(() => parseConfig('{"host": ""}'), /host/);
  assert.throws(() => parseConfig('{"debug": "yes"}'), /debug/);
});

test("loadConfig reads a file", async () => {
  const dir = await mkdtemp(join(tmpdir(), "cfg-"));
  try {
    const file = join(dir, "app.json");
    await writeFile(file, '{"host": "0.0.0.0", "debug": true}');
    assert.deepEqual(await loadConfig(file), { port: 3000, host: "0.0.0.0", debug: true });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("loadConfig returns the defaults when the file is missing", async () => {
  const dir = await mkdtemp(join(tmpdir(), "cfg-"));
  try {
    const result = await loadConfig(join(dir, "missing.json"));
    assert.deepEqual(result, { ...DEFAULTS });
    assert.notEqual(result, DEFAULTS);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
