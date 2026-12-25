# Adapt layer: final report

2026-12-25. For the owner. Nothing was built, and no paid test was started. The full plan is [SPEC.md](SPEC.md).

## In plain words

**What it will feel like.** You start Adapt in a project. Within minutes it shows what every request costs before your first word, and what could go. If you agree, it then finds the things you keep telling your assistant again and again, and shows them in your own words. You say yes to the ones you want. From then on, when the assistant is about to do the thing you always correct, a small program stops it first. You see one line: "stopped 1 (your rule 1)".

**What it can change.** It can stop a command or an edit, turn a prompt you type often into a short command, load a rule only where it matters, set the form of answers, put unused skills away, and later set how strong a model routine work gets. It can never allow the assistant more than before. Every change has a price and a count, and one command undoes it. Added text that shows no use after 30 days of use leaves by itself, unless you keep it.

**What it knows and where that stays.** It knows what you typed (not your code, not the answers), for 30 days, on your computer. If you agree, those sentences go to a cheap model, only at the provider and account you confirm they already went to. It writes down rules for the assistant, never a description of you. You can also use it without any recording. It can not control the memory your assistant keeps by itself, and it says so.

**What makes it better than the memory assistants have already.** They remember; they do not make sure. In the nearest study (small: 29 wishes) assistants kept 43% with a plain memory, 55% with all rules written out, and 70% once a check was added. No product we found joins all of this: your exact words, your yes, a check, a price, and removal.

**What the evidence says against it.**
- Each part exists somewhere. Claude Code already shows what skills cost and suggests cuts; others ask before saving or let old notes expire. Only the combination is new, and Claude Code could join its own parts within a year (a guess: one in two).
- Perhaps only one rule in four can be checked by a program. Nobody has counted it for coding.
- One person will rarely get proof. With nine rules, a real improvement is missed more often than seen. We will often have to say "can not tell".
- The money saved is small, cents a day. The gain is less repeating.
- Nothing can prove that a short pasted text was not typed by you, and secrets can slip through any filter. So the plan limits what a rule can do.
- "Software that reshapes itself around you" is, honestly, a growing set of your own rules, kept strictly. Any signal can come in; only what you typed can make a rule.

**The first test.** Read one person's last 30 days once and show what they keep saying. Price: about 40 cents, never above 1 dollar. It passes if at least 5 rules come out and the person calls 8 of 10 real. If two people have fewer than 3 real rules each, the learning part ends there. A free step comes before it: what your start costs and what can go.

**Decisions only you can make**

| Decision | My recommendation |
|---|---|
| Build the free step and the first test (phases 0 and 1)? | Yes, and nothing after them before you have seen the result |
| Whose 30 days are the sample? | Yours, and one second person who agrees |
| May a rule you accepted stop a command **before** it runs? You had put a "guard by hooks" later, as a trial; I read that as the guard for secrets, not this. | Yes. A check that speaks up only after a push or a deletion comes too late |
| May Adapt use your own Claude sign-in for its small calls? The vendor's pages do not say clearly. | Yes for your own test; get a clear answer before other people use it |
| The 60-dollar test of cheaper models for routine work (phase 7)? | Not now |

---

## How it was made

**The run reached its end** (`d4f9ca1d-77f8-4b8c-8163-aa30e0ad3fb4`, 13:47 to 18:39 UTC, almost four hours of it a pause). Stages: intake; research on 29 topics; cross-check; brief for the specification; second architecture (the plan was kept); implications (14 additions); red team (11 findings, 8 of high weight). The most important findings: a quote could be cut so that it says the opposite; the assistant could accept rules for you; old conversations do not show under which account they were typed; a check that reports too late can make the assistant do harm while "repairing". All are answered in SPEC.md. Section 20 there lists 22 changes, and 7 points where I did not follow the run, with reasons.

**Sources.** By Fable: 12 papers read in full, about 22 in part, 3 by abstract only, the code of the nearest rival, and the documentation of six assistants. By the run: 312 documentation sources and 8 papers in its lists, read through a tool that summarises pages. Its cross-check looked at 58 claims, found 5 wrong and could not confirm 4. OpenAlex refused one of its 12 literature searches, so that topic is thin.

**Who did what, and the cost** at list prices, counted from the session records:

| Part | Model | Dollars |
|---|---|---|
| Critique, evidence, request, draft SPEC.md, operating the run | Claude Fable 5.2 | 8.52 |
| Its helper sessions: papers, the rival's code, documentation | Claude Fable 5.2 | 30.72 |
| A first trial call | Claude Fable 5.2 | 0.20 |
| The run: intake | Claude Fable 5.2 | 0.94 |
| The run: research | Claude Sonnet 5.6 | 18.63 |
| The run: cross-check | Claude Opus 5.6 | 4.16 |
| The run: brief, second architecture, decision, implications, red team | Claude Opus 5.6 | 9.09 |
| Final SPEC.md and this report | Claude Opus 5.6 | about 4.40 |
| **Together** | | **about 76.66** |

The run alone cost 32.82 dollars. Not in these figures: small charges for web searches and page summaries, which the records do not show.

**Note on models.** From 14:32 UTC you had Claude Opus 5.6 used in place of Fable in the run. The run's records and its config still name `claude-fable-5-2` for planner and implication, but every such call after that time was answered by `claude-opus-5-6`. So the red team was the same model that wrote the brief: a less independent look than the config suggests.

**Not done.** Nobody but its author has checked the final text. The command with which Adapt would call the cheap model was not tried, only its options looked up. Assistants other than Claude Code were read about, not tried. You asked for a shorter SPEC.md; it became longer (77 against 62 thousand characters), because the red team's points needed rules and tests.
