# Writing limit: D1 after the last check

## Summary

**D1 is repaired, not only named.** In a file to which both sides had added the same code before, for example after a squashed pull request, the task's own new code now counts in full. Every row of the review's table gives the true size.

All 237 tests pass, 5 of them new, and so do the type check and the three online jobs, Windows included, on the code commit `6f6096c`.

## The repair

If the branch and main had both added the same line to a file, git now merges the three versions of that file once more, outside the project. Only what this merge adds to the branch's version is credited. It is about 20 lines in `src/limit/tree.ts`. No merge program that the project sets up is run, and nothing is written to the project.

| Added by both sides before | The task adds | True size | Before | Now |
|---|---|---:|---:|---:|
| 5 functions | 40 other functions | 2,120 | 1,990 | 2,120 |
| 20 functions | 40 other functions | 2,120 | 1,600 | 2,120 |
| 60 functions | 40 other functions | 2,120 | 1,080 | 2,120 |
| 50 lines | the same 50 lines once more | 400 | 0 | 400 |

## What had to stay right

| Check | Result |
|---|---|
| The 144 moves of C1 | 144 right |
| The 48 written tasks | 48 right |
| The 658 merges that write nothing | 658 are 0; the other 94 of the list have conflicts, as before |
| 330 commits without a merge, six projects | 330 the same as `f4c1b46` |
| The review's 132 tasks with own code after a merge | the 6 with D1 are right now; the other 126 as before |
| Speed after a merge of 2,000 and 3,000 files | the same, within the spread of the runs |
| Speed of 189 real merges, four projects | 0.4 to 2.6 ms more on average, of about 100 ms |
| Six small damages to the changed lines | 6 noticed |

## Texts and tests

- **README:** says that lines may be free whenever the task takes merged code out, and names the squash limit. D1 is not named, because it is gone.
- **FIXES_REVIEW_1_4_C.md:** the two untrue sentences have a dated correction.
- **The review's six unnoticed damages:** four have a test now: a merged line taken twice, other indentation, binary files, files too large to read. The other two have none, because the review found no case where they change a size.

## Good to know

- **Slower in one case:** each file in which both sides had added an equal line costs about 5 ms more. With 300 such files a check took 1.9 s instead of 0.6 s.
- **One unit too many after some conflicts:** if both sides wrote functions at the same place and the task keeps both, one closing `}` was charged to it. Before, it was 0.
- **Not checked:** macOS, real agents, and conflicts in real projects.

Scripts and raw results: [raw/fixes-5/](raw/fixes-5/).
