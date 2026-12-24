Measured 2026-12-24 from the saved records of eight real Claude Code sessions (claude-opus-5-5, default tools) on one existing Python repository: four investigations (t1 to t4) and four changes (t5 to t8). One run each. No model was used to analyse them. Costs are at list price per million tokens: cache write $8 (one-hour setting), cache read $0.20, output $20. Rebuilding each session's cost from its token records matches the billed cost to within $0.001 for every session. The split between classes inside a request uses characters per token fitted per session (2.0 to 2.4), so the shares are close estimates and not exact.

Share of cost, pooled over the eight sessions (total $5.54):
- Code and text read through tools, including carrying it along afterwards: 35.0 percent (median session 33; investigations 26 to 48; changes 15 to 34).
- Fixed start (instructions, built-in tools, skill lists): 22.6 percent.
- Lists of tools and instructions from apps connected to the user's account, about 12,000 to 13,000 tokens added near the start of nearly every session and not used by these tasks: 15.9 percent (this is a setting, not a retrieval problem; in t1 part of it arrived earlier and is counted in the fixed start).
- Results of tests and other commands: 1.5. Thinking: 6.0. Code written: 6.3. Tool calls: 6.2. Text written: 6.5.
This corrects the earlier figure of 55 percent for reading, which had counted the connected apps' text as reading. `SAVINGS_ESTIMATE.md` and `REDESIGN_PLAN.md` were written before this correction.

How the agents read:
- All reading went through shell commands; the dedicated read and search tools were not used once. A tool that only improves the built-in search tool would not have been called.
- About 80 percent of the text read came from commands that included printing whole files (`cat`), often two to four files in one command. Commands with only searches gave about 1 percent, and searches combined with line ranges 17 percent.
- Search patterns were almost all code names, parts of names, or a few alternative keywords joined together (such as `gate_passed|score_verdict` or `gap|ffill|interpolat`). No search was a plain-language question. So the weakness of today's index on plain-word questions may matter less than was thought.
- Sessions are short: 5 to 17 requests, with 3 to 12 reading commands.
- Rough estimate of how much of the text read was later cited or edited (within three lines): 16 to 40 percent in the four investigations and 0 to 14 percent in the four changes. This understates the need: an agent also needs text that it reads to rule something out or to learn conventions, and the match was by line text.

Not known: whether an agent stops reading for itself when handed the right code; how much sessions vary between runs; whether other agents, models, languages and larger repositories behave the same. Eight sessions on one repository prove little by themselves.
