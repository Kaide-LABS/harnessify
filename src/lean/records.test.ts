// What `status` and the keep rules read from made-up session records.
import { test } from "node:test";
import assert from "node:assert/strict";
import { appendFileSync, utimesSync } from "node:fs";
import { join } from "node:path";
import { desk } from "../scout/testkit.ts";
import { note, sentence } from "./list.mjs";
import { ago, call, good, said, session, settings } from "./testkit.ts";
import type { Desk } from "./testkit.ts";

const status = (d: Desk): string => good(d.hfy("lean", "status"));
const off = (d: Desk): string => /go off for Claude in .*: (.*)\.$/m.exec(d.hfy("on", "lean").stdout)?.[1] ?? "";

test("status counts the sentence in Claude's own answers, once each, and offers a tool back after two", () => {
  const d = desk();
  assert.match(status(d), /Lean is off[^]*never said that it missed a tool/);
  good(d.hfy("on", "lean", "--yes"));
  session(d, "p/one", [
    said(`I can not do that. ${sentence("Workflow")}`, "m1"),
    said(sentence("ScheduleWakeup"), "m2"),
    said(sentence("Workflow"), "old", 40),
    { type: "user", timestamp: ago(1), message: { content: sentence("Workflow") } }, // the person quotes it
    { type: "attachment", timestamp: ago(1), attachment: { content: note(["Workflow"]) } },
    said(note(["Workflow"]), "m3"), // Claude repeats the rule, with no tool in it
    said(sentence("Bash"), "m4"),
    `{"type":"assistant","message":{"content":[{"type":"text","text":"${sentence("Workflow")}`, // half a line
  ], "");
  session(d, "p/one-resumed", [said(sentence("Workflow"), "m1")]);
  assert.match(status(d), /Workflow was missed once\.\n/);
  session(d, "q/two", [said(sentence("Workflow"), "m9")]);
  const out = status(d);
  assert.match(out, /Workflow was missed 2 times\. To have it back here: hfy lean allow Workflow\n/);
  assert.match(out, /ScheduleWakeup was missed once\.\n/);
  assert.doesNotMatch(out, /Bash/);
  good(d.hfy("lean", "allow", "Workflow"));
  const after = status(d);
  assert.match(after, /You allowed: Workflow\./);
  assert.match(after, /Workflow was missed 2 times\.\n/, "not offered again");
});

test("status shows the first request of sessions in this folder, with and without lean", () => {
  const d = desk();
  const first = (n: number, lean: boolean, cwd = d.dir): object[] => [
    ...(lean ? [{ type: "attachment", cwd, timestamp: ago(1), attachment: { type: "hook_success", hookEvent: "SessionStart", content: note(["Workflow"]) } }] : []),
    { type: "user", cwd, timestamp: ago(1), message: { content: "x" } },
    { type: "assistant", cwd, timestamp: ago(1), message: { id: "a", model: "<synthetic>", content: [], usage: { input_tokens: 0 } } },
    { type: "assistant", cwd, timestamp: ago(1), message: { id: "b", content: [], usage: { input_tokens: 4, cache_creation_input_tokens: n - 1004, cache_read_input_tokens: 1000 } } },
    { type: "assistant", cwd, timestamp: ago(1), message: { id: "c", content: [], usage: { input_tokens: 999_999 } } },
  ];
  assert.match(status(d), /no session yet/);
  for (const [i, n] of [19_000, 19_300, 30_000].entries()) session(d, `p/plain${i}`, first(n, false));
  assert.match(status(d), /19,300 tokens without lean \(3 sessions\); to compare/);
  session(d, "p/lean", first(14_400, true));
  session(d, "q/other", first(77_000, true, join(d.base, "elsewhere")));
  session(d, "p/one/subagents/agent-1", first(66_000, false));
  assert.match(status(d), /19,300 tokens without lean \(3 sessions\), 14,400 tokens with lean \(1 session\)/);
});

test("a call counts only as a real call of the last 30 days, also of a helper, also in a very long line", () => {
  const d = desk();
  assert.equal(off(d), "PushNotification, ReportFindings, ScheduleWakeup, Workflow");
  const text = 'he said {"type":"tool_use","name":"Workflow"}';
  session(d, "p/one", [said(text, "m1"), { type: "user", timestamp: ago(1), message: { content: [{ type: "tool_use", name: "Workflow" }] } }, "not json", call("ReportFindings", 31)]);
  assert.equal(off(d), "PushNotification, ReportFindings, ScheduleWakeup, Workflow");
  session(d, "p/one/subagents/agent-1", [said("x".repeat(9_000_000), "long"), { ...call("Workflow", 29), padding: "x".repeat(9_000_000) }], "");
  assert.equal(off(d), "PushNotification, ReportFindings, ScheduleWakeup");
  // a record that nobody wrote to for a month is not even opened
  const old = join(d.home, ".claude/projects/p/two.jsonl");
  session(d, "p/two", [call("ReportFindings", 1)]);
  utimesSync(old, new Date(ago(31)), new Date(ago(31)));
  assert.equal(off(d), "PushNotification, ReportFindings, ScheduleWakeup");
  appendFileSync(old, "\n");
  assert.equal(off(d), "PushNotification, ScheduleWakeup");
});

test("status warns when the entries are not as they were written; usage and unknown words are refused", () => {
  const d = desk();
  good(d.hfy("on", "lean", "--yes"));
  assert.doesNotMatch(status(d), /WARNING/);
  const file = settings(d);
  appendFileSync(file, " ");
  assert.doesNotMatch(status(d), /WARNING/, "a space harms nothing");
  good(d.hfy("on", "lean", "--yes"));
  d.put({ ".claude/settings.local.json": '{"permissions": {"deny": ["Workflow"]}}' });
  assert.match(status(d), /WARNING: its entries are not as/);
  for (const args of [[], ["status", "x"], ["allow"], ["off"]]) assert.match(d.hfy("lean", ...args).stderr, /^usage: hfy lean/);
});
