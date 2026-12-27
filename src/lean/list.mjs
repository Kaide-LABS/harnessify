// The tools lean may switch off, and every word Claude is told about them. Plain JavaScript, so that the hook starts without anything else of this package.

/** The most that lean ever switches off. `hfy job run --lean` holds the same list. */
export const LEAN = ["CronCreate", "CronDelete", "CronList", "EnterWorktree", "ExitWorktree", "Monitor", "NotebookEdit", "PushNotification", "RemoteTrigger", "ReportFindings", "ScheduleWakeup", "SendMessage", "Workflow"];
/** Claude Code itself holds these back until they are searched for (seen in 2.1.358): switching them off saves about nothing, so they stay on unless its tool search is off. */
export const HELD = ["CronCreate", "CronDelete", "CronList", "EnterWorktree", "ExitWorktree", "Monitor", "NotebookEdit", "RemoteTrigger", "SendMessage"];
/** Useless without each other: `hfy lean allow` gives them back together. */
const TOGETHER = [["CronCreate", "CronDelete", "CronList"], ["EnterWorktree", "ExitWorktree"]];
/** @param {string} tool */
export const family = (tool) => TOGETHER.find((f) => f.includes(tool)) ?? [tool];

export const TAG = "hfy-lean";
export const MARK = "Harnessify lean:";
/** The sentence that `hfy lean status` counts in the person's own session records. @param {string} tool */
export const sentence = (tool) => `Harnessify lean has switched off ${tool}. Type: hfy lean allow ${tool}, then start a new session.`;
export const COUNTED = /Harnessify lean has switched off ([A-Za-z]+)\. Type: hfy lean allow \1\b/g;

/** At the start of a session. @param {readonly string[]} tools */
export const note = (tools) => `${MARK} these tools are off here: ${tools.join(", ")}. If the request needs one, say exactly: \`${sentence("<tool>")}\``;

const WORKFLOW = /\bultracode\b|\bworkflow tool\b|\b(?:use|run|start|launch|write|create|make) (?:(?:a|an|the|this|my|our) )?(?:(?!github\b|ci\b|gitlab\b|actions?\b)[\w-]+ )?workflows?\b/i;
/**
 * The tools that are off and that this message of the person most likely needs.
 * @param {string} prompt @param {readonly string[]} tools @param {(name: string) => boolean} isWorkflow whether a saved workflow has this name
 */
export function needed(prompt, tools, isWorkflow = () => false) {
  const command = /^\s*\/([\w-]+)/.exec(prompt)?.[1] ?? "";
  // `/loop 5m ...` runs on a timetable (CronCreate); without a time Claude wakes itself (ScheduleWakeup)
  const timed = /^\s*\/loop\s+\d+\s*[smhd]/i.test(prompt);
  const wanted = command === "loop" ? [timed ? "CronCreate" : "ScheduleWakeup"] : WORKFLOW.test(prompt) || (command !== "" && isWorkflow(command)) ? ["Workflow"] : [];
  return wanted.filter((t) => tools.includes(t));
}
/** With the person's message. @param {string} tool */
export const reminder = (tool) => `${MARK} if this needs the tool ${tool}, do not work around it; say exactly: \`${sentence(tool)}\``;
