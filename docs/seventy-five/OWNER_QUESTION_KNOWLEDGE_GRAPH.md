# Question from the owner, 2026-12-25: should we use a knowledge graph?

For the session that writes the seventy-five percent plan. Please answer it in `FINAL_REPORT.md` under the heading "Knowledge graph", with one line in the plain-language page. The stop line for spending stays as it is; no second KStack run for this.

The owner thinks a knowledge graph may help reach the goal. Take the idea seriously, and give a clear yes, no, or "only for this part", with the reason and a number.

Look at three different things, because the name covers all of them:

1. **A map of the code made by plain code:** which function calls, imports, tests or defines which. No model, so building it costs nothing.
2. **A map made by a model:** ideas, decisions and links between documents. Building it and keeping it right costs money.
3. **A memory graph of the work itself:** jobs, decisions, files changed, what was tried, and what replaced what. It could fill the note that a fresh conversation starts with.

For each one:

- Which part of the cost can it lower: looking, number of steps of the leading model, size of the conversation, storing again after a pause, or typing? The scout spec puts finding code at only about 3 points of saving, so a map that only finds code faster has a low ceiling. Does it lower anything larger, for example by answering "what breaks if I change this" in one step instead of ten, or by making restarts and hand-overs to a cheap model safe?
- Points saved in the bad, likely and good case in your cost model, on top of the plan without it, no double counting.
- What it costs to build, keep fresh and put into the conversation, and what a wrong or old link does.
- How it fits the hash map: could it simply be links between the keys that exist already?
- Evidence for and against, with measured results where they exist: code graphs served to agents, graph retrieval against plain search, agent memory graphs. Say what was measured by the makers themselves.
- Reuse or build: codebase-memory-mcp, codegraph, CodeNib, Graphify, Understand-Anything, Graphiti. Check licence and upkeep.
- The cheapest test that would settle it, with price, and the result that would make us drop it.

Known here already: the owner's earlier reading of Graphify and Understand-Anything advised a map from plain code first, model-made links kept apart and marked, and neither tool as a required part. Graphify's own claim of 71.5 times fewer tokens compares with reading every file, and it reports about 1 time on a small library; it was not reproduced.
