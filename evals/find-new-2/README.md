# Unseen code search questions, second set

**No builder of the search may open this branch.** The answer keys are in it.

- `questions.json`: the questions with their keys, in the form of `evals/find-new`. The scorers read this file.
- `queries.json`: the same questions without keys or answers.
- `validate.mjs`: checks commits, files, line ranges and counts. `--quote` prints the first and last line of every range.

```
node evals/find-new-2/validate.mjs --quote --root fineract=<dir> --root medplum=<dir> --root atuin=<dir> \
                                           --root ntfy=<dir> --root kanboard=<dir> --root livebook=<dir>
```

About the set: `docs/results/FIND_NEW_2_SET.md`.
