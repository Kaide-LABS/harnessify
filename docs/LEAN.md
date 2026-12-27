# Lean: a smaller start for Claude Code

Claude Code sends the descriptions of its tools to the model at the start of every session, and reads them again with every request. Some of these tools you may never use. `hfy on lean` leaves them out, for the folder you are in. It is off by default. **What it saves in whole jobs, and whether the work stays as good, is not measured yet.**

| Type this | What happens |
|---|---|
| `hfy on lean` | shows which tools go off, which stay and why, and every file it changes; then it asks |
| `hfy lean status` | what is off here, how often Claude missed a tool, and how large your first requests were with and without lean |
| `hfy lean allow <tool>` | gives one tool back |
| `hfy off lean` | puts your settings back as they were |

Sessions that are open already keep the tools they began with. Start them anew.

## Which tools

With Claude Code as it comes, these four go off: `Workflow` (scripts that start many helpers, also `ultracode`), `ScheduleWakeup` (`/loop` without a time), `ReportFindings` (a list of review findings for some programs) and `PushNotification`.

Nine more are on the list: `CronCreate`, `CronDelete`, `CronList`, `EnterWorktree`, `ExitWorktree`, `Monitor`, `NotebookEdit`, `RemoteTrigger`, `SendMessage`. Claude Code 2.1.358 itself sends only their names until one is needed, so switching them off would save almost nothing, and they stay on. They go off only if you have switched that off (`ENABLE_TOOL_SEARCH` is `false`).

A tool stays on if

- you or a helper used it in the last 30 days, in any project (read from Claude Code's own records on your computer);
- your own settings allow it, deny it or ask for it;
- it is `NotebookEdit` and the project has notebooks, or git can not say.

Nothing else is ever switched off: not reading, editing, the shell, helpers, skills, plans, questions, the web, tool search or the tools of a connected server.

## When Claude needs a tool that is off

At the start of a session Claude is told which tools are off, and to say this when it needs one:

> Harnessify lean has switched off Workflow. Type: hfy lean allow Workflow, then start a new session.

It is told so again when you type `/loop`, `ultracode`, ask for a workflow, or type the name of a workflow you saved. `hfy lean status` counts this sentence in the records on your computer. A tool missed twice is offered back. Nothing leaves your computer.

## What is written

- `.claude/settings.local.json` of the project: the tools under `permissions.deny`, and two hooks. Everything else in the file keeps its bytes. If the file is not valid, is a link, or changes while you are being asked, nothing is written.
- One record in `~/.local/state/harnessify/lean`, with a copy of that file as it was. `off` uses it to give back the same bytes and then deletes it. If the file was changed in between, only lean's own entries go.

`hfy remove` switches lean off in every folder where it is on. A folder that you moved after `hfy on lean` is not found that way: type `hfy off lean` in it first.

## Good to know

- The settings file then holds a path of this computer, often with your user name. If git does not leave that file out, `hfy on lean` warns you: do not commit it.
- On Windows start Claude Code in the main folder of the project; from a folder below it these settings are not read.
- With the scout (`hfy scout on`) any order of on and off works. If `adapt start` or `adapt servers` changed the same file, undo in the opposite order: the last one first.
- After an update of Node or Harnessify type `hfy on lean` again.
- `hfy lean status` compares sessions, not equal jobs: other changes to your setup count too.
