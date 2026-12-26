# One job, counted

This command gives Claude Code one job and tells you at the end what it really used. It adds a short text to your request that asks for few tokens but for the whole job. **It sets no limit and stops nothing, and it has not been shown that the text saves money.** The count is the useful part for now.

## How to use it

You need Node 22.18 or newer and Claude Code, signed in. Write what you want into a file, for example `request.md`. Then, in the folder of your project:

```
node /path/to/harnessify/src/job/cli.ts run request.md
```

Everything after `--` goes to Claude Code as it is:

```
node /path/to/harnessify/src/job/cli.ts run request.md -- --model sonnet --effort low --permission-mode acceptEdits
```

Nobody is asked anything while the job runs. What Claude may do without asking is decided by your own settings and these options. Only `--output-format` can not be given.

At the end you see Claude's last message and one line:

```
hfy-job: 14,200 output tokens (thinking 5,100), 21,300 written to the cache, 6 requests, effort medium. 0.29 dollars at list price.
```

- **Output tokens** is all that Claude wrote, helpers included. Thinking is a part of it.
- **Written to the cache** is what Claude read or wrote for the first time. It is often the larger part of the price.
- **Dollars at list price** is what the job would cost without a subscription.
- **Not known** means that Claude Code did not say it. It never means 0. (If the service does not report thinking, Claude Code itself says 0, and so does this line.)

If the job fails, is stopped by a cap of yours or breaks off, the command ends with an error code, still prints the line, and leaves the files as they are.

To work at the terminal instead, `text` prints your request with the text, ready to paste:

```
node /path/to/harnessify/src/job/cli.ts text request.md
```

## What it keeps

One line for each job in `~/.local/state/hfy-job/history.jsonl`: the date, the model, the effort, the version of Claude Code, the figures, whether it ended well, and a code of 12 characters for the folder. Not your request, no file names, no paths. Delete the file whenever you like.

## Good to know

- With `--resume` or `--continue` the figures are those of the whole session so far, not only of the new request.
- On Windows the command needs Claude Code as `claude.exe` on the path. The `claude.cmd` that npm makes can not be started this way.
- To remove it there is nothing to do: nothing was installed.

Why it is built like this: `docs/token-limit/SPEC.md`, section 1, on the branch `plan/token-limit`. The code is in `src/job/`.
