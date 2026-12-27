// `--lean`: tools that a job seldom needs, and whose descriptions are paid for in every start. The same list stands in `src/lean`; a test holds the two equal.
// Never on it: reading, editing, the shell, helpers, ToolSearch, skills, the to-do, plan and question tools, the web, and every tool of a connected server.
export const LEAN = ["CronCreate", "CronDelete", "CronList", "EnterWorktree", "ExitWorktree", "Monitor", "NotebookEdit", "PushNotification", "RemoteTrigger", "ReportFindings", "ScheduleWakeup", "SendMessage", "Workflow"] as const;

/** The option for Claude Code; it is added to a `--disallowedTools` of the person's. A tool that the person names in the options stays as they say. */
export const leanOption = (options: readonly string[]): string[] => {
  const off = LEAN.filter((tool) => !options.some((o) => new RegExp(`\\b${tool}\\b`).test(o)));
  return off.length === 0 ? [] : [`--disallowedTools=${off.join(",")}`]; // with "=": otherwise it would take the words behind it as tools too
};
