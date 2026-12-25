# Adapt layer: report on the addition

2026-12-25. For the owner. Only a plan; nothing was built and no paid test started. The plan is [SPEC_ADDITION.md](SPEC_ADDITION.md). Phases 0 and 1 go on unchanged.

## In plain words

**What it will feel like.** Adapt shows which outside services your assistant is connected to, what they cost, and which you never use; one tick puts one away, one command brings it back. When the assistant wants to change something in your mail or customer list, you are asked first. For work you type `/adapt-small` or `/adapt-large`. Small: do it, run the tests, report in five lines. Large: at most three questions, a page you correct, your yes, then building and one fresh look at the end. If a small job grows large, one line tells you.

**What is real.**
- An unused service costs little today: we measured about 300 tokens a request for 20 tools, one cent a day. The reason to put it away is safety, not money.
- The question before writing uses a feature Claude Code already has. It goes by the names of the tools, so a tool with a false name gets past it, and so does a command typed in the shell.
- In one small benchmark (50 tickets, by a company that sells such work) a written agreement changed nothing for small jobs. In jobs of six files or more, 8 of 10 were accepted instead of 5 of 10.

**What is hope.** That our own `/adapt-large` does as well: nobody has measured it. That Adapt can guess the size of a job beforehand: nobody has measured that either, so a free step counts it first, and if it fails there is no guess.

**What speaks against it.** "Adapt learns which way of working is best for you" **can not be shown for one person**; you never do the same job twice, and chance is larger than the effect. So the plan has a short table, your own choice, and your own rules ("agree first before touching that folder"), which a program enforces. "The best of all others" is, by today's evidence, short: ask, agree, let the person correct, build with one agent, run the tests, look once. More agents, more review rounds and writing tests first cost more and often do not help. Adapt recommends and installs no services and no frameworks; if you already use one, it steps back.

**Decisions only you can make**

| Decision | My recommendation |
|---|---|
| Build "services shown" (0b), then "ask before writing" (2b)? | Yes, first of all. They cost nothing and prevent the largest harm |
| Count how big your jobs are (1b)? | Yes. It is free and decides whether there is a guess at all |
| Build the two ways (3b)? | Yes, as a convenience, dropped if hardly used |
| One paid test whether `/adapt-large` is worth its price (phase 8, a guess of 85 to 140 dollars, cap 150)? | Not now; only if you use 3b and want to sell it as better |
| May Adapt suggest services or frameworks you do not have? | No. Nobody can check them well enough to stand behind them |

---

## How it was made

**Sources.** Services: the present pages of Claude Code and Codex, and 17 tiny trial calls on this computer with a made-up server. Ways: one KStack run (`b9149124-2475-4dd9-9c7a-bab0730d52fc`, 33 minutes, ended normally; 10 topics; its cross-check looked at 60 claims, found 9 wrong and 1 without support, and could not check 3). I opened eight papers and the benchmark's page myself and looked up the figures. All other figures rest on the run's reading.

**Decided without you.** Nine research topics instead of twelve, to stay under 30 dollars. Two ways, not the run's three. The small trial calls, because the vendor's pages contradict each other. Names of paper authors and bloggers were taken out of the run's files, so a few of its links no longer work. KStack's own three commits were folded into one before the first push.

**Not done.** Not tried: services from plug-ins, claude.ai connectors, the desktop app, Codex, and one second safety net of the guard. For Loopr only its name was found (as KStack's forerunner), no steps; if you have a description, it can be added. The hostile reading was my own. KStack also wrote 34 notes on this run into its own memory in the home folder (`~/.osa`), outside this job's folder; I left them there.

**Models and cost** at list prices, counted from the session records:

| Part | Model | Dollars |
|---|---|---|
| The run: research | Claude Sonnet 5.6 | 7.17 |
| The run: intake, cross-check, specification, reviews | Claude Opus 5.6 | 10.09 |
| Trial calls | Claude Haiku 5.5 | under 0.05 |
| This session: part A, the addition, this report | Claude Opus 5.6 | about 9.00 |
| **Together** | | **about 26.30** |

Charges for web searches and page summaries do not show in the records. The run's reviewer was the same model that wrote its specification: a less independent look.
