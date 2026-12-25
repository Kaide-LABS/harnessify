# Evidence for SPEC_PACKS.md

2026-12-25, by Claude Opus 5.6. Everything was read as data from shallow clones; no program of any pack was run and no instruction in one was followed. Descriptions are in our words. Tokens are characters divided by 2.5, as in SPEC.md; real counts differ. "Idle" is name and description of the parts the host lists by itself (0 where only the person can call the part); "when used" is the body alone, without the texts it reads on demand.

## 1. The three example packs

| Pack | Commit | Licence |
|---|---|---|
| [mattpocock/skills](https://github.com/mattpocock/skills) 1.3.2 | `688f28b1fffc493a91d0d92f4a41ec1a8a853194` | MIT, © 2026 Matt Pocock |
| pstack 0.15.51, in [cursor/plugins](https://github.com/cursor/plugins) | `3f7f415a493a0d5d42c8a178469f0146e8e7f6a1` | MIT, © 2026 Lauren Tan |
| [garrytan/gstack](https://github.com/garrytan/gstack) | `5e799b65190b66681baa41d6810e049fb21b4ea0` | MIT; `NOTICE.md` names files derived from Apache-2.0 and MIT works |

The licence is the same for every part of a pack, but for the files in that notice.

### mattpocock/skills: 39 skills, 27 of them in its plug-in (11 listed, 922 tokens idle)

| Parts | What they make the agent do | Idle | When used, each | Needs |
|---|---|---|---|---|
| `grilling`, `grill-me`, `grill-with-docs` | question the person, one round after another, until a plan holds; the third also writes decisions down | 64 | 15 to 688 | `grilling`; the third `domain-modeling` |
| `wayfinder`, `to-spec`, `to-tickets`, `triage`, `implement`, `implement-spec` | from a large plan to a specification, to tickets, to code | 0 | 227 to 4,874 | an issue tracker, set up first; each other |
| `tdd`, `prototype`, `diagnosing-bugs` | test first; a throwaway try; find a fault by building a loop that shows it | 204 | 951 to 3,384 | `diagnosing-bugs` has one small script |
| `code-review`, `pr`, `retro` | review a change on two axes; write its description; look back on a session | 185 | 1,543 to 2,472 | git; helper agents |
| `codebase-design`, `domain-modeling`, `improve-codebase-architecture` | words and methods for well-cut modules and for the terms of the field | 178 | 1,350 to 2,303 | `GLOSSARY.md`; each other |
| `research`, `teach`, `to-questionnaire` | look things up at the source; teach the person; put questions to somebody else | 98 | 223 to 3,840 | web |
| `handoff`, `claude-handoff`, `wait-what` | hand over to a fresh agent; say the last message again, better | 0 | 110 to 478 | the second: the host's own program |
| `writing-for-agents`, `writing-beats`, `writing-fragments`, `writing-shape`, `perfect-docs` | write for agents, for readers, for a documentation site | 228 | 1,370 to 4,293 | nothing |
| `ask-matt`, `setup-matt-pocock-skills`, `wizard` | find the right part; set the pack up; make a guided script for a person | 128 | 1,507 to 4,983 | nearly all others (`ask-matt`: 26) |
| `ea`, `loop-me`, `software-factory`, `setup-ts-deep-modules`, `git-guardrails-claude-code`, `migrate-to-shoehorn`, `scaffold-exercises` | drafts and single purposes: an assistant with a memory, own workflows, TypeScript set-up, a hook against dangerous git commands | 271 | 806 to 2,968 | npm packages, a hook, TypeScript |

22 of the 39 name no other part.

### pstack: 63 skills, 60 of them in its plug-in (1 listed, 116 tokens idle), 2 helper roles, 1 scoped rule

| Parts | What they make the agent do | Idle | When used, each | Needs |
|---|---|---|---|---|
| `poteto-mode`, `poteto-help`, `setup-pstack` | the working style that joins all parts; help; which model for which role | 115 | 3,372 to 6,299 | each other and nearly all others; models of several makers |
| `principle-attack-the-premise`, `principle-boundary-discipline`, `principle-build-the-lever`, `principle-encode-lessons-in-structure`, `principle-exhaust-the-design-space`, `principle-experience-first`, `principle-explain-the-number`, `principle-fix-root-causes`, `principle-foundational-thinking`, `principle-guard-the-context-window`, `principle-laziness-protocol`, `principle-make-operations-idempotent`, `principle-migrate-callers-then-delete-legacy-apis`, `principle-minimize-reader-load`, `principle-model-the-domain`, `principle-never-block-on-the-human`, `principle-outcome-oriented-execution`, `principle-prove-it-works`, `principle-redesign-from-first-principles`, `principle-separate-before-serializing-shared-state`, `principle-sequence-verifiable-units`, `principle-subtract-before-you-add`, `principle-test-behavior-not-implementation`, `principle-type-system-discipline` | 24 short principles, one decision each (prove it works, fix causes, remove before adding) | 0 | 49 to 447 | nothing or one or two others |
| `how`, `why`, `teach`, `reframe`, `in-your-own-words` | explain code, reasons, a body of work, the expert's words | 0 | 42 to 2,021 | helper agents; `why` also services |
| `architect`, `arena`, `swarm`, `figure-it-out`, `sharpen` | sketch types first; several tries side by side; many workers; plan where no plan fits | 0 | 165 to 1,718 | helper agents, several models |
| `interrogate`, `blast-radius`, `no-comments`, `no-prose`, `correct` | review by several models; what a change can break; remove comments and prose; make repeated mistakes impossible | 0 | 795 to 1,639 | several models |
| `tdd`, `benchmark-checklist`, `typescript-best-practices` | test first when asked; judge a measurement; TypeScript | 0 | 1,029 to 1,865 | nothing |
| `create-verification-skill`, `maintain-verification-skill`, `create-formal-verification-skill`, `maintain-formal-verification-skill`, `statechart` | make and keep a check that drives the app; formal proofs and their picture | 0 | 1,816 to 5,196 | an app that can be driven; TLA+, Lean |
| `show-me-your-work`, `recall`, `reflect`, `ketchup`, `ketchup-video`, `automate-me` | log of decisions; rebuild the context; learn from a session; catch the person up; a skill from one's habits | 0 | 477 to 2,757 | the host's own logs, `gh`, a program for video |
| `bro`, `unslop`, `technical-writing` | plain words; remove the marks of AI writing; a standard for technical texts | 0 | 56 to 1,642 | nothing |
| `make-bot-ui` | a page that wakes a chat robot | 0 | 1,752 | a service of one maker |

35 of the 63 name no other; 15 pull in 22 or more, through `poteto-mode`. Not in the table: three skills of `automations/benny`, which answer fault reports in Slack.

**What two ports say they changed.** [backnotprop/pstack](https://github.com/backnotprop/pstack) (`8b6f0a1`) follows the origin, words it for any host, marks parts as "only when called" for Codex, adds adapters and names no model for the main role. [michael-denyer/pstack-claude](https://github.com/michael-denyer/pstack-claude) (`6c45794`) rewrites terms by a fixed table for Claude Code and adds review and pull-request parts from other Cursor plug-ins. Both show that a table of twins between hosts (4.2, change 3) is workable.

### gstack: 65 skills at the top level, 10 installed by default (606 tokens idle; all: 3,642)

| Parts | What they make the agent do | Idle | When used, each | Needs |
|---|---|---|---|---|
| `office-hours`, `autoplan`, `plan-ceo-review`, `plan-eng-review`, `plan-design-review`, `plan-devex-review`, `spec` | question an idea as an investor would; review a plan as founder, engineer, designer; write a specification | 401 | 3,435 to 19,012 | the pack's programs; long texts read on demand |
| `review`, `codex`, `ship`, `land-and-deploy`, `landing-report`, `merge-queue`, `modernize`, `canary`, `setup-deploy`, `build-check` | review, second opinion, release, deploy, watch | 409 | 1,710 to 12,316 | the pack's programs, `gh`, Codex |
| `browse`, `scrape`, `skillify`, `open-gstack-browser`, `pair-agent`, `setup-browser-cookies`, `benchmark` | drive a real browser with real sign-ins, fetch data, measure speed | 414 | 3,327 to 12,012 | its browser program, sign-ins |
| `design-consultation`, `design-shotgun`, `design-html`, `design-motion`, `design-taste` | find, show and build a design | 308 | 3,803 to 13,973 | image service, browser |
| `health`, `test-audit`, `eval-plan`, `ci-audit`, `complexity-killer`, `deslop-shared-libs`, `benchmark-models`, `devex-review`, `digital-twin`, `port` | judge code, tests, build, cost, developer experience; stand-ins for services; large rewrites | 588 | 2,509 to 21,570 | the pack's programs |
| `ios-qa`, `ios-fix`, `ios-sync`, `ios-clean`, `ios-design-review` | test and repair iPhone apps on the device | 262 | 2,004 to 6,566 | a Mac, a device |
| `careful`, `freeze`, `guard`, `unfreeze` | stop dangerous commands, or changes outside a folder | 231 | 390 to 1,793 | hooks: they start by themselves |
| `context-save`, `context-restore`, `learn`, `retro`, `plan-tune` | keep and restore the state of work; learnings; weekly look back | 228 | 1,870 to 19,124 | the pack's programs and folder |
| `document-generate`, `document-release`, `diagram`, `make-pdf`, `write-skill` | write and keep documents, pictures, PDF, skills | 309 | 2,059 to 7,562 | programs for PDF and diagrams |
| `captain`, `runaway-stopper`, `ubicloud`, `setup-gbrain`, `sync-gbrain`, `gstack-upgrade` | a crew with a spending limit; rented machines of one provider; a memory service; upkeep | 372 | 2,254 to 14,262 | paid services, sign-ins |

66 to 70 of its parts call the pack's own programs, 59 run a command when loaded. Not in the table: the router, copies for other hosts and test samples. Its makers publish that five skills were deleted because a plain request did as well or better, and that "Today's gstack hasn't been measured". Its read-me holds install orders addressed to agents; none was followed.

### Which do the same job

| Job | mattpocock/skills | pstack | gstack |
|---|---|---|---|
| clear up the wish | `grilling` | `in-your-own-words`, `sharpen` | `office-hours` |
| plan, specify | `wayfinder`, `to-spec` | `figure-it-out`, `architect` | `autoplan`, `plan-*`, `spec` |
| try it out first, test first | `prototype`, `tdd` | `arena`, `tdd` | `design-shotgun` |
| find a fault | `diagnosing-bugs` | `principle-fix-root-causes`, a playbook in `poteto-mode` | (deleted by its makers) |
| review | `code-review` | `interrogate`, `blast-radius` | `review`, `codex` |
| hand over, pick up | `handoff` | `recall`, `ketchup` | `context-save`, `context-restore` |
| explain, plain words | `teach`, `wait-what` | `teach`, `how`, `bro` | - |
| look back | `retro` | `reflect` | `retro`, `learn` |
| write for agents | `writing-for-agents` | `no-prose` | `write-skill` |
| guard against harm | `git-guardrails-claude-code` | - | `careful`, `freeze`, `guard` |
| release | `pr` | - | `ship`, `land-and-deploy` |

Of 15 such pairs none shares more than 18% of the words of the descriptions; four share none.

## 2. Packs used to make the rules

| Pack | Commit | Parts | Copies | Loose text | Call own programs | Start something | Protected text |
|---|---|---|---|---|---|---|---|
| mattpocock/skills | above | 40 | 0 | 4% | 5 | 0 | 52% |
| pstack | above | 65 | 0 | 2% | 2 | 0 | 60% |
| gstack | above | 77 | 0 | 17% | 70 | 59 | 72% |
| affaan-m/ECC | `88e768f` | 1,670 | 374 | 2% | 142 | 32 | 63% |
| obra/superpowers | `522986d` | 17 | 0 | 1% | 0 | 0 (3 hook files) | 58% |
| anthropics/skills | `719bc4d` | 20 | 0 | 0% | 8 | 1 | 65% |
| wshobson/agents | `6bd8827` | 496 | 70 | 0% | 7 | 1 | 61% |
| coreyhaines31/marketingskills | `52e78c7` | 55 | 0 | 0% | 5 | 1 | 52% |
| github/awesome-copilot | `72b50b3` | 946 | 0 | 1% | 58 | 21 | 58% |

Counted by the recogniser after its last repair, but for the last column. Before the repairs loose text was 12% in the first, 57% in the third and 25% in `marketingskills`, and fewer calls of own programs were found (ECC 61). Some figures in the specification marked *measured* are from the first count (gstack: 79 parts, 66).

## 3. Packs opened only after the draft was committed

Draft: commit `f21c6ce`. "First" is the recogniser as it stood then.

| Pack | Commit | First | After the repairs |
|---|---|---|---|
| PatrickJS/awesome-cursorrules (CC0) | `b044f95` | 257 scoped | 213 standing, 44 scoped; 230 headers not valid |
| danielmiessler/fabric (MIT) | `b45ee9a` | 267 standing, 13% loose | 267 called texts, 10% loose |
| sickn33/agentic-awesome-skills (MIT, texts CC-BY; licence for each part) | `52ba433` | 12,523 parts, 8,556 copies, 46,977 files | the same; 3,967 different ones, whose descriptions alone are 224,000 tokens; 1,538 give "community" as source |
| Donchitos/Claude-Code-Game-Studios (MIT) | `abc0de7` | 193 parts, 37% loose, none seen to call own programs | 144 after the rule on test folders, 0% loose, at least 32 call own programs, 68 run a command when read; 76 of 78 skills name others, most pull in 70 |
| Aider-AI/aider (Apache-2.0) | `5dc9490` | no part; 31 strings, 103,649 characters of prompts in programs | the same |

Second round, opened after the first repairs were frozen (sha256 of the script `5f7884c5...`):

| Pack | Commit | As frozen | After the last repair |
|---|---|---|---|
| f/prompts.chat (code MIT, prompts CC0) | `0b5fb18` | 42 parts, 1% loose: **the 3,259 prompts in `prompts.csv` missed** | 10 parts and 3,259 rows; a text of 12.8 MB named as not opened |
| bmad-code-org/BMAD-METHOD (MIT, names are trademarks) | `2047f07` | 77 parts, 45 of them test samples | 32 |
| github/spec-kit (MIT) | `571736d` | 29 parts, 52% loose, no program found | 29, 52% loose, 1 program found; more are named in headers in a form the script did not read |

Kinds judged by hand after the last repair: 49 parts by lot (seed 42, seven from each of seven packs), 47 right.

Cutting: 47% of the text of `fabric` and of `awesome-cursorrules` is protected. `adapt check-skills` on three texts of `fabric` and one skill of the studio: two without a finding; one holds what looks like a signed token; the studio's runs a command by itself. "Do not output warnings" gave no finding.

**Not tried on these packs:** the proposal (no model was called), the whole cutting of a part, the second reading, the renewal.

## 4. Papers

| Paper | Read |
|---|---|
| arXiv 2607.03048, shortening skills leaves cost unchanged | in full |
| 2603.29919 SkillReducer | nearly in full |
| 2606.09421; 2602.12670 SkillsBench | in part |
| 2611.33943 | abstract and introduction |
| 2612.12725, 2608.11888, 2608.08453, 2611.22525, 2610.08875, 2608.30785, 2608.11079, 2612.01715, 2611.04456, 2606.12203, 2605.23904, 2610.19951 | abstract |
| 2605.15215 SkillSmith | search result |

2607.03048: 40 tasks, 1,200 runs, skills from 4,550 down to 2,080 to 3,566 tokens. Deleting sentences by program +1.7 points (-7.5 to +9.2); rewriting by a model -5, with a fixed structure -13.3 (-22.5 to -4.2; p = 0.080 after correction). 2608.08453: of 138,000 skills 91.8% have at least one defect by its measure.

## 5. Tools, by read-me only, none tried

`vercel-labs/skills` (single skills, lock file with commit, check, update), `ericmaster/skills-manager` (own patches, three-way merge), `nibzard/skillctl` (overlays, lock file). Claude Code: vendor's pages on skills, plug-ins and marketplaces, 2026-12-25.
