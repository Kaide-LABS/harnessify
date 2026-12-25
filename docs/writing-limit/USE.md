# The writing limit in Claude Code: how to use it

Claude often writes more code than a job needs. This tool counts the code each request adds, tells Claude a budget for larger jobs, and shows you one line at the end. It is off until you switch it on, one folder at a time.

It fits work that has tests or that somebody checks. It counts code; it cannot tell good code from bad.

## You need

- Claude Code 2.1.358. Other versions may work, but were not tried.
- Node 22.18 or newer, and git; on Windows that is Git for Windows, with its Bash. The folder itself need not use git.
- A copy of this repository that stays where it is.

## Switch on

Open a terminal in the folder of your project and type this, with the real place of your copy of this repository:

```
node /path/to/harnessify/src/limit/cli.ts on
```

It works in every Claude Code session you start there **from then on**. Sessions that are already open do not notice.

## What you will see

- **Nothing, most of the time.** Small jobs, up to about 150 lines of code, are only counted. Reading, questions and tests are never limited.
- **For a larger job,** Claude first runs `hfy-limit plan` with its own estimate and is told a budget.
- **Now and then "Write refused".** Claude wanted to write more than its own estimate. It is asked to write less. This happens at most three times for one job (and once more if it gave no estimate); then Claude may go on and you are told.
- **Now and then Claude goes on when it seemed done.** Its work was too large, or it left something unfinished. It is asked once to look again.
- **One line at the end:**

  `hfy-limit: 1,000 units of code (budget 1,125, refused above 2,000, estimate 2,000): within the budget. Refusals 0. Sent back once. Findings: none.`

  A unit is a word, a number or a symbol. Ten units are about one line.

If something in the tool breaks, you see "the size count did not run" once, and Claude works on without a limit.

## If a job really needs more

In a terminal of your own, in the same folder, while Claude is at work:

```
node /path/to/harnessify/src/limit/cli.ts raise --units 1000 --reason "more was asked for"
```

## Switch off

```
node /path/to/harnessify/src/limit/cli.ts off
```

Type it yourself, in a terminal; Claude cannot do it for you. After the last folder is switched off, nothing of the tool is left in Claude Code. Your settings of Claude Code are never opened or changed, neither by `on` nor by `off`.

## Compare two ways of refusing

The usual way refuses only what goes above Claude's own estimate. To refuse earlier, at the budget plus some room, open the file `~/.config/hfy-limit/config.json` and add `"refuse_at": "budget"` for your folder:

```
{ "repos": { "/home/me/project": { "enabled": true, "refuse_at": "budget" } } }
```

## What it cannot do

- **It has not been shown to save money.** That is still to be tested. Telling Claude about the limit costs a little in each session.
- **Code written by commands or scripts** is seen only at the end, or at the next ordinary write. It can be sent back, but not refused.
- **Two sessions at once in one folder** are both counted, but neither is limited: the tool cannot tell who wrote what. After a crash of Claude Code this can last up to two hours.
- **A Claude that wants to get around it can.** It is made against habit, not against ill will.
- **Your own changes count too,** if you edit files while Claude works.
- **Work in a separate worktree** is counted only once it is merged into the folder.
- **While it is on for one folder,** each file Claude writes in your other folders takes about a tenth of a second longer.
- **After you move this repository or update Node,** type the `on` command again.
- **If your company manages Claude Code** and forbids your own plugins or hooks, it does nothing, and does not say so.

What it records (sizes, file names and reasons, no code after a job is done) is in `~/.local/state/hfy-limit`. You may delete that folder when no session is open.
