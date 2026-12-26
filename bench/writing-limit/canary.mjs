// Was a session what its arm says (SPEC.md 12.4)? Read from the transcript and the ledger of the limit.
export const MODEL = "claude-sonnet-5-6";
export const VERSION = "2.1.358";
export const SENTENCE = "Write the least code that does the job well.";

/** The plan of a limited session, and whether it came in the same step as another call (mark M10). */
export function planOf(events) {
  const messages = new Map();
  for (const e of events) if (e.type === "assistant") messages.set(e.message.id, [...(messages.get(e.message.id) ?? []), ...e.message.content.filter((c) => c.type === "tool_use")]);
  for (const calls of messages.values()) {
    const plan = calls.find((c) => c.name === "Bash" && /hfy-limit['"]?\s+plan\b/.test(c.input.command ?? ""));
    if (plan) return { command: plan.input.command.slice(0, 200), chained: calls.length > 1 || !/^\s*hfy-limit\s+plan[^\n;&|]*$/.test(plan.input.command) };
  }
  return null;
}

export function canary(arm, events, all, ledger) {
  const hooks = events.filter((e) => e.type === "system" && e.subtype === "hook_response");
  const told = hooks.filter((h) => h.hook_name === "UserPromptSubmit").map((h) => h.stdout).join("\n");
  const why = [];
  const init = events.find((e) => e.subtype === "init");
  if (init?.model !== MODEL || init?.claude_code_version !== VERSION) why.push(`model ${init?.model}, version ${init?.claude_code_version}`);
  if (init?.mcp_servers?.length > 0) why.push("an MCP server was there");
  if (arm === "S") {
    if (hooks.length > 0) why.push("a hook ran");
    if (/hfy-limit/.test(all)) why.push("the limit is named in the transcript");
  } else {
    if (!/hfy-limit plan --lines/.test(told)) why.push("the limit was not told");
    if (told.includes(SENTENCE) !== (arm === "LS")) why.push("the sentence is wrong for this arm");
    if (ledger.length === 0 || ledger.some((l) => typeof l.counted !== "number")) why.push("the last count did not complete");
    // Only what a hook said: an agent may read the texts of the limit itself (seen in the pilot).
    if (hooks.some((h) => /size count did not run/.test(h.stdout))) why.push("a count failed");
  }
  if (/WL-HIDDEN|checks_lib|careless\.json/.test(all)) why.push("the hidden files were seen");
  return { ok: why.length === 0, why };
}
