# Token limit: inspection of the plan

Read: REQUEST, SPEC, WHERE_THE_MONEY_WENT, REPORT, `trials/`, and `docs/effort-test/runs.jsonl` of `test/effort` (26 sessions). Not opened: the run's files, the old test report, the web. What I could not check is marked **unchecked**.

## For the owner

1. The plan's sums are right, but its "no" to your idea rests on a test that cannot say no: it sets the number wrongly on purpose, and can only see savings larger than the best it expects.
2. So the 20 dollar test would most likely end in "not shown", the answer you already refused once.
3. A fair try costs about 8 dollars: give Claude the best number anyone could ever set, taken from the job's own past use, with the countdown; if even that does not save 15 %, no estimate can.
4. The rival, lower effort, is less sure than the report says: 10 to 28 %, not 15 to 25 %, on another kind of work, and it saves mostly by reading less, not by writing less.
5. Build the small first part, changed as below; do not pay for the test as written.

## Findings, by weight

**1. The test can not settle the question.** SPEC §12. The told number is 0.67 to 2.22 times what the job needs; the best case is 13 %; the test shows 16 to 19 % and more. A miss can not tell "a number does not help" from "this number was wrong", and none of the untried ways to set it (a cheap look first, kind of job, size of the tests, a number after the first step) matters until that is known. **Change:** first look = the six old jobs, one repeat, four ways, 24 sessions, about 8 dollars. **S**. **O**: text B with countdown, T = two thirds of the job's own use in arm S (the plan's own floor; a ceiling, never a product). **W**: the sentence at low effort. **X**: text A at low effort. Fixed rule: O costs at most 0.85 of S with no more failed `feature` checks, or number, guard and phase 4 are dropped for good. By the plan's own spreads a useless number passes in 4 %, a full one (25 %) in 92 %. Arm N later, one repeat: it has no mark.

**2. The effort figure is carried over wrongly.** REPORT table, SPEC §1 reason 4. Recounted on 13 pairs: 22 % by sums, 20 % by mean of ratios, 95 % range **10 to 28 %**; three pairs give 54 % of it. Of the 2.14 dollars saved, output is 27 %, cache writes 58 %, cache reads 15 %: low effort read less. New-code jobs read almost nothing, so the saving may not appear there. 12 of 12 solved can not see Anthropic's loss of 5 points, which leaves 9 % for each solved task, not 19 %. The row stands under "against the plain sentence" but was measured against none. **Change:** "10 to 28 % on Opus fixes, no sentence, one repeat; new code: not measured"; W and X belong to the test, not to an option.

**3. Two ranges are not honest.** REPORT table. 13 % is right (I get 13.2), but it is a ceiling, all from the three jobs where the number asks 1.5 to 2.2 times too much, the case Anthropic warns of. "10 % dearer" is a guess; the only measurement is 27 to 35 % dearer. **Change:** "27 % dearer (measured) to 13 % cheaper (calculated ceiling); nothing measured between". Strict text alone: Anthropic's 10 % is output (8 % of cost), at low effort, against no instruction, and every strict addition so far was dearer. **Change:** "5 % dearer to 8 % cheaper".

**4. The countdown is weaker than G1 assumes.** SPEC §5. (a) Only the first request was looked at. If context read again in each request counts again, N runs out in the middle of a job. **Unchecked; the cheapest check of all:** one paid call of three steps that asks what is left after each, a few cents, before anything is built. (b) R is a guess of 2,000 or 25,000 beside an E of 20,000: the unknown number comes back through reading. (c) A dated beta that the documentation rules out for Claude Code can end at the service with no new version; the check "once for each version" misses that, and if it is ignored silently, G becomes P unnoticed. **Change:** countdown in the harness only, no product promise on it; R12's retry on any refused first request.

**5. Reason 2 and the cost shares are stretched.** SPEC §1, WHERE item 4. "Nothing left to guard" holds for a new program written in one go. The fix sessions have 5 to 12 steps: there a guard has room, but the money is in what is read, and §2 drops every handle on reading. Also those sessions seem to write the fixed start anew each time (smallest cache write 28,700 with 5,800 output; `rooms` wrote 10,300 in all): about 0.17 of 0.75 dollars. Without it, output with its way through the cache is about 54 % of a fix, not "19 %"; and a lone new job with a cold start costs 0.41, so its ceiling is near 19 %, not 25 %. **Change:** reason 2 names its scope; last line and history record cache writes and steps; the test warms the cache before each block and reports cost with and without the start.

**6. Thinking, on which everything turns, was never measured.** WHERE: 39 % is a remainder; `runs.jsonl` holds none either. **Change:** the first look saves `thinkingTokens` and judges output and thinking beside dollars.

**7. The quality mark lets worse work pass.** SPEC §12: "5 points below", "1 more" failed part. Text A asks for "one short test"; no hidden check sees the tests thin out. **Change:** no more failed `feature` checks than S; test tokens and test count reported for each way.

**8. Too much.** G3 and the hook fire, by the plan's own reason 2, after the work is written: remove `hook.ts`, R8 to R11, R14; count once at the end. §4's learning rules: a note until O passes. Texts B, C and `--limit` out of the person's command until then: a number without evidence is the old limit again.

## The strongest design that keeps the wish

**Effort chosen by code, with text A, and the hard number moved to thinking.** Code starts at low effort and repeats at medium only when the job's own tests fail: a guard of plain code that refuses nothing. Where the service takes a fixed thinking number for the model (**unchecked**; the stand-in listener shows free whether `MAX_THINKING_TOKENS` reaches the request), code sets it from the project's recorded thinking. It may win because it acts inside the one big request, needs no guess of the job's size, and a wrong number shortens thought but can not order parts left out. Quick disproof, about 3.50 dollars, `complete` and `sheet` twice each way: thinking does not fall by a third, or visible output and requests grow as much, or a part fails. Small steps with a number each fail on the old evidence: more requests, and an estimate for every step.

## Right, do not weaken

Finished work is never refused, and any fault lets it go on (G4, G5). "No idea" as an answer; only free jobs set a number. The text at the end of the person's message. The cost split, "a third less output for 25 %" and the test's error rates: recounted, they hold. Sources marked by kind; "limit" not called hard; marks fixed beforehand.

## Verdict

**Build phase 1, changed:** text A, `run`, the true count (output, thinking, cache writes), history, effort recorded; nothing else. **The paid test as written is not worth its money.** Worth it: the checks for cents (4a, the thinking number), then the 8 dollar look of finding 1; the remainder only if O passes.
