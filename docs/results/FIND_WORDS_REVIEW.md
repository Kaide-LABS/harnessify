# Review of `feat/find-words` (code `2756f3d`) against `main` (`cfcd22b`)

**No blocker found.** Everything below was tried here on Linux with made-up scouts; no paid call. What concerns Windows was read in the code and in the online run, not tried by hand. The quality of the answers is not judged.

| checked | result |
|---|---|
| 1. Guessed words | Only letters, digits and `_` reach the search, and only words that stand in the index. Paths, `lease.js`, FTS signs, `__proto__`, broken Unicode, 10 words of 60 signs, wrong types: no error, at most one more word found. Ignored files, `.env` and key files were not sent; passwords in sent files were taken out. |
| Very large project | 20,001 files, 140,000 pieces, one file with about 1.3 MB of names. A question took 250 ms without words, 383 with ordinary ones, 471 with words that match everything (`main`: 255). Memory in the same process did not grow beyond that without words. |
| 2. Without words, failing scout | 30 questions on this repository: the list is the same as on `main`, 30 of 30; with words it is still the beginning of the new list. At most 50 pieces and 69,899 characters. The day's limit still stops the first or the second call. |
| 3. Kept answers | A file made private, made public again, changed or deleted: not given from memory, and a private one was not sent. Another question gets nothing. Only words that stand in the code are kept, in the file that only its owner can read. Answers without words stay good. |
| 4. Names first | Right, and the same in 4 of 4 runs, also after another file was added. |
| 5. Time, processes | `--json` stays valid, also with `--verbose` and with the scout off. Answers of 900 KB and one that came in parts after the program's end arrived whole. A helper in the program's own group: 0.1 s instead of 5.1 s, and it was stopped. |
| 6. Other scouts | JSON in a fence or between sentences works, with and without words; `words` as text, null or objects is passed over without a new call. What fails (a list, prose, a comma too many, braces before the JSON) fails on `main` too. |
| 8. New tests | On the old code 7 of 9 word tests and all 3 time tests that run here fail; the other two hold what must not change. Run 51959546197: all 16 jobs green on `2756f3d`. |

## 7. The join of all four

Tried in this order: `find-words` (holds `main`), `find-fast` (`a78d5fa`; the newer `2ee0001` changes one line of its report and joins cleanly), `plugin-find` (`b26d276`). Three files conflict:

- `src/scout/time.test.ts`: the same repair twice; keep either.
- `src/scout/find.ts`, three places. Imports: `typed` and not `redact`, and also `note`. The scout: the new lines, with `scout(t.ask, t.timeout, t.until)`. The end of `main`: make `text` from the new form (with `time` and `timeLine`), then write it, then `note(...)`.
- `src/adapt/cli.ts`: `plugin-find` conflicts here with `main` already, without this change. Take the longer condition and return `` `adapt ${command}` ``.

With this, the types of `limit`, `scout` and `mcp` are clean. The real server gave an answer that only a guessed word reaches, then the same from memory, printed neither words nor time, and ended with nothing left behind. Full suite, three parts side by side: **1,085 tests, 1,044 passed, 40 skipped, 1 failed**. The failed one (`an unreadable file is skipped`) runs as another user, who could not enter my private work folder; in an ordinary folder it passes on the same join.

## Fix later

1. **Windows:** hfy no longer waits for a helper that the program left behind, and does not stop it there either, as it does on Linux. It lives on until it ends by itself, and an empty `hfy-scout-` folder may stay if it stands in it. Before, hfy waited, but did not stop it either. The same holds on Linux for a helper in a group of its own.
2. Only an answer that is JSON as a whole gets the shorter wait. A plain model's JSON in text still waits for a left-over helper, as on `main`.
3. `words.test.ts` does not notice if one of the two new limits (10 pieces, 14,000 characters) is lifted, only if both are. Two cases, one with short and one with long pieces, would.
4. `--verbose` counts a call that the day's limit refused as a call of 0.0 s.
5. For a model with a small context the second call is up to a quarter longer (70,000 characters, roughly 17,500 tokens for English code, more for other scripts). If it is refused, today's search answers. `docs/FIND.md` names the size, but not what the model must take.

MERGE VERDICT: YES
