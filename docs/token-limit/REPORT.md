# A strict token limit: report

## In plain words

**I do not expect a hard limit to beat the plain sentence. Lower effort looks better, and it needs nothing to be built.** Nobody has shown the opposite, so I planned one cheap test that stops after about 4 dollars if the idea fails.

**Where the money goes.** Your count was nearly right: 17,600 tokens written in a job, 55 % of the cost. Of that, 39 % is program code, 14 % tests, **39 % thinking**, only 3 % talk. With the sentence the code is already close to as short as it can be. At best about 25 % of the cost could go without losing anything, mostly from thinking.

**Why a strict number is weak**

- **Nobody can know the number beforehand.** On 18 recorded jobs simple rules were typically wrong by a factor of 1.3 to 2.1. A number that wrong asks nothing of one job and too much of the next.
- **A guard comes too late.** Claude writes nearly the whole program in one go. When a guard can first see that 70 % is written, only 11 % is left.
- **Too small a number does harm.** Anthropic itself warns of refused and cut-down work. That is what your first test showed too.

**What I found that helps the idea.** Anthropic has a countdown that Claude sees while it writes and thinks. Its documentation says it does not work in Claude Code; with two documented settings it does (tried, for a few cents). It is advice, not a lock. It is the only thing I found that acts early enough, so the plan uses it as the guard.

**What will change if you build it.** You start a job with one command. Claude gets a short strict text, with a number only if enough similar jobs are known. At the end one line shows what was really used. Nothing is installed, and finished work is never refused.

| | May save, against the plain sentence | Why |
|---|---|---|
| Strict text alone | 0 to 10 % | Anthropic measured about 10 % less writing with similar words |
| Strict number and guard | **from 10 % dearer to 13 % cheaper** | 13 % if Claude obeys as far as it can; the first limit was 27 % dearer. The lower end is my guess |
| Low effort | **about 15 to 25 %** | 23 % in the first third of your effort test, 12 of 12 jobs solved; Anthropic: 19 %, but somewhat fewer jobs solved. Measured against no sentence |

**Your decisions**

| Decision | My recommendation |
|---|---|
| Wait for the effort test before paying for this one? | **Yes.** If low effort holds its quality, stop work on the limit |
| Build phase 1 (strict text, true count at the end)? | Yes, it is small and useful in any case |
| Pay for the test (about 20 dollars, cap 30, first look about 4)? | Only if you still want the answer after the effort test |
| Add low effort as a fifth way (about 4 dollars more)? | Yes, it is the rival that matters |
| Remove the old limit from the code? | Yes; keep its counter, and the command that switches it off |

The test can show savings of about 16 to 19 % or more. A saving of 10 % it would miss more often than not.

## For the engineer

**Files.** [SPEC.md](SPEC.md) is what to build. [WHERE_THE_MONEY_WENT.md](WHERE_THE_MONEY_WENT.md), [trials/](trials/README.md) and [REQUEST.md](REQUEST.md) are the evidence and the question. The run is in `runs/9908364f-c716-4597-8b47-32dae8e9aab6/`.

**Where my spec departs from the run's.** The run did not know of the countdown, since it believed the documentation. It sorted jobs by the number of words in the request; on real fixes words say almost nothing (correlation 0.23), so I dropped that. It wanted eight new test jobs; I kept your six and two new ones. Taken from it: only jobs without a limit may set the number, "no idea" as an answer, no refusals, and most of its red team's points on the test.

**Sources.** Opened: the documentation of Claude Code and the Claude API, and files of public tools on GitHub. **arXiv, OpenAlex and six other paper sites are blocked here.** All papers are known from search extracts only and are marked so; no number in the spec rests on one alone. The run's line "0 academic papers" means blocked, not none. Its second AI could not confirm 23 claims; I checked the ones I use, or marked them.

**Not done**
- The split of the output is an estimate: the old test did not save thinking. Characters per token were measured for it.
- The effort test is not finished; its place in the spec is open.
- Whether the countdown changes how Claude works was not tried, only that it arrives. Other providers were only read about.
- The run used 8 research topics, not 12: KStack does not let a project raise that limit. It put your 12 questions into those 8, and added 9 on documentation.

**Models and cost at list price**

| | Model | Dollars |
|---|---|---:|
| KStack run: research | claude-sonnet-5-6 | 11.79 |
| KStack run: plan, spec, checks, red team | claude-opus-5-6 | 12.80 |
| This session, up to this report | claude-opus-5-6 | about 6.50 |
| Small checks (token measure, countdown) | claude-sonnet-5-6 | about 0.17 |
| **Together** | | **about 31.30** |

The run cost 24.59, below its limit of 30, from its session records; fees for web searches do not show there. One run, finished by itself in 46 minutes. No Fable, no helper sessions, nothing pushed to kstack, `labels/v1` not opened, no pull request.
