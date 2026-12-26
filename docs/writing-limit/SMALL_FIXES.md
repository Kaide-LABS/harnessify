# Writing limit: small leftovers

Branch `fix/writing-limit-small`, code commit `18d3ffb`. Points from the "Fix later" list of STOP_REVIEW.md (branch `review/writing-limit-stop`).

## Changes

| Point | Change | Test | Can it change what is refused? |
|---|---|---|---|
| 1. `ENOTEMPTY` in tests | The `git` helper in `testkit.ts` runs with `gc.auto=0` and `maintenance.auto=false`. | None of its own: the fault was random. | No (tests only). |
| 2. Python tables | In `.py` and `.pyi`, a bracket counts as a call only right after a name or a closing bracket, so rows such as `("x", 1, 2),` are data. Rows that call something stay code. Other languages unchanged. | `rate.test.ts`, "a Python table…" | **Yes.** Table files leave the rate sample, so the rate or its language can differ; where tables raised it, writes are refused earlier. |
| 4. Cut first | The refusal now says: "If you are moving or splitting code, cut it from the original first, then write the new file." Spec note and the word-for-word test updated. | `rate.test.ts`, "a little over passes…" | Not the rule. The text the AI reads differs, so its next step may. |
| 5. Other people's code | The rate also skips `vendored/`, `extern/`, `submodules/`, `contrib/`, `static/js/`, `public/assets/`, `wwwroot/lib/`. The count is unchanged. USE.md updated. | `rate.test.ts`, "other people's code…" | **Yes**, through the rate. A project's own code in such a folder (`static/js/` or `contrib/` in some) no longer counts towards its rate either. |

The limit's rate formula, thresholds and refusal rules are otherwise untouched. A paid test of the old behaviour does not cover the changes marked above.

## Prices (`src/cost/prices.json`, date now 2026-12-26)

Added from https://platform.claude.com/docs/en/about-claude/pricing, read 2026-12-26; which models are still in use from .../model-deprecations, read the same day. Dollars per million tokens: input / output / cache read / 5 min write / 1 h write.

- Opus 5.5: 4 / 20 / 0.20 / 5 / 8. Opus 5, 4.8, 4.7, 4.6, 4.5 (deprecated, retires 2027-01-22): 5 / 25 / 0.50 / 6.25 / 10
- Sonnet 5.5: 2 / 10 / 0.10 / 2.50 / 4. Sonnet 5: 2 / 10 / 0.20 / 2.50 / 4. Sonnet 4.6: 3 / 15 / 0.30 / 3.75 / 6
- Haiku 4.5: 1 / 5 / 0.10 / 1.25 / 2
- Fable and Mythos 5.1: 10 / 50 / 0.25 / 12.50 / 20. Fable and Mythos 5: 10 / 50 / 1 / 12.50 / 20

The four prices already there match the page. COST.md updated. `hfy cost` now counts these models, so its totals can differ from earlier runs.

## Results

- Type check (`tsc -p src/limit`, TypeScript 6.0.3): exit 0. No lint is set up.
- `npm test`, final code, one run: 785 tests, 755 pass, 0 fail, 30 skipped.
- The three tests for points 2, 4 and 5 fail with the old `rate.ts` and `text.ts`.
- Online run of `18d3ffb`: all 14 jobs green (Linux, Windows, macOS): https://github.com/Kaide-LABS/harnessify/actions/runs/51930612348

## Not done

- Points 3, 6 and 7 of the list: not asked for.
- Retired models have no price, although some still run on other clouds and may appear in old records.
- Mythos 5.2 is not older than what was there, so it was not added.
- Test files with their own git helper were not changed.
- No model was called; no pull request and no merge.
