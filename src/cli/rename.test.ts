// Rename guards: no "One-Shot Anything" in what people read, both bin names point at one file, MCP tool names unchanged.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { CLI_NAME, CONFIG_FILE_NAME, MCP_SERVER_NAME, PREFERRED_CLI_NAME, PRODUCT_NAME } from "../domain/brand.ts";
import { buildMcpServer } from "../mcp/server.ts";

const MAIN = join(import.meta.dirname, "main.ts");
const ROOT = join(import.meta.dirname, "..", "..");
const OLD_NAME = "One-Shot Anything";

function run(...args: string[]): string {
  const r = spawnSync(process.execPath, [MAIN, ...args], { encoding: "utf8", env: { ...process.env, NODE_NO_WARNINGS: "1" }, timeout: 60_000 });
  return `${r.stdout}\n${r.stderr}`;
}

interface Pkg { name: string; description: string; bin: Record<string, string> }
const readPkg = async (): Promise<Pkg> => JSON.parse(await readFile(join(ROOT, "package.json"), "utf8")) as Pkg;

test("the help text and doctor output never say \"One-Shot Anything\"", () => {
  for (const args of [["--help"], ["-h"], ["doctor", "--boundary"]]) {
    const out = run(...args);
    assert.ok(out.trim().length > 0, `no output for ${args.join(" ")}`);
    assert.equal(out.includes(OLD_NAME), false, `"${OLD_NAME}" found in output of: ${args.join(" ")}`);
  }
});

test("the help text shows the harnessify command and says once that osa still works", () => {
  const out = run("--help");
  assert.match(out, /^Usage: harnessify <command>/);
  assert.equal(out.split("`osa` still works").length - 1, 1);
  assert.equal(/^\s+osa [a-z"]/m.test(out), false, "an example still starts with the old command");
});

test("names the product Harnessify, and keeps the old CLI, MCP server and config names", async () => {
  assert.equal(PRODUCT_NAME, "Harnessify");
  assert.equal(PREFERRED_CLI_NAME, "harnessify");
  assert.deepEqual([CLI_NAME, MCP_SERVER_NAME, CONFIG_FILE_NAME], ["osa", "osa", "osa.config.json"]);
  const pkg = await readPkg();
  assert.equal(pkg.name, "@kaide-labs/harnessify");
  assert.equal(pkg.description.includes(OLD_NAME), false);
});

test("package.json has both bin entries, pointing at the same file", async () => {
  const { bin } = await readPkg();
  assert.ok(bin["osa"] !== undefined && bin["harnessify"] !== undefined);
  assert.equal(bin["osa"], bin["harnessify"]);
});

test("MCP tool names are unchanged", () => {
  const server = buildMcpServer() as unknown as { _registeredTools: Record<string, { description?: string }> };
  const tools = server._registeredTools;
  assert.deepStrictEqual(Object.keys(tools).sort(), [
    "code_search", "doctor", "drive", "evidence", "memory_append", "memory_read", "memory_save", "memory_search",
    "osa_build", "osa_cancel", "osa_plan", "osa_spec", "osa_status", "run",
  ]);
  for (const [name, t] of Object.entries(tools)) assert.equal((t.description ?? "").includes(OLD_NAME), false, `${name} description`);
});
