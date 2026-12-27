// Lean in Claude Code itself: the real program in an empty home, without a sign-in and without a way out; the model is a listener on this computer.
// HFY_CLAUDE names the program; without it nothing here runs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { options, say, session, use } from "../scout/claudekit.ts";
import { desk } from "../scout/testkit.ts";
import { HELD, LEAN, note, sentence } from "./list.mjs";
import { good } from "./testkit.ts";
import type { Desk } from "./testkit.ts";

/** The first request that offers tools: their names, and the size of all that is sent, in characters. */
async function first(d: Desk, env: NodeJS.ProcessEnv = {}, more: readonly string[] = []) {
  const s = await session(d, { GO: [[say("done")]] }, { CLAUDE_CONFIG_DIR: d.env.CLAUDE_CONFIG_DIR, ...env }, more);
  const a = s.asked.find((x) => (x.tools ?? []).length > 0);
  return { tools: a.tools.map((t: any) => t.name) as string[], size: JSON.stringify([a.system, a.tools, a.messages]).length, text: s.shown() };
}

test("Claude Code leaves the tools out of what it sends, says our note to the model, and off brings them back", options, async (t) => {
  const d = desk();
  const plain = await first(d);
  assert.ok(plain.tools.includes("Workflow") && plain.tools.includes("ScheduleWakeup"), `${plain.tools}`);
  for (const h of HELD) assert.ok(!plain.tools.includes(h), `${h} is sent in full: it no longer belongs to HELD`);
  good(d.hfy("on", "lean", "--yes"));
  const lean = await first(d);
  assert.deepEqual(lean.tools, plain.tools.filter((x) => !LEAN.includes(x)));
  assert.ok(lean.tools.includes("ToolSearch") && lean.tools.includes("Agent"));
  assert.ok(lean.text.includes(note(LEAN.filter((x) => !HELD.includes(x)))));
  t.diagnostic(`characters of the first request: ${plain.size} without lean, ${lean.size} with it`);
  assert.ok(plain.size - lean.size > 10_000, `${plain.size} ${lean.size}`);
  good(d.hfy("lean", "allow", "Workflow"));
  assert.ok((await first(d)).tools.includes("Workflow"));
  good(d.hfy("off", "lean", "--yes"));
  assert.deepEqual((await first(d)).tools, plain.tools);
});

test("with its tool search off all 13 go; Claude's sentence lands in the records, and status counts it", options, async (t) => {
  const d = desk();
  const off = { ENABLE_TOOL_SEARCH: "false" };
  d.env.ENABLE_TOOL_SEARCH = "false";
  const plain = await first(d, off);
  good(d.hfy("on", "lean", "--yes"));
  const lean = await first(d, off);
  assert.deepEqual(lean.tools, plain.tools.filter((x) => !LEAN.includes(x)));
  t.diagnostic(`characters of the first request, tool search off: ${plain.size} without lean, ${lean.size} with it`);
  await session(d, { GO: [[use("Read", { file_path: `${d.dir}/a.js` })], [say(`No. ${sentence("Workflow")}`)]] }, { CLAUDE_CONFIG_DIR: d.env.CLAUDE_CONFIG_DIR, ...off }, []);
  const said = good(d.hfy("lean", "status"));
  assert.match(said, /Workflow was missed once/);
  assert.match(said, /\d+ tokens without lean \(1 session\), \d+ tokens with lean \(2 sessions\)/);
  assert.doesNotMatch(said, /WARNING/);
});
