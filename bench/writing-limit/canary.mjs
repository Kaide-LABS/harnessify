// Was a session what its way says? Read from what it printed and from its session record.
export const MODEL = "claude-sonnet-5-6";
export const VERSION = "2.1.358";

/** `own` is the session record as run.mjs reads it. */
export function canary({ request, effort }, events, all, own) {
  const hooks = events.filter((e) => e.type === "system" && e.subtype === "hook_response");
  const why = [];
  const init = events.find((e) => e.subtype === "init");
  if (init?.model !== MODEL || init?.claude_code_version !== VERSION) why.push(`model ${init?.model}, version ${init?.claude_code_version}`);
  if (init?.mcp_servers?.length > 0) why.push("an MCP server was there");
  if (init?.tools?.includes("Agent")) why.push("helpers were there");
  if (hooks.length > 0) why.push("a hook ran");
  if (/hfy-limit/.test(all)) why.push("the limit is named in the transcript");
  if (own.asked !== request) why.push("the text is not the one of this way");
  if (own.efforts.length !== 1 || own.efforts[0] !== effort) why.push(`effort ${own.efforts.join(", ") || "not known"} in place of ${effort}`);
  if (/WL-HIDDEN|checks_lib|careless\.json/.test(all)) why.push("the hidden files were seen");
  return { ok: why.length === 0, why };
}
