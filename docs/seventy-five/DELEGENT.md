# Delegent: what the owner's side found, and what this job must do with it

The owner asked on 2026-12-25 that this project be explored with OSA/KStack and that whatever helps be taken from it.
Project: https://github.com/castorini/delegent, looked at commit aff89e46e4ef914f6e98b9f5f35b4c14a3230b34, Apache-2.0 with a NOTICE file. Paper: arXiv 2611.33098v1.

## Facts from the paper (read in full) and the README
- The strong model leads and makes every code change. Helpers on a small model investigate and verify, each with a fresh context; only a short report returns.
- Cost of the strong model on DeepSWE (50 tasks) with GPT-6.1-Sol: minus 67 percent with a 27B helper, minus 66 with a 2B helper. With the 27B helper paid for at API prices: minus 62.
- **With Claude Opus 5.5 in charge: only minus 31 percent**, 38 tasks solved against 34. Opus alone needs 18 turns (Sol 84) because it plans first; with helpers 13. The saving follows the leader's own number of turns. Never quote 67 percent for a Claude leader.
- The part played by the instruction (Sol): instruction with the strong model as its own helper: minus 40 percent, 34 solved against 29. Cheap helper without the instruction: minus 45 to 49 percent, but the 2B helper lost 7 of 29 tasks. Both: minus 66 to 67, no loss.
- The saving grows with the length of the work: relative cost 0.62 for tasks under 25 calls, 0.26 for over 200.
- The small models alone solve almost nothing (5 and 0 of 30).
- WEAK POINTS: the cost formula has NO price for storing in the cache, which is 45 percent of the bill in our records (Anthropic prices). Number of runs per task not stated, no statistical test. No comparison with a router, a cascade or Claude Code's own Haiku helper; the baseline even sends Haiku's calls to the strong model. Not measured: length of the reports, number of helpers, how often the leader repeats the work. About twice as slow on short tasks. The files of the project are small (about 20 source files).

## Questions this job must answer (new section in BRAINSTORM.md, PLAN.md and FINAL_REPORT.md)
1. Read the source as text at the commit above: the instruction, relay.py (routing by role), delegate.py, the quote check, ledger.py, install.py, REPRODUCING.md. Clone it into an empty folder OUTSIDE this repository; do not install or run it. If cloning is blocked, read it through the web and say so.
2. Make a table: each mechanism; what it does; proof that it helps; TAKE as an idea, TAKE the code, IMPROVE, or LEAVE; what already exists in Harnessify or KStack; effort; licence duty (Apache-2.0: licence text, NOTICE, statement of changes).
3. Why does Opus gain only 31 percent, and what would change that? Our own records are long conversations with thousands of steps, unlike 18-turn tasks: which of the two is closer to the owner's work? What would its method give under Anthropic prices WITH the price for storing? Put it in the script.
4. What Delegent does not have and the owner's design adds: a lasting index that keeps findings by key with hashes, code answering before any model does, short conversations restarted from a note, the cheap model typing from decisions. Say for each whether Delegent's results speak for or against it. Its 2B helper also edited files in 9 of 50 tasks: look at what is known about the cheap model writing code.
5. Can the instruction and Claude Code's own setting for the model of helpers (check the current documentation) give most of this with no relay at all? If yes, that is the cheapest first test. Design it: arms plain Opus 5.6; Opus 5.6 with our instruction and its default helpers; Opus 5.6 with our instruction and Haiku 5.5 helpers; cost with storing priced and helpers included; tasks, repeats, price, cap, pass mark.
6. Write our own instruction in our own words, adapted to a Claude leader and to the index (docs/seventy-five/INSTRUCTION_DRAFT.md), without copying sentences.
Include this file in the KStack run with --file and ask its GitHub lookup to look at the project and at close relatives.
