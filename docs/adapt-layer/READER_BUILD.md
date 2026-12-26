# Adapt, phase 1 (the reader): what was built

Code `0f4061f` on `feat/adapt-reader`. The online tests are green there (Linux, Windows, macOS). It finds what you keep saying and prints it. It places no rule.

## How to use it

In PowerShell or Windows Terminal, **not inside Claude Code**, with Node 22.18 or newer, in this repository:

    node --no-warnings src/adapt/collect/cli.ts read --once
    node --no-warnings src/adapt/collect/cli.ts sends

Pick projects by number; say which days were under your present account; read the counts, estimate, destination and account; `p` shows the text; only `yes` sends. Then answer y/n for the first ten offers. The measurement at the end holds numbers only and is also saved as `.adapt/measurement.txt`. One send costs at most 0.50 dollars, all sends together at most 1.00.

## The real call

The flags of section 4.2 work together as written (Claude Code 2.1.356, Linux): no tools, no MCP servers, no session saved. Three calls with invented text, Haiku only, **0.0009 dollars** together. The program names `claude-haiku-5-5` instead of `haiku`, so that the price is that of the model called, and limits the answer to 8,000 tokens.

## Requirements and what each test shows

| # | Shown, with a made-up `claude` |
|---|---|
| R4 | Of the recorder's hostile prompts, pastes, an `sdk` prompt and unknown shapes, none is sent; `status` counts them by reason |
| R5 | 52 false, foreign or cut quotes give no offer; the one true quote does |
| R6 | 9 candidates naming something not typed are dropped; twins such as `python3` pass |
| R7 | 60 made-up traits give no rule that names one; German is shown as "not screened" |
| R8 | 40 opinions or facts and 20 wishes for less care give no offer; "never skip the tests" stays |
| R9 | Older account, gateway answers, unknown route, another project, filter hit: not sent |
| R10 | Each request is in the log before the call; no file name, tool name or agent's word; the hook ignores the reader's call |
| R11 | The cap holds over the sum with a retry; a stopped send does not repeat; no price, no call |
| R12 | Nothing without a typed `yes` at a terminal; the next day nothing without a new one |
| R13 | A new source file in a copy of the code: its words reach the reader with its `collects` line |

Whole suite on Linux: `tests 392, pass 388, fail 0, cancelled 0, skipped 4`. The reader's own: `tests 14, pass 14, fail 0, skipped 0`. Type check clean. **15 deliberate damages, all noticed.**

## Where it differs from the plan

- **Sent:** only turns that could be evidence (at most 400 characters and 3 lines, session began in the project). Facts with them: question before, tool failed; not "edit undone".
- **Later calls carry the one-line wishes already found.** Without this, a wish repeated in different batches of 40 would count as said once.
- **Screens:** "from now on" is taken out before the hostile-text screen, which would otherwise drop the clearest wishes. Added: a `do` that does not begin like an instruction is dropped (for R8). The word lists are crude.
- **Not built (later phases or not needed):** daily reading (`--daily` says so), memory of "no" and "never", stop examples on offers, `reader.command` (the call works), the route written by the recorder, providers other than Anthropic.
- **Brought forward:** `read` refuses without a terminal or inside Claude Code, or "your own yes" would mean nothing.
- **Recorder (section 17):** no seconds or time zone stored; `may_leave` is `same_route` or `never`; any `forget` also removes the send log. Typed text is still kept 90 days, not 30.
- **Size:** about 1,400 lines with tests, not 800.

## Not tried

- **The two reader prompts have never met a real model.** Only the tiny try above did, with a shorter prompt. How well it finds rules is unknown; this is what your run measures. R7's half "through the real reader" is not run.
- No call and no run on a real Windows or macOS computer with a signed-in Claude Code; online machines use the made-up one. Finding an npm or native install on your Windows is the likeliest thing to fail; it stops before sending.
- The review's 80 labelled turns are not in `docs/adapt`, so they were not used.
- One bad quote drops its whole candidate, as the plan says. If the measurement shows many dropped for "turns it round", that is the first thing to look at.
