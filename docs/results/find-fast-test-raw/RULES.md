# Test of the faster `hfy find`: rules, fixed before its first call and before the key was read

- **Code:** the commit named in `../FIND_FAST.md`, frozen before. **Questions:** set 2, all 40 of `labels/find-new-2` (kinds, commits and scoring of `find-words-test-raw`), each **once**, budget 2,500, three at a time, kept answers off, indexes built beforehand.
- **Order, if the money does not reach:** whole projects: fineract, medplum, atuin, ntfy, kanboard, livebook. A project that was not finished does not count.
- **Compared with** the three stored rounds of the same questions with thinking (`new-1`, `new-2`, `new-3`; version `2756f3d`), scored by the same functions.
- **Mark (given):** at most 2 points fewer right places than the mean of the stored rounds.
- **What else has changed since `2756f3d`:** hfy reads Elixir now. The 17 places of livebook could not be found by any stored round and can be now; that has nothing to do with speed and would hide a loss. So the mark is judged **twice**: on all 40 questions and on the 34 without livebook. It counts as met only if both hold.
- **Money:** all real calls of the job at most $0.33 by the reported costs, the trials included. A call without a price counts as the most it can have cost.
- **Repeats:** none because of a result. A question whose scout fails technically is asked once more, as in the stored rounds, and named.
- If the mark is missed: nothing is tuned on this set. At most one variant, about 200 tokens of thinking, and only if the model and the installed Claude Code can be held to that and the money reaches.
