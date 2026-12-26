# Marks for a faster `hfy find` (written before the first paid run)

Old way: `b0c4662`. Old and new in turn, at least two runs each, real `claude-haiku-5-5`, budget 2,500, at most $1 in all.

A change is KEPT only if, on the **practice questions** (11 to the scout, 36 places, so 72 in two runs):

1. places found: at most 2 of 72 fewer than the old way;
2. precision by tokens: 60% or more;
3. the right file is never lost more often than in the old way;
4. the median time falls by a third or more.

If nothing passes, the old way stays. The practice questions were already used to tune the present wording, so even a pass says little about new questions.

## Known before the start: the practice questions can not be had

Their texts and answers are only on the branch `labels/v1`, which this job must not open. No branch it may open holds them (looked for by file name and by question id). So **no change can be kept by this job**, however fast it is.

What is measured instead: 11 substitute questions with 36 places (`find-fast-raw/substitute-questions.json`), written from the source of Django 5.2.1 before any run, by the same hand that tries the changes. They are one project only and easier or harder in unknown ways. The same four marks are applied to them, but a pass there means only "worth measuring on the practice questions", not "kept".
