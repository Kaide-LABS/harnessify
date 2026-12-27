# Attack on ideas 0, 1 and 2

0.4 = ideas-0, idea 4. c = cents. Nothing was run.

| Idea | Strongest attack (source) | Verdict |
|---|---|---|
| 0.1 Sketch from Opus | Mostly built: given `words` already replace the first Haiku call (`find.ts:408`), and Claude already puts names in questions (PLUGIN_FIND). | wounded |
| 0.2 Haiku holds a map | A name in view is not a pick, so 82% is far too high. 90k map plus 30,000 bytes and answers can pass 100k, where Haiku costs 5×. | wounded |
| 0.3 Haiku at reception | Changes the whole chat. Forks are on by default and run on the parent, here Haiku. A helper starts cold and reloads CLAUDE.md. Hook rewrites of Agent calls were reported ignored (issues 39814, 44412; untested). | wounded, badly |
| 0.4 One letter | **12c leaves out Opus's own start** (3–5c by 0.3's figures). Its 4c answer is under half today's 8.5c for changes and thinking. With both: about 19–22c, 56–62%, *before* failures. Questions have no PASS. | 76% dead; idea wounded |
| 0.5 Stay warm, forget when cold | Subscribers' main chat already has 1h. Nothing on counted jobs. No settings hook can run `/clear` (RESEARCH_savings, add-ons). | wounded; heartbeat stands for API keys |
| 0.6 Four Haikus | Four free-written patches differ almost everywhere, so "the quarrel" is nearly all of it. Shared errors pass unseen. | dead |
| 1.1 Two desks | The 95%/58% split was found after the run and mixes rank with position (FIND_ORDER_PAID). Picking changed since (FIND_MORE). Two calls in turn add time. Ceiling today: 8.2 points. | wounded |
| 1.2 Patient's chart | "20 points" assumes every recovered place is picked; at 55% about 11. The nearest study lost 13.1 on short histories (RepoMem). | stands as a free test |
| 1.3 Linker | "7 points" borrows the reach of about 150 linked pieces of all kinds. Ten netted about one place (GROK_BUILD); definitions gained nothing before picking (OPEN_RETRIEVAL). | dead |
| 1.4 Andon cord | Same as 0.5: count once. Its 28% comes from an uncounted job. Wrapping commands may break permission rules. | as 0.5 |
| 1.5 Sterile tray | Helps only a second job within the hour, same folder. Dropping git instructions also drops commit/PR guidance. Plain users get much of it free. | wounded |
| 1.6 One request | No tools: one missing piece fails the job. 75% needs p ≥ 0.91, yet four needed places are all found about 25% of the time (0.4). Wrong answers to questions trigger no fallback. | wounded; dead for 75% |
| 2.1 Tests as signposts | Test names are often helpers and fixtures. A fixed list size means gains push places off. 82% assumes all 46 arrive. | stands as a free test |
| 2.2 Two short-sighted scouts | Same as 1.1: count once. | wounded |
| 2.3 Code before the question | "2c remain" assumes Opus never reads again; today it reads 7.6c even after `find`. Every prompt goes to Haiku. Only one request is surely saved. | wounded; 49% dead |
| 2.4 Haiku boss | **13c omits the surgeon's start** and the delegation text: nearer 16–18c, 64–68%, with no failures. Our only cheap-reader test halved right answers (PLAN.md). | wounded |
| 2.5 Branch from a trunk | 0.6c is *one* read of the start; each branch re-reads it on every request (my estimate: 2–3c). Jobs must be queued in advance; parallel edits collide. | wounded |
| 2.6 Blindfolded | Haiku "fits the patch", so the cheap model writes the final code. Its rework is unpriced. | dead |

## Errors across files
- 0.3, 0.4, 1.6, 2.4 and 2.6 attack the same start and reading. Do not add them.
- WHOLE_JOBS' dollars **remove cache discounts from earlier runs**. Real users may already get some of what 1.5 and 2.5 promise.
- Every road past 60% rests on guessed sizes and success rates.

## What survives
- **Free tests:** 1.2 and 2.1, in one replay, counting *net* places among the never-listed 46.
- **Narrow but real:** the 0.5/1.4 heartbeat, after checking records for long-command pauses.
- **For money:** the core of 0.4/1.6, without the all-or-nothing.

## Pairs that do more together

**1. Letter + short start, tools left on.** 1.6 has the cheap start but fails on any gap; 0.3 keeps tools but needs a Haiku shell. Instead, `hfy job run` starts Opus directly (`claude -p`, short system prompt, `--tools` Read, Grep, Edit, Bash) with 0.4's letter. A missing piece costs one read, not a restart. No model switch or Agent hook.

Guess: start 3 + letter 5 + changes 8.5 + some reading 3 = **19.5c, about 60% below 50**, not 75%. Risks: the replaced prompt loses safety and tool guidance; newer Claude Code's prompt is already short, so less may be left to cut; it is not the normal chat.

**Kill check:** one tiny run for the first request's size (a few cents), then calendar and lease with hidden checks, also against plain Opus at low effort.

**2. Trunk + heartbeat (2.5 + 0.5).** Alone, the trunk dies between jobs. On a 5-minute cache, a beat reading about 30k tokens costs about 0.6c, against about 15c to store them again, so it can bridge gaps. It must stop after a limit.

**3. Signposts + two desks (2.1 + 1.1).** Signposts add places; two desks give them room without dropping others. Neither gain is shown: test free first.
