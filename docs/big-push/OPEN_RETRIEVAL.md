# What open search models do that Haiku could copy

**One thing is worth copying: show Haiku a table of contents and let it open what it wants.** In the same amount of text, 86% of the right places are then in view instead of 72% (set 2: 82% instead of 70%). In view is not yet found: whether Haiku opens the right ones needs a small paid test; my guess is 5 points more places found (0 to 9). Most of what makes open models good is in their training and can not be copied by a prompt. **A small model on the user's own computer can not replace Haiku today.**

arXiv, Hugging Face and the makers' sites are closed from here. **[C]** = code or its own pages read; **[S]** = only search extracts seen, no paper opened; **[M]** = measured here, free. Nothing comes from memory.

## The systems worth knowing

| system (size, licence) | how it searches and stops | result, by its makers |
|---|---|---|
| **CodeScout** (1.7 to 14 billion, code MIT) [C] | plain terminal; up to 4 rounds, 5 searches at once; reads 100 lines at a time; a "finish" call | right functions (F1): 4B from 13 to 37 by training |
| **ColGrep-Agent** (2 billion, Apache 2.0 [S]) [C] | by meaning, pattern or both, 10 hits each; up to 10 rounds, the last only for the answer | by training: files 67 → 76, exact lines 10 → 20 [S] |
| **FastContext** (4 billion, MIT) [C] | several searches and reads at once; 4 rounds | halves what the main model reads for questions. **Withdrawn by its authors** |
| **FuseSearch** (4 billion) [C] | wide first rounds, the last only sorts; 2 to 8 searches at once [S] | functions F1 56 [S] |
| **RepoNav** (no model, MIT) [C] | shows files with the names inside, **never code**; then the model opens | functions 48 → 56%, seven untrained models [S] |
| **Context-1** (20 billion, Apache 2.0) [S] | words and meaning; nothing shown twice; the model throws pieces out; fixed limit | not made for code |
| **semble** (about 16 MB, code MIT) [C] | no agent: words, a tiny meaning model, sorting rules | 0.86, level with a model 8 times larger |
| **SweRank** (**not for business use**) [C] | meaning search, then a second model sorts | made for bug reports |

**Repeated by others?** Hardly. An outsider got the figure of one search model (CodeRankEmbed) again [S]. ColGrep's search scores 0.85 by its makers, but 0.69 in semble's test on ordinary processors [C]. For the agents I found no repeat. Most tests use bug reports, not questions like ours.

## In the model, or around it?

**In the weights, not copyable**
- **The exact lines, and what to search next.** With the same program before and after training, ColGrep-Agent doubles the exact lines but gains only 9 points on files [S]. The program brings a model to the file, training to the lines.
- **Being quick.** One maker gives an older, untrained Haiku 0.72 in 12.4 steps, and its own trained model 0.73 in 3.8 [S]. Training bought fewer steps, not better answers.

**In the program, copyable**
- **Contents before code** (RepoNav): a controlled test says the order of the material helps, not more information [S]. The best evidence I found.
- **Meaning beside words:** a study with fake tools as control found 6 to 10 points for seven of nine small models, nearly all from this [S].
- **Many searches at once, few rounds, nothing twice:** hfy does this already in its own way.

**Sounds good, brings nothing:** walking along calls and imports. It adds almost nothing for eight of nine models in that study [S], and nothing here [M]. Claude Sonnet 4.5 scored 62 with a plain terminal, 44 with a special jump tool [C].

## Tried on our own material [M]

Sets 3 and 4: 14 projects, 61 questions; all 149 stored lists came out again exactly. Ideas were chosen there, then checked once on set 2 (30 questions).

| in the same 70,000 bytes, unless noted | in view, sets 3+4 | set 2 | price |
|---|---:|---:|---|
| today | 71.5% | 70.2% | |
| **50,000 bytes of code + about 250 one-line entries** | **85.6%** (+9 to +19) | **81.5%** (+6 to +18) | none until something is opened |
| list twice as long | 80.2% (+5 to +13) | 78.0% (+4 to +13) | about 0.2 cent |
| today + tiny meaning model (potion-code, 32 MB) | 74.3% (0 to +5) | 72.0% (−1 to +5) | 1 to 38 s, once |
| three rounds of Haiku's guesses together | 73.8% (0 to +5) | – | two more calls |
| rest of the same files | 72.4% (−1 to +4) | – | |
| definitions of used names / callers | 71.1 / 70.8% | – | |

In brackets: gain in points, 95% of draws. Of 125 misses (all rounds), 79 were ranked too low and 46 not at all. The contents show 62 of them.

**Larger meaning models were not better:** on three small projects potion 79%, EmbeddingGemma (313 MB) 76%, MiniLM (23 MB) 75%, today 72%; too few questions to rank them. EmbeddingGemma needed 14 minutes for 8,661 pieces. The newest (EmbeddingGemma 2, LateOn-Code, semble's own) could not be fetched.

## A model on the user's own computer?

**As the scout no; as a helper of the word search perhaps, a tiny one.**

- **Guessing words** (28 questions, right places on the list): no model 23%, Qwen3.5-4B **53%**, Haiku **74%**. On four processor cores without a graphics card it took 47 seconds (Haiku 1.4), a 2.6 GB download and 4.6 GB of memory. Real laptops: not tested.
- **Opening from the contents:** the same model found 0 of 4 places in 3 questions, mostly by counting upwards; I stopped there. That says little about Haiku, but it is a warning.
- **ColGrep-Agent is the one to watch.** Its makers give 75 to 90 seconds a question on an Apple M3 Pro without its graphics part, 20 with it [C]. I could not fetch it.
- **If no code may leave:** the tiny model lifts "no scout" only from 23 to 28%. Qwen is much better for those who accept the wait; hfy can use one today (`baseUrl`).

## The three best things to try, in order

**1. Contents, then open.** Haiku picks from 50,000 bytes of code as now, and may name up to 8 of about 250 entries to open; only then a short third call shows them. In the rejected second look plain code chose what to add; here Haiku does, from a wider view.
- *Expected:* 5 points (0 to 9), if it opens half of them and picks 8 of 10. When used: 0.1 to 0.2 cent and 0.6 s more.
- *Build:* small to middle; the third call exists on `review/second-look`. *Test:* $0.30 on used set 4, then about $1.20 on 40 new questions beside today's version.
- *Failed if* it opens under half of the places that only the contents show; or, on new questions, places rise by under 3 points or precision falls by over 3.

**2. The list twice as long, as the rival in the same test.** Two numbers to change. If it does as well, the contents are not worth their code.
- *Expected:* 3 points (0 to 7). *Test:* $0.30, then $0.70. *Failed if* Haiku picks under 70% of the listed places (now 78), or by the marks above.

**3. The tiny meaning model as a sixth view.** Free for each question; nothing leaves the computer.
- *Expected:* 2 points (0 to 4). *Build:* middle, with a 32 MB download that hfy does not have today. *Test of the list:* free, on the next new questions. *Failed if* the list gains under 2 points.

## Not worth doing

Walking along calls or imports; large meaning or sorting models on a laptop; more rounds of guessing; an ordinary small model instead of Haiku; copying the agents' prompts (they are plain, the skill is trained); training our own model.

## Limits

A one-line entry is weaker than seeing the code. Rounds of the same question count together. All questions are used up. Expected gains and prices are reckoned. No paid call was made, `labels/v1` was not opened, and the trial scripts were not kept.

## Sources

- **[C], GitHub:** OpenHands/codescout, lightonai/next-plaid (ColGrep), fenril058/fastcontext (copy of the withdrawn original), sxthunder/FuseSearch, CCChz233/reponav, MinishLab/semble, SalesforceAIResearch/SweRank, gersteinlab/LocAgent; state of 2026-12-26.
- **[S], arXiv:** 2603.17829 CodeScout, 2610.05099 ColGrep-Agent, 2606.14066 FastContext, 2601.19568 FuseSearch, 2609.08355 RepoNav, 2610.33958 fake-tool study. Also trychroma.com/research/context-1, morphllm.com (Haiku's steps), github.com/ickma2311/issue-loc-embed (the repeat).
- **[M], models:** potion-code-16M-v2 and all-MiniLM-L6-v2 (npm); EmbeddingGemma 300M and Qwen3.5-4B (Docker Hub `ai/`, run with llama.cpp).

BEST NEXT STEP: Spend about 60 cents on the used set 4 to see whether Haiku opens the right entries from a one-line table of contents, with a list twice as long as the rival.
