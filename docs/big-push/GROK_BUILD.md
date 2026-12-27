# How Grok Build finds code (read, not run)

**There is little to learn.** Grok Build has no special search model and no ranked search. The main model (by default the large Grok 4.6) searches for itself with plain text search, file listing and file reading, as often as it likes. It has a "code map" of definitions and uses, but that serves app screens, not the model.

## Which model does what
| Job | Default in the code | Where |
|---|---|---|
| Main work, including search | grok-4.6, high effort | `models/default_models.json:2,18` |
| Explore and plan helpers | same as main, unless set otherwise | `agent/config.rs:1440`; `pager/docs/user-guide/16-subagents.md:283-287` |
| First session title / later titles | grok-4.6 / main | `shell/config/mod.rs:618-621`; `shell/session/acp_session_impl/side_call.rs:139-149` |
| Turn summaries and recaps | grok-4.5 | `shell/util/config/resolve/turn_summary.rs:4`, `session_recap.rs:4` |
| Suggesting your next message | a small fast Grok | `…/resolve/prompt_suggest.rs:211` |
| Compaction (shortening a long chat) | main | `shell/session/compaction.rs:139-146` |
| Writing and tidying memories | main, at lower effort | `…/acp_session_impl/memory_capture.rs:293-305`, `memory_dream.rs:507-515` |
| Memory "embeddings" (search by meaning) | none | `config-types/src/memory.rs:251-259` |

xAI's server or your settings can replace most of these (`models/src/lib.rs:7`, `memory.rs:723-727`). What the server really sends cannot be known from the source. (Short paths are under `crates/codegen/xai-grok-…/`, mostly inside `src/`.)

## "Where is X?", step by step
1. The main model gets the question with tools: shell, read, list, search, start a helper (`agent/config.rs:256-281`).
2. It chooses: search itself, or send an explore helper. The helper's definition gives read, list and search (`agent/config.rs:360-368`); the manual says shell too (`16-subagents.md:66`).
3. It guesses words and searches. Results are not ranked and their order can vary (`tools/computer/content_search.rs:18-22`). By default at most 200 lines; a cut is announced as "at least N" (`tools/implementations/grok_build/grep/mod.rs:167,172`, `card.rs:319-330`). Nothing found gives only "No matches found" (`card.rs:99-101`).
4. It reads files, up to 1,000 lines at a time (`…/grok_build/read_file/mod.rs:66-69`), (a helper is told to make several calls at once) (`crates/common/xai-tool-types/src/task.rs:1176`), and repeats until it can answer.

If language servers are set up, it also gets their "find definition and uses" tool (`agent/builder.rs:802-805`). The recursive-search blocker is an example script that protects memory use (`hooks/examples/hooks/bin/no-recursive-grep-guard.py`).

**They do well:** the searcher can follow a lead after reading it. **We do better:** ranked results, a cheap model instead of the large one, and printed lines checked as current. Neither side's quality or cost was compared.

## The code map
It parses Rust, TypeScript, JavaScript, Go and Python (`codebase-graph/src/languages/mod.rs:34-40`), in parallel; the source states no timings. It is refreshed on file changes, at start and after git moves (`index_manager.rs:11-25,1284-1360`; `workspace/src/fs_notify.rs:177`). Uses are matched by name only (`scope_graph/graph.rs:1181-1216`). It answers app requests (`shell/extensions/code_nav.rs:182-277`), and their own terminal app switches that off (`pager/acp/mod.rs:311`).

**Free test of the idea** on our four used-up question sets, with stored cheap-model answers: 120 questions, 351 places, 87 not on our first list of about 70 pieces. I used our own index and name matching, not Grok's parser.

| Extra pieces added | 10 | 20 | 40 |
|---|---:|---:|---:|
| Missed places gained: our next-best pieces | 5 | 10 | 18 |
| Gained: pieces linked by definition or use | 10 | 13 | 13 |
| Lost if the weakest listed pieces make room | 9 | 18 | 44 |

All links together (about 150 pieces) reach only 20 of the 87. Ten linked pieces could add up to 10 places (3 in 100), but swapping them in nets about one. I chose the best of several variants after seeing results, so this flatters the idea. Whether the cheap model would then pick those places is untested.

## Worth taking over
Nothing now. The one weak lead is adding 10 linked pieces without removing any: at most 5 places more than simply lengthening the list, for a longer prompt, a small change and one paid test. An idea carries no licence duty; copying code would (Apache-2.0: keep licence and notices, mark changes).

WORTH TAKING OVER: nothing

## Correction added later
The report above read only the open-source terminal version (snapshot of 29 September 2026). The desktop product Grok Build (docs.grok.com/build/agents-window) is documented to have more: "Instant Grep" (a local index for exact search; no embeddings stored), an Explore helper that runs on "a faster model" and makes many searches side by side, and another official page says that it also searches "by meaning". So "nothing worth taking over" holds for the terminal version only.
