# Low effort first, high effort only after a failure: the plan of the test

Fixed on 2026-12-26 after two unscored smoke runs and before any scored run. Nothing here is changed afterwards.

**Question.** Does a coding job come out as good for less money when Claude Opus 5.6 first tries it at low effort and only a failed job is tried again at high effort? This is paid test 1b of the plan (section 9), run alone.

**Arms**, all `claude-opus-5-6`: **M** medium effort, the default. **L** low effort. **H** high effort, only for an L run whose hidden check failed, in a fresh copy, told nothing but the task. The **ladder** is L plus its H where one was needed; its money is both together. L alone is reported too.

**Tasks.** 12 real past fixes, 6 from each repository, drawn by seed: `docs/effort-test/DRAW.md` (draw, exclusions, requests) and `tasks.json` (the exact hidden tests). The hidden check of a run: the test files of the real fix are laid over the result, and every test that passes with the real fix must pass. A test counts as failed when it fails in each of 3 tries. All 12 checks were tried on the state before (fails) and on the real fix (passes).

**One run.** Claude Code 2.1.358, fresh copy, fresh empty home, `CLAUDECODE` and all other settings of the surrounding session cleared:

    claude -p --model claude-opus-5-6 --effort <low|medium|high> --max-budget-usd 3 --output-format stream-json --verbose
      --tools Bash,Read,Edit,Write,Glob,Grep --allowedTools (the same) --strict-mcp-config

`--effort` is the way the documentation names (code.claude.com/docs/en/model-config; `CLAUDE_CODE_EFFORT_LEVEL`, which would override it, is not set). No helpers, no web tools, no MCP. Time limit 60 minutes.

**What the tested agent can not reach.** It works on a folder with one single commit. The two repositories, the records of other runs and of the session that leads the test are hidden by empty file systems, and it has not the right to take these away. The network is closed but for one door that leads to `api.anthropic.com:443` and nothing else (tried: github.com and registry.npmjs.org are refused). The checks run with no network at all. Left open: what the model remembers, and what stands in the project's own documents of that time.

**Smoke runs** (task h4, not scored): L 0.567 dollars, M 0.610 dollars, both solved. The session records name effort `low` and `medium` and the model `claude-opus-5-6` alone. The totals agree with the list price (4 / 8 / 0.20 / 20 dollars per million tokens read, written to the one-hour store, read from the store, written).

**Order.** 3 repeats: at the smoke price 36 pairs cost about 42 dollars, and second tries about 5 to 10. One whole repeat after the other. In a repeat the tasks come in an order drawn by seed; M and L of a task start one behind the other, which goes first is drawn. At most 3 runs at once. After each repeat its H runs, then the records are saved and pushed.

**Stop rule.** Hard cap 60 dollars at list price for all sessions together, smoke runs and repeats of invalid runs included. No session starts once the finished ones pass 54, or when the finished ones plus 3 dollars for each running one plus 3 for the next pass 60. Repeat 2 or 3 is begun only when the money so far plus 1.15 times the dearest repeat so far is at most 60. If a repeat is broken off, only its complete pairs count (M and L there, and H there where L failed).

**Invalid runs** (crash, limit, wrong model or effort in the record) are run once more; both are counted in the money. A run that reaches 3 dollars is valid and is checked as it stands. If a usage limit stops the test, it waits and goes on.

**Marks.** *Pass*: the ladder costs at most 0.70 of M per correctly finished job and solves no fewer. *Stop*: above 0.95, or 3 or more jobs fewer solved. *Between*: not yet proven.

**Numbers**, by `bench/effort/score.py` from the records: money per job and per correctly finished job, share solved, tokens written and read, steps, minutes; the ratio to M with a 95 percent interval from 10,000 draws over tasks.

**Without the hidden check.** In real use only the project's own tests that existed before can tell. On every result the whole old test suite is run again, free (tests that pass 3 times on the start state; a failure is tried again twice alone). From it: how often a failed L run would have been noticed, how often a good one falsely suspected, and what the ladder is worth when only these tests set off the second try. For a false alarm no H run exists: its price is taken as M's price for that job times the measured ratio of H to M (1.3 if there was no H run), its result as good, which is kind to the ladder.

**Five odd runs** are read by hand: first failed runs where the other arm solved the same task, then the dearest and the shortest.
