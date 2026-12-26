# A strict token limit: report

Corrected on 2026-12-26 after the inspection.

## In plain words

**Whether a strict number saves money is still open. The 20 dollar test of the first plan could not have answered it, because it set the number wrongly on purpose; it is dropped. Now there is a fair try for about 8 dollars (at most 12).** Claude gets the best number there can be, taken from what the same job used before, and sees it count down. If even that does not save 15 % with results as good, no estimate can, and the idea is dropped for good.

**Where the money goes.** Your count was nearly right: writing is 55 % of the cost. Of it 39 % is program code, 14 % tests, **about 39 % thinking** (estimated). At best about 25 % of the cost could go without losing anything, and about 20 % when the job starts cold. In small fixes of existing code most of the money goes into what Claude reads.

**What is hard about a number.** Nobody knows it beforehand; simple rules were typically wrong by a factor of 1.3 to 2.1. A guard comes too late for new programs, which Claude writes in one go; only the countdown acts early enough, and it is advice, not a lock. A number for thinking alone does not exist for the present models: the service refuses it, and "effort" is the setting for that.

**What may be saved, against the plain sentence**

| | Range | How sure |
|---|---|---|
| Strict text alone | 5 % dearer to 8 % cheaper | Guess. Never measured alone |
| Strict number | 27 % dearer to 13 % cheaper; with a perfect number up to about 25 % | 27 % was measured on the old limit, which worked differently. The others are calculated best cases |
| Low effort | 10 to 28 % cheaper | Measured on 13 small fixes with Opus, all solved, but against *no* sentence. For new programs not measured. Anthropic saw fewer jobs solved |

**What I recommend**

| Decision | |
|---|---|
| Build the small command (strict text, true count at the end)? | **Yes** |
| Pay about 8 dollars for the fair try, cap 12? | **Yes,** if you want the answer. It also tests low effort on new programs |
| Let code choose the effort: low first, medium only if the job's tests fail? | **Yes, once your effort test is finished** and holds. It pays while fewer than about 1 job in 5 must be repeated, and only in projects with tests |
| Remove the old limit? | Yes; keep its counter, and the command that switches it off |

A "no" in the fair try means "not clearly more than 15 %". A true saving of 15 % would pass only half of the time, one of 25 % nine times in ten.

## For the engineer

**Files.** [SPEC.md](SPEC.md) is what to build. [INSPECTION.md](INSPECTION.md) is the inspection, [CORRECTIONS.md](CORRECTIONS.md) what was made of it. [WHERE_THE_MONEY_WENT.md](WHERE_THE_MONEY_WENT.md), [trials/](trials/README.md) and [REQUEST.md](REQUEST.md) are the evidence and the question. The run is in `runs/9908364f-c716-4597-8b47-32dae8e9aab6/`.

**Where my spec departs from the run's.** The run did not know of the countdown, since it believed the documentation. It sorted jobs by the number of words in the request; on real fixes words say almost nothing (correlation 0.23), so I dropped that. It wanted eight new test jobs; the look uses your six. Taken from it: only jobs without a limit may set the number, "no idea" as an answer, no refusals, and most of its red team's points on the test.

**Sources.** Opened: the documentation of Claude Code and the Claude API, and files of public tools on GitHub. **arXiv, OpenAlex and six other paper sites are blocked here.** All papers are known from search extracts only and are marked so; no number in the spec rests on one alone. The run's line "0 academic papers" means blocked, not none. Its second AI could not confirm 23 claims; I checked the ones I use, or marked them.

**Not done**
- The split of the output is an estimate: the old test did not save thinking. Characters per token were measured for it.
- The effort test is not finished (one of three repeats); its place in the spec is open.
- Whether a new number makes Claude Code's fixed start be written to the cache anew is not known. If so, it costs about 0.08 dollars a job, as much as a perfect number saves on a mean job. A call for cents shows it before the look.
- Whether the countdown changes how Claude works was not tried, only that it arrives. Other providers were only read about.
- The run used 8 research topics, not 12: KStack does not let a project raise that limit. It put your 12 questions into those 8, and added 9 on documentation.

**Models and cost at list price**

| | Model | Dollars |
|---|---|---:|
| KStack run: research | claude-sonnet-5-6 | 11.79 |
| KStack run: plan, spec, checks, red team | claude-opus-5-6 | 12.80 |
| The planning session, up to its report | claude-opus-5-6 | about 6.50 |
| Small checks (token measure, countdown) | claude-sonnet-5-6 | about 0.17 |
| **Together**, without the inspection and these corrections | | **about 31.30** |

The run cost 24.59, below its limit of 30, from its session records; fees for web searches do not show there. One run, finished by itself in 46 minutes. No Fable, no helper sessions, nothing pushed to kstack, `labels/v1` not opened, no pull request.
