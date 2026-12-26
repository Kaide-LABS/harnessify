// After an update the recorder of an earlier version still runs in Claude Code and stores words, until something of ours runs. `hfy`, which Claude Code itself starts as a server, and the scout's hook end it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Desk, print, put } from "./testkit.ts";

const bin = (name: string): string => fileURLToPath(new URL(`../../../bin/${name}`, import.meta.url));
const run = (d: Desk, name: string, args: string[], input = "") => spawnSync(process.execPath, ["--no-warnings", bin(name), ...args], { env: { ...d.env, HOME: d.home, USERPROFILE: d.home, XDG_STATE_HOME: join(d.home, "state"), XDG_CONFIG_HOME: join(d.home, "config") }, cwd: d.project, encoding: "utf8", input });
function earlier(): Desk {
  const d = new Desk();
  d.ok("on", "hooks");
  writeFileSync(join(d.store, "config.json"), JSON.stringify({ ...d.config(), v: 1 }));
  put(d.folder, { "events.jsonl": '{"v":1,"id":"sig_1","text":"PLANTED"}\n', "git-waiting.json": '[{"path":"/PLANTED/a.ts"}]' });
  return d;
}
const mcp = `${JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "1" } } })}\n`;

for (const [name, args, input, says] of [["hfy.mjs", ["features"], "", true], ["hfy.mjs", ["mcp"], mcp, true], ["scout-hook.mjs", [], JSON.stringify({ hook_event_name: "SessionStart", session_id: "s" }), false]] as const)
  test(`${name} ${args.join(" ")} stops the earlier recorder, once, and touches no record`, () => {
    const d = earlier();
    const words = readFileSync(join(d.folder, "events.jsonl"), "utf8");
    const r = run(d, name, [...args], input);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(d.config().v, 2, "which the earlier program does not take");
    assert.ok(!existsSync(join(d.folder, "git-waiting.json")));
    assert.equal(readFileSync(join(d.folder, "events.jsonl"), "utf8"), words);
    assert.equal(/recorder of `adapt`[^]*is stopped/.test(r.stderr), says);
    assert.ok(!`${r.stdout}${r.stderr}`.includes("PLANTED") && !r.stdout.includes("is stopped"));
    const before = print(join(d.home, "adapt"));
    assert.doesNotMatch(run(d, name, [...args], input).stderr, /is stopped/);
    assert.deepEqual(print(join(d.home, "adapt")), before);
    // and the next `adapt` command still says that words are there
    assert.match(d.adapt(["status"]).err, /still hold words that you typed/);
  });

test("nothing of `adapt`, or settings that are damaged: `hfy` does as always, and makes no folder", () => {
  const d = new Desk();
  assert.equal(run(d, "hfy.mjs", ["features"]).status, 0);
  assert.equal(existsSync(join(d.home, "adapt")), false);
  put(d.store, { "config.json": "{ half" });
  const r = run(d, "hfy.mjs", ["features"]);
  assert.deepEqual([r.status, r.stderr], [0, ""]);
  assert.equal(readFileSync(join(d.store, "config.json"), "utf8"), "{ half");
});
