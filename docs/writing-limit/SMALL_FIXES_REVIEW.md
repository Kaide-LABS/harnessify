# Writing limit: review of the small leftovers

Independent review of `fix/writing-limit-small` (code `18d3ffb`) against `origin/main`, 2026-12-26. No model calls.

**Blockers: none.**

## Checked

- **Runs.** Type check (`tsc` 6.0.3, `@types/node` 22 from a temporary folder): exit 0. `npm test` once: 785 tests, 755 pass, 0 fail, 30 skipped. Online run of `18d3ffb`: success; the 14 jobs listed are all green.
- **New tests on old code.** With `origin/main` sources, four fail in `rate.test.ts` and `budget.test.ts`: the three the report names and the word-for-word message test.
- **Python tables**, rate old → new on shallow clones (nothing of them run): django 10 → 10 (measured 7.54 → 7.40), flask 10 → 10, scrapy 10 → 10, sympy 10 → 10, healthchecks 10 → 10 (8.17 → 8.20), wagtail 10 → 10 (7.23 → 7.21); black, diffusers, django-oscar and pelican also 10 → 10. No language changed. Few files newly count as data: mostly tests, tables, migrations and import lists. All these measure under the floor of 10, so a denser project could move a little.
- **New folders.** OctoPrint, changedetection.io and mlflow: rate and language the same, as Python or TypeScript has most lines. Measured as if it were the whole project, own code in such a folder gave: OctoPrint `static/js` JavaScript 9, changedetection `static/js` 11, healthchecks `static/js` 10, django and wagtail `contrib` Python 10. After the change each gives the plain 10, so only changedetection's case would fall (11 → 10, budgets about 9% smaller). The count of what a task writes is unchanged. Worth it: `vendored`, `extern`, `submodules`, `wwwroot/lib` hold other people's code by their names. `static/js`, `contrib`, `public/assets` often or sometimes hold own code, but the loss seen is small. `public/assets` was not measured (no sample with one).
- **Refusal sentence.** It begins with "If you are moving or splitting code", so it asks nothing of a write that moves nothing, also where there is no room left.
- **Prices.** Every entry, old and new, matches the pricing page (read 2026-12-26) in all five numbers. The deprecation date in the report was not checked.
- **git helper.** Test code only; it switches off background cleanup in test repositories. It hides no product fault that I can see.

## Fix later

1. Python: a line with a space before `(` that ends in a comma now counts as a table row, e.g. `from x import (a, b,` or `return (a, b),`. Seen in sympy's `__init__.py` files. Simplest repair: also treat `import (`, `return (`, `in (` as code.
2. `contrib/` also skips `django/contrib` and `wagtail/contrib`, and `static/js/` is where many Flask and Django projects keep their own scripts. Where such code is dense and is most of the project, the rate falls to the starting value. Possible repair: skip these two only when other code is enough to measure.
3. `claude-mythos-5-2` is on the pricing page (8 / 40 / 0.20 / 10 / 16) and has no price. The report's reason ("not older") does not help someone who has used it. Add the line.
4. Retired models that still run on other clouds have no price (stated in the report).

MERGE VERDICT: YES
