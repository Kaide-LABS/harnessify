import { test } from "node:test";
import assert from "node:assert/strict";
import { join, win32 } from "node:path";
import { resolveKiroCliPath } from "./kiro-cli-path.ts";

const LOCAL = "C:\\Users\\hp\\AppData\\Local";
const INSTALLED = win32.join(LOCAL, "Kiro-Cli", "kiro-cli.exe");

test("KIRO_CLI_PATH overrides everything and is used exactly as given", () => {
  assert.equal(resolveKiroCliPath({ KIRO_CLI_PATH: "D:\\tools\\kiro.exe", PATH: "/usr/bin", LOCALAPPDATA: LOCAL }, () => true), "D:\\tools\\kiro.exe");
});

test("a blank KIRO_CLI_PATH is ignored", () => {
  assert.equal(resolveKiroCliPath({ KIRO_CLI_PATH: "   ", PATH: "" }, () => false), "kiro-cli");
});

test("kiro-cli on PATH is used by its plain name, so the OS resolves it the same way as any command", () => {
  const dir = join("opt", "kiro", "bin");
  assert.equal(resolveKiroCliPath({ PATH: dir }, (p) => p === join(dir, "kiro-cli")), "kiro-cli");
});

test("without it on PATH, the Windows install folder under LOCALAPPDATA is used", () => {
  assert.equal(resolveKiroCliPath({ PATH: "", LOCALAPPDATA: LOCAL }, (p) => p === INSTALLED), INSTALLED);
});

test("when nothing is found the plain name is returned, so a spawn fails as a missing CLI rather than running a guess", () => {
  assert.equal(resolveKiroCliPath({ PATH: join("nowhere"), LOCALAPPDATA: LOCAL }, () => false), "kiro-cli");
  assert.equal(resolveKiroCliPath({}, () => false), "kiro-cli");
});
