// Kiro CLI's personal files and folder config. Every home directory here is a temporary folder, never the real one. Names only are ever read.

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { kiroMcpWarning, kiroPersonalConfigFiles, kiroPersonalConfigWarning, kiroProjectMcpFile, kiroRunWarnings } from "./provider-isolation.ts";

async function tempDir(label: string): Promise<string> {
  return mkdtemp(join(tmpdir(), `osa-kiro-${label}-`));
}

test("kiroPersonalConfigFiles reports the names of files under ~/.kiro/steering and ~/.kiro/agents, never their contents", async () => {
  const home = await tempDir("home");
  await mkdir(join(home, ".kiro", "steering"), { recursive: true });
  await mkdir(join(home, ".kiro", "agents", "team"), { recursive: true });
  await mkdir(join(home, ".kiro", "settings"), { recursive: true });
  await writeFile(join(home, ".kiro", "steering", "style.md"), "SECRET-STEERING-TEXT", "utf8");
  await writeFile(join(home, ".kiro", "agents", "team", "reviewer.json"), "SECRET-AGENT-TEXT", "utf8");
  await writeFile(join(home, ".kiro", "settings", "cli.json"), "SECRET-SETTINGS", "utf8");
  const names = await kiroPersonalConfigFiles(home);
  assert.deepStrictEqual(names, ["agents/team/reviewer.json", "steering/style.md"], "settings are not part of this check");
  assert.ok(!JSON.stringify(names).includes("SECRET"));
  await rm(home, { recursive: true, force: true });
});

test("kiroPersonalConfigFiles: a home with no Kiro folders, or empty ones, reports nothing", async () => {
  const home = await tempDir("empty-home");
  assert.deepStrictEqual(await kiroPersonalConfigFiles(home), []);
  await mkdir(join(home, ".kiro", "steering"), { recursive: true });
  assert.deepStrictEqual(await kiroPersonalConfigFiles(home), [], "an empty folder holds no file");
  assert.deepStrictEqual(await kiroPersonalConfigFiles(join(home, "does-not-exist")), []);
  await rm(home, { recursive: true, force: true });
});

test("kiroPersonalConfigWarning: one sentence naming the files under ~/.kiro, or nothing when there are none", () => {
  assert.equal(kiroPersonalConfigWarning([]), null);
  const warning = kiroPersonalConfigWarning(["steering/style.md", "agents/reviewer.json"]);
  assert.ok(warning !== null);
  assert.match(warning, /~\/\.kiro\/steering\/style\.md/);
  assert.match(warning, /~\/\.kiro\/agents\/reviewer\.json/);
  assert.match(warning, /may load/, "not verified whether Kiro loads the steering folder, so the sentence says may");
});

test("kiroProjectMcpFile finds .kiro/settings/mcp.json in the project folder; kiroMcpWarning says Kiro will start those servers", async () => {
  const folder = await tempDir("project");
  assert.equal(kiroProjectMcpFile(folder), null);
  await mkdir(join(folder, ".kiro", "settings"), { recursive: true });
  await writeFile(join(folder, ".kiro", "settings", "mcp.json"), "{\"mcpServers\":{}}", "utf8");
  const found = kiroProjectMcpFile(folder);
  assert.equal(found, join(folder, ".kiro", "settings", "mcp.json"));
  const warning = kiroMcpWarning(found);
  assert.ok(warning !== null);
  assert.match(warning, /starts the MCP servers listed there/);
  assert.match(warning, /programs/, "the servers are programs");
  assert.equal(kiroMcpWarning(null), null);
  await rm(folder, { recursive: true, force: true });
});

test("kiroRunWarnings: nothing unless kiro-cli is one of the providers; then both checks, with names and paths only", async () => {
  const home = await tempDir("run-home");
  const folder = await tempDir("run-project");
  await mkdir(join(home, ".kiro", "steering"), { recursive: true });
  await writeFile(join(home, ".kiro", "steering", "style.md"), "x", "utf8");
  await mkdir(join(folder, ".kiro", "settings"), { recursive: true });
  await writeFile(join(folder, ".kiro", "settings", "mcp.json"), "{}", "utf8");
  assert.deepStrictEqual(await kiroRunWarnings(["claude-code", "codex-cli"], folder, home), [], "no Kiro, no Kiro warnings");
  const warnings = await kiroRunWarnings(["claude-code", "kiro-cli"], folder, home);
  assert.equal(warnings.length, 2);
  assert.ok(warnings.some((w) => /~\/\.kiro\/steering\/style\.md/.test(w)));
  assert.ok(warnings.some((w) => /MCP servers/.test(w)));
  await rm(home, { recursive: true, force: true });
  await rm(folder, { recursive: true, force: true });
});
