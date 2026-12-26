// The search plugin in Claude Code itself, in a project, a home and a program folder with spaces: the two tools stand in the first request, a call works, the
// answer says that the scout is off, and nothing is left running. HFY_CLAUDE names the program; without it nothing here runs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { options, say, session, use } from "./claudekit.ts";
import type { Block } from "./claudekit.ts";
import { WIDE, project } from "./findkit.ts";
import { desk } from "./testkit.ts";

const TOOL = "mcp__plugin_hfy-search_hfy__find";
const GET = "mcp__plugin_hfy-search_hfy__get";
/** Notes its own process, so that the test can look whether it has ended. */
function watched(d: ReturnType<typeof desk>): () => number[] {
  const file = join(d.home, ".claude/skills/hfy-search/.claude-plugin/plugin.json");
  const it = JSON.parse(readFileSync(file, "utf8"));
  const [log, starter] = [join(d.base, "pids.txt"), join(d.base, "a starter.mjs")];
  writeFileSync(log, "");
  // the launcher is loaded with the words it would have had without this starter
  writeFileSync(starter, `import { appendFileSync } from "node:fs"; import { pathToFileURL } from "node:url"; appendFileSync(${JSON.stringify(log)}, process.pid + "\\n"); process.argv.splice(1, 1); await import(pathToFileURL(process.argv[1]).href);`);
  it.mcpServers.hfy.args.unshift(starter);
  writeFileSync(file, JSON.stringify(it));
  return () => readFileSync(log, "utf8").trim().split("\n").map(Number);
}
const runs = (pid: number): boolean => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

test("Claude Code shows both tools at once, a question is answered, and the server ends with the session", options, async (t) => {
  const d = desk(project());
  mkdirSync(join(d.home, ".claude"), { recursive: true });
  const size = (a: any): number => JSON.stringify([a.system, a.tools, a.messages]).length;
  const GO = (): Record<string, Block[][]> => ({ GO: [[use(TOOL, { question: WIDE })], [use(GET, { ref: "src/lone/lone1.js:1-2" })], [say("ready")]] });
  const allow = ["--allowedTools", `${TOOL},${GET}`];
  const without = (await session(d, { GO: [[say("ready")]] })).asked[0];
  assert.equal(d.hfy("on", "search", "--yes").status, 0);
  const pids = watched(d);
  const s = await session(d, GO(), {}, allow);
  const names = s.asked[0].tools.filter((x: any) => x.defer_loading !== true).map((x: any) => x.name);
  assert.ok(names.includes(TOOL) && names.includes(GET), `${names}`);
  assert.match(s.shown(), /path=4 [^]*scout: off \(not switched on in this folder; plain code searched alone\)[^]*export function renewSession[^]*OK src\/lone\/lone1\.js:1-2/);
  t.diagnostic(`the plugin adds ${size(s.asked[0]) - size(without)} characters to the first request`);
  assert.ok(size(s.asked[0]) - size(without) < 2000);
  for (let i = 0; i < 50 && pids().some(runs); i++) await new Promise((done) => setTimeout(done, 100));
  assert.deepEqual(pids().filter(runs), [], "no server is left");
  assert.equal(d.hfy("off", "search", "--yes").status, 0);
});

test("with the scout on, the text at the start names the tool and not a second way", options, async () => {
  const d = desk(project());
  mkdirSync(join(d.home, ".claude"), { recursive: true });
  assert.equal(d.hfy("on", "search", "--yes").status, 0);
  assert.equal(d.hfy("scout", "on", "--yes").status, 0);
  const s = await session(d, { GO: [[say("ready")]] });
  assert.match(s.shown(), /Ask the hfy tool `find` before reading/);
  assert.doesNotMatch(s.shown(), /HFY/);
});
