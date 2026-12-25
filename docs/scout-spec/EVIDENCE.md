All prices are list prices in dollars per million tokens. Claude Opus 5.6: input 4, output 20, cached read 0.20, stored for an hour 8. Claude Sonnet 5.6: 2, 10, 0.10, 4. Claude Haiku 5.5: 0.10, 0.50, 0.01, 0.20 for prompts up to 100,000 tokens; five times as much beyond. Check them.

A. A free look at the token records of 372 recorded real work files (14,280 requests, $1,041 at list price; one session is 41 percent of it, so shares without it matter). Shares of cost:
- storing new text in the cache 45 percent, reading the stored conversation again 38, writing answers and thinking 17.
- inside the 45: storing a conversation AGAIN after a change of model 13.5, after a pause over one hour 5.5, after 5 to 60 minutes 2.0, other 1.8. The changes of model came from only 5 long sessions, with a median of 175,000 tokens stored again each time.
- reading what lies beyond the first 50,000 tokens of a conversation 28.5 percent, beyond 100,000 19.9, beyond 200,000 10.6.
- all reading and searching of code together is about 22 percent in an earlier check of 217 sessions.
- Paper estimate, never tested: restarting a conversation at 100,000 to 150,000 tokens, with 10,000 to 30,000 tokens read again, saves 28 to 34 percent (15 to 20 without the largest session). With 30 percent of all work also done by Haiku 5.5 at the same number of tokens: 46 to 50 (36 to 41). With half of the work on Haiku: 57 to 61 (50 to 54). It assumes equal quality and no extra steps.
B. Eight public test sessions on one Python repository: reading and carrying code 35 percent of cost, fixed start 23, unused tool lists 16. Almost all code came from whole-file prints in the shell.
C. Pilot with a cheap scout (Haiku 5.5 finds, Opus 5.5 answers, 3 questions, one run each): cost 3.7 and 8.9 percent lower and 3 percent higher than Opus alone; one of three answers lost a fact. The scout cost about one cent. The fixed start of each Opus call, about 30,000 tokens, dominated, and nothing was kept between calls.
D. The present index, hidden test before its last repairs: right file 87.5 percent (plain text search 50); by name 21 of 24 code ranges; plain-word questions 17 of 72; recall 39.6 percent at 8,000 tokens. Hand-picked code names raised recall to 65 to 78 percent, so guessing names is the missing step. A question takes 0.2 to 0.8 seconds.
E. Earlier ideas that failed on numbers: outlines instead of whole files (ceiling 2.8 percent in real sessions), a list of pointers at the start (1.9), switching off unused tools (0.2).
F. Papers, known to the owner's side from their abstracts only; read them in full if you can, and say so if not:
- 2606.14066 FastContext (Microsoft): a separate exploring agent that returns only paths and line ranges; up to 60 percent fewer tokens for the coding agent and up to 5.5 percent more solved.
- 2607.25431 CodeNib: an index in front of the search with Haiku 5.5: 27 to 40 percent lower cost of finding files; where three rankings agree one call replaces the search; rows are recomputed when their inputs change.
- 2608.29675: cheap explorers keep 78 to 94 percent of the best one's hit rate with 84 to 95 percent fewer tokens.
- 2608.05886 CodeGrep: 19 percent fewer tokens; helps only when precision is high enough (0.677 helps, 0.375 harms).
- 2611.22238: retrieved code cut searching by 18 to 34 percent but RAISED cost by 33 to 42 percent with caching; removing old tool output raised it by 38 to 116 percent.
- 2610.15093 TurnCost: 98.6 percent of input comes from the cache; the number of turns explains 84 percent of the variance of cost; handing work to a cheaper model raised cost in half of the settings; a break-even formula.
- 2612.25352 Frames: storing is 54 to 68 percent of input spending although 90 percent of tokens are cache reads.
- 2610.19292: going down to a cheaper model pays back its cache cost within two calls, going up does not.
- 2611.24324: small model first, then the large one: 16 to 33 percent less. 2607.19338 CodeRescue: a cheap second try against escalation, 35 percent of the recovery cost.
- 2610.34241: with an Opus 5.5 parent, handing jobs to small open models lost quality and cost MORE per success.
- 2607.12161: fewer tokens is not lower cost.
- 2608.11386: how tools are offered changes steps and tokens strongly (41.6 percent fewer steps, 56.3 percent fewer tokens in one form).
