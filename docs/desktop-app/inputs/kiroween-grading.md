# Kiroween 2026: grading of 56 public repositories

Graded 2026-12-01 against the official rules in `kiro_devpost.md` (Requirements, Project and Submission Requirements, "New Projects Only", section 6 Judges & Criteria). Sources: `docs/kiroween-deep-dive.md`, the raw per-repository JSON, and read-only `gh api` spot checks. Nothing was run, installed, edited or posted.

## 1. How the grading was done, and its limits

**Stage One (pass/fail, as the rules define it).** The rules ask whether the project "reasonably fits the theme and reasonably applies the required tools featured in the Hackathon".
- **PASS** means the README claims a Kiroween category, or the spooky or resurrection framing is plain, and `.kiro` holds real Kiro work.
- **UNKNOWN** means no category is claimed and the theme is not plain, or the Kiro evidence is undercut by the repo's own text (for example "prepared by Codex").
- **FAIL** means there is no app, or no `.kiro` at all.

**Hard eligibility facts.** Each is marked PASS, RISK or UNKNOWN (FAIL only where the API shows it plainly).
- **Start date:** the true first commit of all 56 repos was fetched with `gh api` (last page of `/commits`). Every first commit falls between 2026-10-31 and 2026-12-01, so no repo has visible history before 2026-10-30. RISK is used where the repo itself discloses pre-existing work, or where the history is a single bulk drop that cannot show the build happened in the period.
- **Licence:** `license` field from the GitHub API.
- **.kiro:** present at root, and not ignored by `.gitignore`, including sub-folders.
- **App:** a hosted link in the README or homepage. UNKNOWN if absent, because the Devpost form may hold it. RISK if the README says placeholder or in progress.
- **Video:** a YouTube link in the README. UNKNOWN otherwise, because the video lives on the Devpost form.
- **Write-up:** a Kiro usage document in the repo. The Devpost write-up itself is not visible.

**Stage Two.** Each of the five criteria is scored out of 10 using the official wording.
- **Potential Impact (I)** and **Innovation/Idea (N)** are scored from the README's problem statement and product description.
- **Technological Implementation (T)** counts real `.kiro` evidence:
  - non-empty specs with tasks that match the code
  - steering files
  - hooks with valid triggers
  - MCP config
  - custom agents
  - powers and skills
  - property-based tests (PBT)
  - a Kiro usage log
  - commits that mention Kiro

  Two things lower T: hooks with non-standard triggers that may never fire, and the repo's own admissions that another tool wrote the spec or code.
- **Design (D)** is scored from what is checkable without running anything: a live link, test and e2e suites, CI, and whether the README calls the product complete or partial. **Polish was not seen. Every D score is low confidence.**
- **Presentation (P)** is **not assessable from the repository.** No video was watched, so P is left blank.

**Totals.** Each repo gets the sum of four criteria (out of 40) and a /50 range (sum + 0 to sum + 10, the unscored Presentation band). The ranking uses the /40 sum.

**Limits.** No demo video was watched. No repository code was run and no live app was opened. Impact and innovation rest on README claims. Spec-to-code fidelity was checked only through task tick-boxes and commit messages, not by reading code. The `.kiro` file texts in the raw data are capped at 4,000 characters each.

## 2. All 56 repositories

Key: Date = new-project rule, Lic = licence, Kiro = `.kiro` at root and not ignored, App = working app indicated, Vid = demo video, WU = Kiro write-up in the repo. I/T/D/N out of 10; P = not assessable. Conf = confidence (L/M/H).

| # | Repository | Category (claimed) | Stage One | Date | Lic | Kiro | App | Vid | WU | I | T | D | N | P | Sum /40 | /50 range | Conf |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Zee7X/gitgochi | Resurrection | PASS | PASS | PASS | PASS | PASS | PASS | PASS | 5 | 9 | 7 | 7 | n/a | 28 | 28-38 | M |
| 2 | teehihi/scam-maze | Frankenstein | PASS | PASS | PASS | RISK | PASS | UNK | UNK | 7 | 8 | 8 | 7 | n/a | 30 | 30-40 | M |
| 3 | Aelios-project/Aelios-desktop | not stated | UNKNOWN | RISK | PASS | PASS | UNK | UNK | PASS | 6 | 6 | 4 | 5 | n/a | 21 | 21-31 | L |
| 4 | pizzafeastbuddies/tritobol-token_optimizer- | not stated | UNKNOWN | PASS | PASS | PASS | UNK | UNK | PASS | 5 | 5 | 4 | 3 | n/a | 17 | 17-27 | L |
| 5 | Lathedottech/Lathe | Skeleton Crew | PASS | PASS | PASS | PASS | RISK | UNK | PASS | 5 | 7 | 2 | 6 | n/a | 20 | 20-30 | M |
| 6 | JamesHu6657/agent-mesh-kiroween | Frankenstein | PASS | PASS | PASS | PASS | UNK | UNK | PASS | 6 | 7 | 4 | 6 | n/a | 23 | 23-33 | L |
| 7 | Emmanuelmelvin/rest-in-peace | Resurrection | PASS | PASS | PASS | PASS | UNK | UNK | PASS | 5 | 6 | 5 | 8 | n/a | 24 | 24-34 | L |
| 8 | hufaei/EchoCore | Skeleton Crew | PASS | PASS | PASS | PASS | PASS | PASS | PASS | 5 | 8 | 8 | 8 | n/a | 29 | 29-39 | M |
| 9 | yarahmouni/cobol-coroner | not stated (Resurrection fit) | PASS | PASS (disclosed) | PASS | PASS | PASS | UNK | PASS | 8 | 9 | 7 | 8 | n/a | 32 | 32-42 | M |
| 10 | UBayouski/NecroCard | Resurrection | PASS | PASS | PASS | PASS | PASS | UNK | PASS | 5 | 8 | 7 | 7 | n/a | 27 | 27-37 | M |
| 11 | AustinChris1/erratum | not stated | UNKNOWN | PASS | PASS | PASS | PASS | UNK | PASS | 8 | 7 | 5 | 8 | n/a | 28 | 28-38 | L |
| 12 | kanzaler123/ghost-rehearsal | Costume Contest | PASS | RISK | PASS | PASS | PASS | UNK | PASS | 6 | 6 | 8 | 7 | n/a | 27 | 27-37 | M |
| 13 | vincigeek/spectre-scribe | Frankenstein | PASS | PASS | PASS | PASS | PASS | UNK | UNK | 4 | 6 | 6 | 5 | n/a | 21 | 21-31 | L |
| 14 | UBayouski/Candlewatch | Costume Contest | PASS | PASS | PASS | PASS | PASS | UNK | PASS | 6 | 8 | 8 | 6 | n/a | 28 | 28-38 | M |
| 15 | UBayouski/Grimsheet | Frankenstein | PASS | PASS | PASS | PASS | PASS | UNK | PASS | 4 | 8 | 8 | 8 | n/a | 28 | 28-38 | M |
| 16 | KasabuNikhilGoud/KIROWEEN-HACKATHON-2026 | Frankenstein | PASS | PASS | PASS | PASS | UNK | UNK | PASS | 6 | 6 | 3 | 5 | n/a | 20 | 20-30 | L |
| 17 | Isi1305/Kiroween-2026 | not stated | UNKNOWN | PASS | PASS | PASS | RISK | UNK | UNK | 3 | 4 | 3 | 5 | n/a | 15 | 15-25 | L |
| 18 | opentron-it-com/Kiroween2026 | Resurrection (spec only) | PASS | RISK | PASS | PASS | UNK | PASS | PASS | 5 | 4 | 5 | 4 | n/a | 18 | 18-28 | L |
| 19 | Manar-Elhabbal7/EngKid | Costume Contest | PASS | PASS | PASS | PASS | PASS | PASS | UNK | 6 | 3 | 7 | 5 | n/a | 21 | 21-31 | L |
| 20 | run58669-maker/hypercard-reborn | Resurrection | PASS | PASS | PASS | PASS | PASS | UNK | PASS | 4 | 7 | 6 | 6 | n/a | 23 | 23-33 | M |
| 21 | aasrithj/kiroween-hackathon-project | Costume Contest (spec) | PASS | PASS | PASS | PASS | PASS | UNK | UNK | 3 | 5 | 6 | 5 | n/a | 19 | 19-29 | L |
| 22 | tahatabassum/studydungeon | not stated (haunted dungeon) | PASS | PASS | PASS | PASS | PASS | PASS | PASS | 7 | 6 | 7 | 7 | n/a | 27 | 27-37 | M |
| 23 | muhammadghiffari/a11y-ghost-hunt | Costume Contest | PASS | PASS | PASS | PASS | RISK | RISK | PASS | 7 | 7 | 3 | 7 | n/a | 24 | 24-34 | L |
| 24 | rokeita/talkledger | Frankenstein | not scored | PASS | **FAIL** | PASS | UNK | UNK | UNK | - | - | - | - | - | INELIGIBLE RISK | - | H |
| 25 | homxh/haunted-domains | Costume Contest | PASS | PASS | PASS | PASS | RISK | RISK | UNK | 3 | 3 | 3 | 4 | n/a | 13 | 13-23 | L |
| 26 | homxh/haunted-earnings | Costume Contest | PASS | PASS | PASS | PASS | RISK | RISK | UNK | 5 | 3 | 3 | 5 | n/a | 16 | 16-26 | L |
| 27 | Nahuel990/kirogotchi | all three | PASS | PASS | PASS | PASS | PASS | UNK | UNK | 2 | 4 | 5 | 8 | n/a | 19 | 19-29 | L |
| 28 | Fuzzylucious/fridgeghost | Frankenstein | PASS | PASS | PASS | PASS | UNK | UNK | PASS | 6 | 4 | 3 | 3 | n/a | 16 | 16-26 | L |
| 29 | DmitriyTopka/tombstone | not stated (graveyard theme) | PASS | PASS | PASS | PASS | PASS | PASS | PASS | 7 | 9 | 6 | 8 | n/a | 30 | 30-40 | M |
| 30 | buptweixin/clippie | Resurrection | PASS | PASS | PASS | PASS | PASS | PASS | PASS | 5 | 4 | 6 | 6 | n/a | 21 | 21-31 | L |
| 31 | sayedrisat/carrysync-kit | Skeleton Crew | PASS (weak Kiro) | PASS | PASS | PASS | PASS | UNK | PASS | 6 | 3 | 6 | 6 | n/a | 21 | 21-31 | L |
| 32 | Tauwho/Dead-Air | Resurrection | PASS | PASS | PASS | PASS | PASS | PASS | PASS | 3 | 5 | 8 | 7 | n/a | 23 | 23-33 | M |
| 33 | youngmason1986/kekenow | Frankenstein | not scored | PASS | **FAIL** | PASS | UNK | UNK | UNK | - | - | - | - | - | INELIGIBLE RISK | - | H |
| 34 | dropjoin/frankenguard | Frankenstein | PASS | PASS | PASS | PASS | PASS | PASS | PASS | 7 | 5 | 7 | 7 | n/a | 26 | 26-36 | M |
| 35 | shunkat/sento-duck-explorer | not stated | UNKNOWN | PASS | PASS | PASS | PASS | UNK | PASS | 2 | 4 | 6 | 6 | n/a | 18 | 18-28 | L |
| 36 | Dan16ssd/ghost-signal | Resurrection | PASS | PASS | PASS | PASS | UNK | UNK | PASS | 8 | 7 | 4 | 7 | n/a | 26 | 26-36 | L |
| 37 | khlabib/Shongket | none | **FAIL** | PASS | PASS | PASS | **FAIL** | UNK | UNK | - | - | - | - | - | not scored | - | H |
| 38 | pradeeptrain9/graveyard | Costume Contest | PASS | PASS | PASS | PASS | PASS | UNK | PASS | 6 | 6 | 6 | 5 | n/a | 23 | 23-33 | M |
| 39 | deviouslove-ship-it/Evidence_RAG_Handoff | not stated | UNKNOWN | PASS | PASS | PASS | PASS (login) | UNK | PASS | 7 | 6 | 6 | 4 | n/a | 23 | 23-33 | L |
| 40 | winnpm/print-ready | Frankenstein | PASS | PASS (disclosed) | PASS | PASS | PASS | UNK | PASS | 7 | 7 | 6 | 7 | n/a | 27 | 27-37 | M |
| 41 | idle-logic/boo | not stated (ghost guide) | PASS | PASS | PASS | PASS | PASS | UNK | PASS | 7 | 9 | 7 | 7 | n/a | 30 | 30-40 | M |
| 42 | NaIWaniubi/echo-archive-kiroween-2026 | not stated | UNKNOWN | RISK | PASS | PASS | PASS | PASS | PASS | 5 | 3 | 7 | 7 | n/a | 22 | 22-32 | L |
| 43 | 4nthonyzz/the-lost-memory-club | Resurrection | PASS | PASS | PASS | PASS | UNK | UNK | UNK | 2 | 3 | 4 | 4 | n/a | 13 | 13-23 | L |
| 44 | rogerjeasy/afterglow | Costume Contest | PASS | PASS | PASS | PASS | PASS | UNK | PASS | 9 | 9 | 8 | 8 | n/a | 34 | 34-44 | M |
| 45 | Tradoooo/suture | Frankenstein | PASS | PASS | PASS | PASS | PASS | UNK | PASS | 7 | 8 | 7 | 8 | n/a | 30 | 30-40 | M |
| 46 | xujinhui2015/afterlight-bbs | Resurrection | UNKNOWN (Kiro) | PASS | PASS | PASS | PASS | UNK | PASS | 4 | 2 | 4 | 5 | n/a | 15 | 15-25 | M |
| 47 | its-spark-dev/HauntGraph | tag only | **FAIL** | PASS | PASS | **FAIL** | **FAIL** | UNK | **FAIL** | - | - | - | - | - | INELIGIBLE RISK | - | H |
| 48 | hufaei/ExitGhost | Costume Contest | PASS | PASS | PASS | PASS | PASS | UNK | PASS | 6 | 7 | 7 | 7 | n/a | 27 | 27-37 | M |
| 49 | igorbnd/skeleton-key | Skeleton Crew | PASS | PASS | PASS | PASS | PASS (1 of 2 apps) | UNK | PASS | 7 | 8 | 6 | 6 | n/a | 27 | 27-37 | M |
| 50 | MKhuiii/kiro-trickhunt | not stated | UNKNOWN | PASS | PASS | PASS | PASS | UNK | UNK | 7 | 5 | 7 | 5 | n/a | 24 | 24-34 | L |
| 51 | tradexy/reliquary | Skeleton Crew | PASS | PASS | PASS | PASS | PASS | UNK | PASS | 6 | 9 | 7 | 7 | n/a | 29 | 29-39 | M |
| 52 | RamSuryaCH/knock-twice | Resurrection | PASS | PASS | PASS | PASS | RISK | RISK | PASS | 9 | 8 | 4 | 9 | n/a | 30 | 30-40 | M |
| 53 | Chiru534/mindatlas-3d | Resurrection / Frankenstein | UNKNOWN (Kiro) | RISK | PASS | PASS | PASS | UNK | UNK | 5 | 2 | 5 | 4 | n/a | 16 | 16-26 | M |
| 54 | Divyanshu-kumar14/revenant | Resurrection | PASS | PASS | PASS | PASS | RISK | UNK | PASS | 7 | 7 | 2 | 6 | n/a | 22 | 22-32 | M |
| 55 | janganyaderrick-collabo/ledger-mortis | Costume Contest | PASS | PASS | PASS | PASS | RISK | UNK | UNK | 5 | 5 | 3 | 4 | n/a | 17 | 17-27 | M |
| 56 | Tradoooo/placard | Costume Contest | PASS | PASS | PASS | PASS | PASS | UNK | PASS | 8 | 9 | 8 | 7 | n/a | 32 | 32-42 | M |

### One line of evidence per score

Abbreviations: I = Impact, T = Kiro/Technological, D = Design, N = Innovation. "README:" quotes or paraphrases the repo README. T lines list what `.kiro` holds.

- **1 gitgochi.** I: a pet that tracks a repo's CI health; a fun signal more than a tool developers need. T: 6 spec folders with tasks 79/85 ticked, steering, `PostFileSave` poop-detector command hook, `settings/mcp.json`, `power-gitgotchi/`, fast-check properties P1-P6, `docs/KIRO_USAGE.md`, 15 Kiro commits. D: live site, e2e tests, CI. N: "a Kiro hook reports code smells as poop" ties the build tool to the product.
- **2 scam-maze.** I: trains people to spot scams across phone, SMS and QR code. T: 4 agents, 5 hooks (`Stop`-trigger review), 12 specs, 10 steering files, 3 skills, MCP; but 0 Kiro commits and no write-up file in the repo. D: live 3D game, 445 test files, CI and deploy. N: a first-person narrative maze for scam literacy. Risk: `.gitignore` ignores `.kiro/qa-output/`, a `.kiro` sub-folder, which the rules forbid.
- **3 Aelios-desktop.** I: a desktop runner for a cloud AI agent. T: 5 specs (95 tasks ticked, 43 open), 4 steering files with `fileMatch` inclusion, 1 test hook, no MCP. D: no live demo; installers. N: moderate. Risk: "Pre-existing work" section; first commit is a merged PR "(#65)", so the history came from elsewhere. Theme: no category, no spooky framing.
- **4 tritobol.** I: local prompt-token trimming. T: 1 spec, 4 steering files, 3 enabled `fileEdited` hooks, `docs/KIRO_EVIDENCE.md`. D: no hosted app. N: token optimisers are common. Theme: none claimed.
- **5 Lathe.** I: claimed agent software factory. T: 8 agent profiles, 11 specs, 6 steering files, 2 hooks, ADR on Kiro via ACP. D: README: "Pre-alpha... Proposed: Factory Engine... Workspace UI", so there is no working product. N: moderate.
- **6 agent-mesh.** I: coordinates CLI coding agents. T: 4 agents, 3 `runCommand` hooks (secret-scan, affected tests), 4 specs (34/34 tasks ticked), `docs/kiro-usage-log.md`, `mesh/adapters/kiro.py`. D: CLI only, no demo. N: a Frankenstein of agent CLIs.
- **7 rest-in-peace.** I: niche (BASIC for backends). T: 1 spec (22/22 ticked), 6 steering files, 3 `fileEdited` hooks, `docs/kiro.md`, 16 Kiro commits. D: playground and editor support, no hosted demo. N: README: "a 1975 BASIC... compiled to Go for production backends."
- **8 EchoCore.** I: audio SDK for games and building previews; niche. T: 3 agents, 3 hooks including a dangerous-command guard, 24+ skills, 3 specs, 9 steering files, fast-check PBT. D: SDK plus 2 live apps plus video, CI and npm publish. N: acoustic ray-probing SDK; the two apps meet the Skeleton Crew rule.
- **9 cobol-coroner.** I: README: "independent regression auditor for COBOL-to-Java migrations"; a real enterprise problem. T: 16 specs, 7 steering files, 5 hooks including `coroner-commit-gate`, MCP, `powers/coroner-audit`, 3 skills, an agent, a README section on PBT, `docs/KIRO_USAGE.md` with evidence. D: live at coroner.iqoba.com, Docker, deployment check. N: behaviour-preservation auditing of migrations. Date: pre-existing code disclosed in `docs/PREEXISTING_CODE.md`.
- **10 NecroCard.** I: a nostalgia tool. T: 12 specs, 5 steering files, 3 hooks (`PostFileSave` npm test), agent, MCP, fast-check, `KIRO_USAGE.md`. D: live on Render. N: HyperCard stacks from plain English. The same HyperCard idea as #20.
- **11 erratum.** I: insurer directory errors, citing a JAMA Health Forum study; checks listings against NPPES and OIG data. T: 4 hooks (`spec-to-properties`, `property-tests`, `wording-guard`), MCP tools, 1 spec, 3 steering files; repo created 2026-12-01 with 15 commits. D: live, but 1 test file. N: federal-record MCP tools. Theme: no category stated.
- **12 ghost-rehearsal.** I: venue staffing rehearsal. T: 12 specs, 1 hook, custom MCP server; but a spec says "Authored with Codex... not evidence of a Kiro session". D: live, 92 test paths, haunted-stage UI. N: discrete-event simulation as a theatre. Date RISK: the first commit is "Publish Ghost Rehearsal preview with documentation and Pages deployment".
- **13 spectre-scribe.** I: AI short-story relay; weak need. T: 4 agents, 7 steering files, 1 spec; the "hook" is a `.md` file, not a hook config; Kiro CLI commits. D: live on Vercel. N: multi-agent writing is common.
- **14 Candlewatch.** I: focus timer. T: 11 specs, 4 steering files, 4 hooks, a `costume-reviewer` agent, MCP, fast-check, `KIRO_USAGE.md`. D: live, unit, property and e2e tests. README: "The costume is the function." N: candle-as-clock is a known idea, well themed.
- **15 Grimsheet.** I: a game, so limited practical impact. T: 9 specs, 5 steering files, 3 hooks, agent, MCP, fast-check, 45 of 100 commits mention Kiro, `KIRO_USAGE.md`. D: live, playable, 102 test paths. N: README: "A roguelike where every monster is a formula."
- **16 Haunt (KasabuNikhilGoud).** I: memory for coding agents. T: 5 enabled hooks including `promptSubmit` recall, MCP, 3 specs with only 3/16 tasks ticked. D: no hosted app, 23 code files, 2 tests. N: agent memory is a crowded space.
- **17 Cursed Weather.** I: novelty. T: 2 specs, 3 steering files, 1 hook; README: "No Kiro IDE." D: README: "The link to the App will be here in February"; no tests. N: haunted TTS broadcast.
- **18 Ghostbook.** I: personal organiser. T: 1 spec, 3 steering files, 1 hook. D: video, Docker, no hosted app. N: low. Date RISK: README says it is "built on top of OpenTron's existing ingestion and retrieval stack"; 799 files arrived in 17 commits.
- **19 EngKid.** I: English for 4-8-year-olds. T: 1 spec file, 1 steering file, 3 hooks, 2 Kiro commits. D: live web app plus video, Flutter. N: moderate.
- **20 hypercard-reborn.** I: small. T: 1 spec plus `BLOCKED.md`, 4 steering files including an honest `kiro-usage.md`, a `preToolUse` pre-commit hook, fast-check. D: README: scope is "the flip action and nothing else"; a single offline file. N: shows the compiled script on the back of each card.
- **21 Nocturne Night.** I: an invitation page. T: 2 specs (29/29 ticked), 5 steering files, 1 hook, 1 Kiro commit. D: live, Capacitor wrappers. N: scroll-driven horror.
- **22 studydungeon.** I: students turn notes into a game. T: 21 specs, 10 steering files, 2 hooks; README: "Property-based tests found real bugs"; `docs/KIRO_WRITEUP.md` plus logs; no MCP or agents. D: live app, API on Render, video. N: notes to rooms and monsters.
- **23 a11y-ghost-hunt.** I: shows how inaccessible pages fail real users. T: 6 specs (0/113 tasks ticked), 6 hooks, agent, MCP, PBT. D: README: "Live app: TODO(you)", "Demo video: TODO(you)". N: violations shown as ghosts with impairment simulation.
- **25 haunted-domains.** I: domain snipers, a narrow audience. T: 1 spec, 1 steering file, 1 hook. D: no deploy (placeholder), 7 code files. N: low.
- **26 haunted-earnings.** I: 449 quote-verified SEC 10-Q findings, useful to analysts. T: 1 spec, 1 steering file, 1 hook. D: no deploy (placeholder). N: verbatim-quote evidence model.
- **27 kirogotchi.** I: README: "This costs money per look." T: 1 spec, 3 steering files, 2 hooks. D: live, 11 code files. N: a qubit on Amazon Braket decides whether the pet is alive.
- **28 fridgeghost.** I: food waste. T: 1 spec, 3 steering files, 1 hook file, `docs/KIRO_USAGE.md`. D: no tests, no hosted app. N: expiry trackers are common.
- **29 tombstone.** I: caps Kiro credit use per spec task. README: a 1.00 cap stopped at 1.17-1.37 credits against 4.13-5.83 without it. T: 7 lifecycle hooks (`PreToolUse`, `Stop`, task pre and post, and more), MCP `get_budget`, a Power, `KIRO_LOG.md`, `tests/test_dogfood_kiro.py`, 14 Kiro commits. D: live page plus video (2:50); a CLI tool. N: a Kiro extension that answers the brief "I wouldn't have imagined building this before Kiro".
- **30 clippie.** I: desktop assistant. T: 1 spec, 2 steering files; 2 hooks with non-standard triggers (`fileSaved`, `manual`) that may not fire. D: live demo plus video. N: Clippy brought back as a multimodal assistant.
- **31 carrysync-kit.** I: offline QR sync. T: 1 spec, 6 steering files, no hooks; `tasks.md`: "implementation recovered and verified by Codex". D: live demo, 2 apps. N: data exchange over QR with zero network.
- **32 Dead-Air.** I: entertainment. T: 2 specs (66/66 ticked), 5 steering files including rights and YouTube compliance, 1 hook, a Kiro Crew doc. D: live CRT site plus video, 55 tests. N: a TV network that reacts to what the viewer watched.
- **34 frankenguard.** I: guards payments proposed by AI agents. README: "no model in the decision path." T: 1 spec, 3 steering files, an agent `.md`; 2 hooks, one with a non-standard `preCommit` trigger. D: live plus video plus screenshots. N: an old-style rule engine checking an AI agent.
- **35 sento-duck.** I: game. T: 3 specs, 3 steering files, no hooks, 0 Kiro commits; Codex disclosed for later work. D: live 3D game, still in progress. N: bathhouse duck puzzle. Theme: no category, not spooky.
- **36 ghost-signal.** I: medication companion on button phones for older adults living alone. T: 2 agents, 5 hooks, MCP, 10 specs, 8 steering files, PBT on SMS segmenting, `docs/kiro-journal.md`. Concern: an auto-push hook commits and pushes on every save. D: no hosted demo; needs Twilio. N: SMS plus voice for old handsets.
- **38 graveyard.** I: dead-code cleanup for developers. T: 4 hooks, MCP, 1 spec (41/42 ticked), 3 steering files, 9 fast-check properties, `KIRO_NOTES.md`. D: live. N: a haunted graveyard UI over `knip` (disclosed).
- **39 Evidence RAG.** I: cited answers on Vietnamese legal documents. T: 10 specs, 3 steering files, 2 hooks, work-summary appendices. D: live behind a login, Tauri app. N: RAG is common. Theme: none.
- **40 print-ready.** I: README: "Will your 3D model print? Find out before you waste plastic." T: 9 specs (61/62 ticked), 4 steering files, 5 hooks including `guard-secrets`, MCP, "22 Hypothesis properties". D: live on sslip.io; homepage field reads "soon". N: PrusaSlicer plus a risk engine plus MCP. Date: disclosure section present.
- **41 boo.** I: README: "Switch software. Lose nothing." T: 13 specs, 11 steering files, 13 hook files, agent, MCP server with 9 tools, `powers/boo-migrate`, skills; README: PBT "caught three real layout bugs"; `docs/KIRO.md` answers each Devpost Kiro question. D: live on Netlify. N: migration with a proof that nothing was lost.
- **42 echo-archive.** I: an audio game for blind players. T: 1 spec, 2 steering files, 2 hooks, `submission/KIRO-USAGE.md`. D: live browser build plus Windows build plus video. N: sound-only deduction. Date RISK: one commit only, so the process cannot be seen.
- **43 lost-memory-club.** I: game. T: 2 specs (one marked "INITIAL DRAFT", 0/25 ticked), no steering or hooks. D: no hosted app. N: retro horror.
- **44 afterglow.** I: README: "The only app you can read when the grid dies"; public-safety use. T: 9 agent profiles, 13 hooks (deny dialers, deny publish or deploy, stop gate), 4 skills, MCP, 30 specs, 11 steering files, `docs/kiro/pbt-catches.md` and experiments docs. D: live with a guided tour and an outage simulation URL, 3 CI workflows. N: an offline blackout companion where "AI phrases; it never decides".
- **45 suture.** I: version control for Excel users. T: 2 agents, 4 hooks with valid `fileEdited` and `specTaskCompleted` triggers, MCP, a skill, 8 specs (43/45 ticked), 7 steering files, `KIRO_JOURNAL.md`, fast-check. D: live, 9 CI workflows. N: `isomorphic-git` over `.xlsx` with cell-level merge.
- **46 afterlight-bbs.** I: neighbourhood bulletin board. T: requirements file "prepared by Codex" and "does not mean Kiro has executed it"; 1 steering file. D: live prototype, 9 code files. N: a dial-up-era BBS brought back.
- **48 ExitGhost.** I: evacuation rehearsal for event venues. T: 3 agents, 2 hooks, about 12 skills, 1 spec, 3 steering files, PBT (conservation of spirits), `docs/kiro-verification.md`. D: live, static. N: crowd simulation as a haunting.
- **49 skeleton-key.** I: privacy-first record keeping (immigration documents). T: privacy-auditor agent, 8 hooks, MCP, 4 specs, 12 steering files, `docs/kiro-usage-log.md`; 0 Kiro commits; 197 commits on 2026-11-30 and 12-01. D: one of the two apps is live. N: "your own folder is the database".
- **50 trickhunt.** I: scam checking in English and Vietnamese. T: 22 specs (85/86 ticked), 10 steering files, but no hooks, MCP or agents; fast-check. D: live. N: overlaps #2 and common scam checkers. Theme: tag only.
- **51 reliquary.** I: tamper-evident audit evidence. T: 2 agents, 3 hooks including `security-on-write`, `.kiro/powers/anchora` (POWER.md, mcp.json, steering), MCP, `test:pbt` at 1,000 runs, a generated Kiro audit bundle, evidence and journal docs. D: live Seal and Witness apps plus an offline verifier. N: a reusable evidence core.
- **52 knock-twice.** I: README: "A two-way conversation bridge for deafblind people." T: 3 agents, 8 hooks (`pbt-on-core-save`, `guard-secret-files`), `powers/morse-haptics`, MCP, 2 specs (81/81 ticked), 7 steering files, `KIRO_USAGE.md`. D: README `[LIVE_URL]` and `[YOUTUBE_URL]` are placeholders. N: speech to Morse vibration and taps back to voice.
- **53 mindatlas-3d.** I: legacy JS security fixes. T: hook `resurrection-validator.json` uses the non-existent trigger `on_resurrect`; design says it "was written after the fact"; 1 steering file. D: live, 2 tests. N: low. Date RISK: the first commit is "complete MindAtlas 3D Frankenstein master build", and the repo name does not match the product.
- **54 revenant.** I: volunteers turn boxes of photos into archives. T: agent, 3 hooks, MCP, 4 specs, 4 steering files, `docs/kiro-log.md`; commits mark work "authored outside Kiro". D: README: "Status: build in progress"; no live link. N: moderate.
- **55 ledger-mortis.** I: personal finance. T: 4 specs, 6 steering files, 2 hooks, 0 Kiro commits. D: README: only "Module 0 foundation... and the Module 1 import parsers". N: low.
- **56 placard.** I: README: "Deleting a secret from your code doesn't delete it from your history"; refuses to purge until the secret is rotated. T: agent, 4 hooks, MCP, a skill, 6 specs, a `kiro-guard.yml` CI checker, `KIRO_JOURNAL.md`, fast-check. Caveats: hooks use triggers `turn_end`, `task_end` and `file_save`, not standard names; 97 tasks still open. D: live, 543 tests, 8 workflows. N: a haunted manor over git secret history.

## 3. Top 10 among Stage One PASS

Ranked by the four-criterion sum out of 40. Presentation is unscored, so any of these could move by up to 10 points.

| Rank | Repo | Sum /40 | Why |
|---|---|---|---|
| 1 | rogerjeasy/afterglow | 34 | Richest Kiro set in the field (agents, deny-hooks as safety gates, skills, MCP, 30 specs, PBT catches log). A credible public-safety problem and a live app with a guided tour. |
| 2= | yarahmouni/cobol-coroner | 32 | A real enterprise audience (COBOL migration). Hooks gate commits on the product's own audit result, plus a power, MCP, PBT and a live deploy. Pre-existing code disclosed. |
| 2= | Tradoooo/placard | 32 | A concrete security problem, 543 tests, live, and a Kiro guard in CI. Docked a little because hook triggers may be non-standard and 97 tasks remain open. |
| 4= | teehihi/scam-maze | 30 | The largest product (3D game, 445 tests) with agents, hooks and MCP. Weak Kiro trail (0 Kiro commits); `.kiro` sub-folder ignored is a rules risk. |
| 4= | DmitriyTopka/tombstone | 30 | Built for Kiro users, with measured results and a full hook lifecycle plus MCP and a power. A strong "only with Kiro" story. |
| 4= | idle-logic/boo | 30 | Every Kiro feature used, an MCP server and a power shipped for other users, and PBT that caught real bugs. |
| 4= | Tradoooo/suture | 30 | A novel use of `isomorphic-git` on `.xlsx`, valid hook triggers, a journal, PBT and 9 CI workflows. |
| 4= | RamSuryaCH/knock-twice | 30 | The highest impact and novelty for deafblind users and a strong Kiro set (power, agents, 8 hooks). Design is held down because there is no live app or video yet. |
| 9= | hufaei/EchoCore | 29 | A clean Skeleton Crew fit (SDK plus two live apps plus video). Strong agents and skills; no MCP. |
| 9= | tradexy/reliquary | 29 | Skeleton Crew with a custom Kiro power and MCP, PBT at 1,000 runs, and two live apps. |

Close behind at 28: gitgochi, Candlewatch, Grimsheet. erratum (28) would place here too, but its Stage One theme is UNKNOWN.

## 4. Repositories that fail a hard rule or Stage One

| Repo | Rule |
|---|---|
| rokeita/talkledger (#24) | No open-source licence: API `license: null`, no LICENSE file at root. Rule: "must be public and open source by including an open source license file." |
| youngmason1986/kekenow (#33) | No licence (API null, no LICENSE file). Also only 2 commits and no tests. |
| its-spark-dev/HauntGraph (#47) | No `/.kiro` directory and no code; root holds only LICENSE and README. Fails the `.kiro` rule and Stage One. |
| khlabib/Shongket (#37) | Stage One FAIL: no application. The repo holds one steering file and a one-sentence README. |

Not ineligible, but at risk under the rules:
- **New Projects Only (disclosure or unverifiable history):** #3 Aelios (pre-existing work, imported PR history), #18 Ghostbook (built on OpenTron's existing stack), #12 ghost-rehearsal (bulk first commit; a spec admits it was authored with Codex), #42 echo-archive (one commit), #53 mindatlas-3d (bulk drop; design written after the fact).
- **.kiro sub-folder ignored:** #2 scam-maze (`.kiro/qa-output/`).
- **"Insufficient use of Kiro" (judges' discretion):** #46 afterlight-bbs and #31 carrysync-kit, where the repo says Codex prepared or implemented the work; #53 mindatlas-3d.
- **Working app not shown:** #5 Lathe (pre-alpha), #17 (link "in February"), #23 and #52 (TODO or placeholder links), #25 and #26 (Pages URL placeholder), #54 (build in progress), #55 (Modules 0 and 1 only).
- **Skeleton Crew needs two separate app folders:** #49 links only one live app. #31 and #51 appear to meet the rule; not verified folder by folder.

Totals: 4 repos fail Stage One or a hard rule (#24, #33, #37, #47). 10 more are Stage One UNKNOWN (#3, #4, #11, #17, #35, #39, #42, #46, #50, #53).

## 5. Patterns

**What the strongest entries do with Kiro.**
- **Hooks enforce the product's own rules, not just "run tests on save".** Examples: the Coroner commit gate replays the audit certificate; afterglow's deny-dialers and deny-publish hooks; tombstone's `PreToolUse` credit cap; placard's redaction guard; suture's vocabulary and fidelity checks.
- **They ship Kiro extensions as part of the product.** A custom MCP server plus a Power that other Kiro users could install: cobol-coroner, boo, reliquary, tombstone, gitgochi, knock-twice.
- **Many specs with tasks ticked to match commits, plus a dated log.** Examples: `KIRO_JOURNAL.md`, `docs/kiro-log.md`, `pbt-catches.md`. Several write-ups answer the Devpost Kiro questions one by one (boo `docs/KIRO.md`).
- **PBT is tied to stated invariants, with written "what it caught" evidence:** afterglow, boo, studydungeon, print-ready.
- **Custom agents have narrow roles:** privacy red team, accessibility auditor, Morse timing expert.

**What they lack.**
- **No visible demo video** in most top repos. Only EchoCore and tombstone link one. Presentation is 20% of the score and cannot be judged from here.
- **Thin Kiro trail in git** for some. scam-maze and skeleton-key have 0 commits mentioning Kiro; afterglow has 3 in 200+. Judges "should never have to hunt for proof".
- **Hook configs that may not run.** Non-standard triggers (`turn_end`, `preCommit`, `on_resurrect`, `fileSaved`) and a hook written as Markdown. Evidence that looks complete may be inert.
- **Mixed tools.** At least seven repos credit Codex or Claude Code for parts of the work. That is allowed, but it weakens the "thoroughly uses Kiro" score unless the split is explained.
- **Unfinished deploys.** knock-twice, the strongest idea, has placeholder live and video links three days before the deadline.

## 6. What this grading cannot tell us

1. **Presentation (20%).** No video was watched. Every total could shift by up to 10 points, and the Best Demo prize depends entirely on it.
2. **Whether apps work.** Nothing was run or opened. A live link or a large test count is not proof that the app works "as depicted", and Design scores are inferred, not seen.
3. **Devpost-only material.** The submitted category, the text description, the Kiro write-up, the video link and login credentials are on the Devpost form, not in the repo. Several "not stated" categories and UNKNOWN videos may be fine there.
4. **Spec-to-code fidelity and real authorship.** Only tick-boxes and commit messages were checked. Whether Kiro, rather than another assistant, produced the code is not provable from the repo.
5. **Pre-existing work.** First commits are all after 2026-10-30. A local project pushed as a fresh repo would look identical, so only self-disclosure and bulk-drop patterns are visible.
6. **Judge weighting and the field.** This is 56 public repos out of 22,433 registered participants. Real judges may weight Kiro depth or polish differently within the equal 20% bands.
