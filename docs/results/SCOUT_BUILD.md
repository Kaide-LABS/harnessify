# The cheap scout, first part

Two helpers on a cheap model look and run for the strong model: `reader` and `checker`. **Nothing here has been shown to save money.** Off by default.

## Switch it on

In the project folder (Claude Code; `hfy` means `node <harnessify>/src/cli.ts` unless it is on your PATH):

```
hfy scout on        # options: --model haiku  --min-files 3  --min-tokens 6000
hfy scout status    # what is there, which model helpers really ran on, what overrides it
hfy scout off       # puts back what was there
```

`on` adds `.claude/agents/reader.md` and `checker.md`, four hooks in `.claude/settings.local.json`, and lines in `.git/info/exclude`. It refuses if you have a helper of the same name in the project, or if a link is in the way. What `off` finds changed by you stays, and it says so. Findings and check logs stay in `~/.local/state/hfy`.

**Linked work folders** (`git worktree add`, `claude --worktree`): switch the scout on in each of them. Claude Code offers the main folder's helpers there but does not run its hooks, so their model, their shell and their answers are not held or checked until you run `hfy scout on` in that folder. `status` there warns.

## Example (real output, shortened)

```
$ hfy scout keep --question "where is the default session lifetime?" session.js:1-3 session.js:9-12
REFUSED session.js:9-12: range is outside the file (3 lines)
kept Q47ea5135673c: Eef95bf06 session.js:1-3
$ hfy pack "Where is the default session lifetime"      # later: no model
finding Q47ea5135673c, ...
OK Eef95bf06 session.js:1-3 ...   (the three lines, read from disk now)
$ hfy scout check 'node --test'
hfy check R239a671ada86 verdict=FAIL exit=1 tests_passed=1 failures_seen=1
- short default
    3600 == 60
full output: hfy scout log R239a671ada86
```

## Enforced by code, and only asked for

Enforced, **while the hooks run**:

- A model given for one call of `reader` or `checker` is removed, so the file's model is used. Without this a call with `model: "opus"` ran the helper on Opus (seen in Claude Code 2.1.356).
- Helpers have no edit tool. The reader's shell takes only `hfy pack`, `fetch`, `scout keep`, `scout get`. The checker's takes only `hfy scout check` and `log`, and only a command the leader wrote in backticks or on a line of its own.
- Every id, path and line in a reader's answer is checked against the disk, and the result is put beside the answer. The same question, ignoring case, spacing, closing marks and "a, an, the", is answered without a model, but not after the cited code or what the search finds for it has changed.
- PASS needs exit code 0, tests seen to pass, none seen to fail, and a command that is one plain call of a known test runner (`npm test`, `pytest a.py`): no `cd`, pipe, second command, shell or script around it. Anything else is at best UNSURE. With Node's own runner every test file must also be seen to end in order: one that calls `process.exit`, also in `after` and also when all is well, is UNSURE, because Node may have lost a result. Close what keeps the file open, or use `--test-force-exit`. A script that sets `NODE_OPTIONS` anew is UNSURE too: hfy can not watch its files. The leader gets this verdict beside the checker's words.

**Not enforced:**

- That the leader hands anything over, follows "pack first", or believes the code's verdict over the helper's words.
- The check command itself can write any file. It goes through your normal permission question, but it is wrapped in `hfy scout check`: your allow and deny rules for the inner command do not match it, and a broad rule such as `Bash(node:*)` lets any check run unasked.
- The provider's model. `CLAUDE_CODE_SUBAGENT_MODEL_FORCE`, `availableModels` or a gateway replace it. `status` reads the usual settings files, not managed ones.
- If the hooks cannot run (disabled, node or this folder moved, a linked work folder where the scout is not on), the helpers still exist and nothing holds them.
- A helper started by something other than the Agent tool: a script of the Workflow tool with `agentType: 'reader', model: 'opus'` runs on Opus and its answer is not checked; so does a skill with `context: fork` and a model of its own.
- `hfy pack`, `fetch`, `scout get`, `log` and `status` by the leader run without a permission question.

**PASS can still be wrong:** output that forges a runner's summary and result lines; a test with an empty body; an npm script that hides its exit code; a test file that starts its real tests in a program of its own, which leaves early. Secrets are removed by a list of common patterns, not all.

## Tests

On Linux, with Claude Code 2.1.356 and a local stand-in for the model (the same three also passed on 2.1.358):

```
# the scout adds 1474 characters to the first request, about 369 tokens
# tests 41
# pass 41
# fail 0
# skipped 0
```

Full suite, run through `hfy scout check 'npm test'` before the last small change: `verdict=PASS exit=0 tests_passed=766 failures_seen=0` (33 skipped). All online jobs are green on `d187306`. The run before failed only because the macOS job got no machine, so an empty commit ran them again.

I damaged the code twelve ways (model left in, exit code ignored, no-test run passing, pipe unnoticed, lines past the end taken, new code unnoticed, `off` deleting settings, links followed, second command let in, any check allowed, planted order shown, key kept in a log); the tests noticed all twelve. Trying real runners then found three false PASSes in Node's runner and unittest, fixed since.

**Idle cost:** about **370 tokens per request** of the leader (it grows with the length of the install path). Each hook call also takes about 0.24 s, and one runs on every shell command.

## Decisions I made

- The draft's rules on restarting and on keeping one model are left out.
- The model is forced for our two helpers only. The force variable would move all your helpers to the cheap model.
- The key is stricter than the spec's: no stemming, and "not" counts.
- The rule of SPEC 6.3 is a line at the end of `hfy pack` ("reader: worth it / not worth it"), not a block. With the default limits most wide questions on a real project will say "worth it".
- A build or lint that ends 0 reads `NO_TEST_SEEN`, not PASS.
- `hfy scout check` does the checker's judging with no model. The leader could call it directly; whether the helper around it pays is open.

## Real test: plan and price (not run)

- **Jobs:** 6 past fixes from this repository, drawn with a fixed seed, never `labels/v1`. The fix's own tests are the hidden check.
- **Arms:** plain, and `hfy scout on`. Same model (Opus 5.6), effort, client version and permissions, a fresh clone per run, arm order alternated: 12 runs.
- **First** one smoke job in both arms, unscored: helpers start, `status` shows Haiku, `--max-budget-usd` includes their cost.
- **Judging:** hidden tests, then Sonnet on the two diffs labelled at random, not told the arm.
- **Cost:** `hfy cost --records <run> --json` per run, helpers included. Also count helpers started and files the leader read again.
- **Pass:** helpers cost at most 0.8 of plain per passed job with no fewer passed. Stop at 0.95 or worse, or one job fewer.
- **Price:** cap $2 per run (24) + smoke 4 + judge 2 = **$30 at most**. I expect less, but have no measured cost per job.
- **Limit:** six pairs show only a large difference and cannot show "no worse".

## Other agents (from documentation; nothing built or tried)

The layer, `scout check`, `keep` and `get` are plain commands and work anywhere. What is per agent: the two helper files, the leader text, and the hooks.

- **OpenCode** ([agents](https://opencode.ai/docs/agents/), [rules](https://opencode.ai/docs/rules/)): helpers are `.opencode/agents/<name>.md` with `mode: subagent`, `model: provider/model` (any provider) and ordered permission rules on `shell` and `edit`, so read-only can be enforced by configuration. The leader text goes in `AGENTS.md` or `instructions`. The pages describe no per-call model override. Still to find: a plugin hook that can see a helper's answer and exit codes.
- **Codex** ([subagents](https://learn.chatgpt.com/docs/agent-configuration/subagents), [AGENTS.md](https://learn.chatgpt.com/docs/agent-configuration/agents-md); read mostly through summaries, so check field names): helpers are `.codex/agents/<name>.toml` with `developer_instructions` and `model`. A model set there wins over a per-spawn value. A helper cannot have its own provider or sandbox: it inherits the parent's, so "does not edit" would only be asked for. The leader text goes in `AGENTS.md`. Its hooks page was not read.

## Not tried

A real model, so whether a leader uses the helpers at all or a Haiku reader follows its steps. An interactive session and its permission questions. Windows and macOS for the scout (their online jobs do not run its tests). Managed settings, gateways, installed mods that change a helper's model. `hfy find`, restarts and easy jobs are not built.
