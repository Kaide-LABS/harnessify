# Review of phase 1, the reader (code `0f4061f`, report `d0e2c44`)

Reviewer: Claude Sonnet 5.6, not the builder. Made-up `claude` and invented text only; no paid call.

## Blocker

**1. Words from a project you did not choose can be sent. CONFIRMED.**
A separate git repository inside project A had its own sessions, then was deleted (moving it away takes the same code path: read, not tried). While it existed it was listed as its own project. After deleting it, choosing only A sent its sentence with A's. `history` in `layer/turns.ts` takes a missing folder for part of the repository above it. The recorder refuses such folders (`owns` in `collect/core.ts`). Only `p` would show it.
Repair: leave out, and count, prompts whose folder (or whose session's first folder) is gone. Add a test.

## Fix later (the first two before phase 2)

All CONFIRMED by trying, unless marked.

- **A quote can be cut to say the opposite.** `dont use npm here`, quoted as `use npm here`, is offered as "Use npm here." So are `cant`, `cannot`, `shouldnt`, `nobody should`, and `never, e.g. for speed, use npm here`. The screen shows your whole sentence, so read it before answering "real".
- **Opposite wishes merge.** "Always run the full test suite before you commit" and "Never run …" became one offer, "Always …", counted as two sessions. A check can move across the same way (read from code).
- **A gateway can be missed.** The recorder was switched on with another `CLAUDE_CONFIG_DIR`, you read without it, and `~/.claude/settings.json` sets `ANTHROPIC_BASE_URL`: the screen said Anthropic and the call was made. The wrong folder's settings are checked.
- **A prompt you told Adapt to `forget` is sent again** by `read`, from Claude Code's session file.
- **The yes can be faked on purpose:** unset `CLAUDECODE`, make a terminal with `script`, and answers written before any screen appeared were accepted. The parent-process check (SPEC 5.3) is not built.
- **Cap:** a program reporting cost 0 made all 38 calls and `spent` stayed 0. By the worst-case formula 38 calls with retries could pass 0.50; real Haiku cost should be far lower.
- **Other sources:** a stored text where the filter had replaced a secret is handed to the reader masked; SPEC 4.1 says drop it. No shipped source reaches this today.
- **Word lists are thin:** offered were "Do not bother with tests", "Always approve my plan", "Commit even when tests fail", and `do: Use axios …` from a quote naming no package.
- Read from code only: the second pass has no 100,000-token limit per call; `sends.jsonl` older than 30 days goes only when `read` or `sends` runs; any `forget` also deletes `measurement.txt`; "turns sent" shows all turns even when the send stopped early; offers are not saved, so Ctrl-C loses them.

## Checked

- Whole suite: `tests 392, pass 388, fail 0, cancelled 0, skipped 4`. Layer: `tests 14, pass 14, fail 0, skipped 0`. Type check: exit 0. GitHub run "unit tests" for `0f4061f`: `success`.
- Held in my tries: killed mid-call, the worst case stayed counted (0.0082); with room for one call, a second process started none; no reply word reached the numbers file; no terminal escape reached the screen.
- Held by the tests and my reading: only typed shapes are sent; a filter hit drops the turn; each request is logged first; the call has no tools, no MCP servers, safe mode, no saved session, an empty folder; Adapt's hook ignores it. Errors and shareable numbers use fixed words. Nothing of a later phase places or changes anything; `--daily` refuses.

## Not checked

No real `claude` request (so not what safe mode really loads or writes, or the two prompts' quality), nothing run on Windows or macOS by me, the secret filter's miss rate, real session files, the 80 labelled turns, the builder's 15 damages.

MERGE VERDICT: NO
