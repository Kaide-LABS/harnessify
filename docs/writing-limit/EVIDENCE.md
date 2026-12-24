Measured 2026-12-24 from the saved records of eight real Claude Code sessions (claude-opus-5-5, default tools) on one existing Python repository: four investigations that must change nothing (t1 to t4) and four change tasks (t5 to t8). One run each. No model was used to analyse them. Costs are at list price per million tokens: cache write $8 (one-hour setting), cache read $0.20, output $20. Rebuilding each session's cost from its token records matches the billed cost to within $0.001 for every session. The split inside a request uses characters, so the shares are close estimates and not exact.

Share of a session's cost that is code written by the agent, including carrying it along in the conversation afterwards. It includes tests, throw-away scripts and the text of edits:
- Pooled over all eight sessions (total $5.54): 6.3 percent.
- t5, adding an option with a report section and tests: 23.5 percent.
- t6, extending a command with tests: 15.0 percent.
- t8, adding one missing test: 3.5 percent. t7, a check that ended in no change: 0. t2, an investigation with a small throw-away script: 5.7 percent. The other three investigations: 0.
So the share is large where a feature is really built, and near zero where nothing is built. An average over mixed work hides this.

Other shares, pooled: reading code 35.0; fixed start of a session 22.6; tool lists of connected apps 15.9; explanations and other text written 6.5; tool calls 6.2; thinking 6.0; results of tests and commands 1.5. This corrects the earlier figure of 55 percent for reading, on which EARLIER_SPEC.md relied.

The agents wrote files mostly through shell commands (a `cat` with an inline document), not through the dedicated edit and write tools. An enforcer that watches only the edit and write tools would miss much of the code.

Not known: how much of the written code was more than the task needed; how sessions vary between runs; how new projects, other languages, agents and models behave. No session with a size limit has been run. Eight sessions on one repository prove little by themselves.
