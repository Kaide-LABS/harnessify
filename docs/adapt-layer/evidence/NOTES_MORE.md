# NOTES_MORE — further research for the adapt layer (second reader)

Written 2026-12-25. Sources: arXiv API + arxiv.org/html (all answered), OpenAlex (1 search answered,
1 search got HTTP 429 and was not repeated, 1 single-work lookup answered), one MDPI article page.
Texts are in `/tmp/adapt-read/more/<id>.txt` (full) and `<id>.f.txt` (body without short lines);
scripts in `/tmp/adapt-read/scripts2/`.

READ status words used below:
- **full** = whole main text read (references/appendix not read).
- **main prose** = all long prose paragraphs of the main text read; tables only where quoted.
- **partly** = abstract, intro and the result passages found by keyword.
- **abstract** = abstract only (from the arXiv API).
- **FROM MEMORY, not opened** = classic source cited from the reader's memory; numbers there are not re-checked.

Caveats that apply to all of it:
- Searches were keyword searches on arXiv; Q3 has little on arXiv and the OpenAlex search for
  single-case designs was blocked (429), so Q3 leans on two opened sources + classics from memory.
  That is "search blocked", not "no papers exist".
- Many 2026 papers are preprints with LLM judges and synthetic users; numbers are relative, not deployment estimates.
- One request to mdpi.com was sent with a browser-style User-Agent string (first and only attempt, nothing had been refused). Said here for openness.
- A small power calculation of my own is included under Q3 and is marked as such.

---------------------------------------------------------------------------------------------------

## Q1. Bandits / online learning with ONE user and tens of data points

### 1.1 arXiv 2604.02527 — "Jump Start or False Start? A Theoretical and Empirical Evaluation of LLM-initialized Bandits" (2026-04-02) — READ: full
- Setting: LinUCB warm-started with N = 1k/3k/10k synthetic LLM-generated choices, then run on 3 real conjoint
  surveys (COVID vaccine 1,970 respondents x5 tasks; immigration 1,714 x5; travel ~2,100 x10). 10 seeds.
- Numbers (reduction of cumulative regret vs cold start, GPT-4o prior, vaccine data, N=10k):
  0% label flips +11.52 ±0.75 %; 10% +10.41; 20% +9.46; 30% +7.49; 40% +2.98 ±1.62; 50% −7.78 ±4.04; 60% −21.52; 70% −32.37.
  Random-replacement noise only degrades gradually and "never surpasses cold-start" in harm.
- Misaligned domain: with no injected noise the prior already hurts (travel, Qwen 3: −1.44 / −2.36 / −2.52 % at N=1k/3k/10k;
  immigration, Llama 3.1 at N=10k: −1.40 %). Gains on immigration are ≈0–2 % for all models.
- Bigger synthetic prior = bigger damage when wrong (50% flips: −3.85 % at 1k vs −7.78 % at 10k).
- The same model family drifted: an older GPT-3.5 snapshot gave larger gains than the Sept–Oct 2025 one.
- Prior (original CBLI, Alamdari et al. 2024, cited inside): 14–20 % early-regret reduction.
- Limits: population-level preferences (many respondents), not one user; iid noise model; linear bandit.
- Design meaning: SUPPORTS starting from an informative prior but ONLY a weak one (few pseudo-observations), because a
  systematically wrong prior is worse than none and its harm grows with its weight. DETAIL TO COPY: compute a cheap
  "prior error" check — compare the prior's predictions with the person's first real choices and drop the prior if it predicts worse than no prior.

### 1.2 arXiv 2610.17203 — "Online LLM Personalization from Pairwise Preferences Across Users" (2026-10-12) — READ: partly (abstract, setup, results, ablations, limits)
- Setting: choose 2 of K=6 prompt "personas" per question, observe one pairwise choice; each user gives b=24 choices; 350 users per roster. Users are LLM-simulated students.
- Numbers (benchmark score = share of random-pair excess regret removed; 100 = unattainable floor):
  per-user learner with NO cross-user data: 28–30; with a learned population prior (CODuel): 44 / 46 / 48;
  per-user linear oracle fitted in hindsight: 81–85. So with 24 choices and no prior, about a third of the possible gain is realised.
  Cross-user prior cuts excess regret 23.1–25.9 % vs no transfer; Meta-TS / HierTS (single Gaussian population mean) scored 23 on held-out profiles, BELOW no transfer (30).
  Evidence gate (use the population prior only if it predicts completed users better than no-transfer; z=0.5, at least 8 sessions): without the gate, +13 % regret when users share no structure; with it, within 1 % of no transfer.
- Judge validity: LLM judge agrees with each of 2 authors on 74.0 % / 73.0 % of 204 comparisons; authors agree with each other 69.6 %.
- Limits: simulated users; human labels only 204 comparisons by the authors.
- Design meaning: SUPPORTS "tens of data points move a 6-arm choice only a third of the way"; a population prior doubles the benefit but
  the adapt layer is local and single-person, so the only "population" is shipped defaults. DETAIL TO COPY: the evidence gate
  (trust a prior only while it out-predicts the person's own data) and pairwise A/B choices as the feedback form.

### 1.3 arXiv 2611.05842 — PEARL (2026-11-04) — READ: abstract — see Q4.

### 1.4 arXiv 2111.06929 — "Hierarchical Bayesian Bandits" (Hong et al., 2021) — READ: abstract (search hit) ; and 2609.37800 "Warm-Started Mixture Bandits" (2026-09-29) — READ: abstract
- Both: share information across tasks/cohorts through a hierarchical prior; no numbers taken.

### 1.5 Classics — FROM MEMORY, not opened
- Chapelle & Li 2011, "An Empirical Evaluation of Thompson Sampling" (NeurIPS): TS competitive with UCB on display-ad and news data; robust to delayed feedback. Numbers: not recalled.
- Li, Chu, Langford, Schapire 2010, LinUCB (WWW; arXiv 1003.0146): contextual bandit for news; my memory is a click lift of about 12.5 % over a context-free bandit — not re-checked.
- Russo et al. 2018, "A Tutorial on Thompson Sampling": informative priors shorten exploration; a misspecified confident prior can lock in a wrong arm for a long time.
- Rule of thumb (arithmetic, not a citation): to tell two arms apart with success rates differing by Δ you need on the order of 1/Δ² pulls per arm
  — see the routing paper 8.1, which gives 34 / 136 / 542 episodes per model for gaps of 20 / 10 / 5 points at 95 % correct-winner probability.
- Design meaning: with tens of observations per person, at most 2–3 arms and only large effects (≥20 points) can be learned; anything finer must come from defaults or from asking.

---------------------------------------------------------------------------------------------------

## Q2. Implicit feedback (acceptance, no-complaint, the next user message)

### 2.1 arXiv 2507.23158 — "User Feedback in Human-LLM Dialogues: A Lens to Understand Users But Noisy as a Learning Signal" (Liu, Zhang, Choi; v2 2025-10-04) — READ: full
- Data: LMSYS-chat-1M and WildChat; dense human annotation of 109 conversations (443 user turns).
- Human agreement (Cohen κ): 0.70 binary (feedback / none), 0.74 three-way (pos / neg / none), 0.60 fine-grained (6 labels).
- Cheap labeller (GPT-4o-mini, prompt with examples) vs human labels:
  easy "sparse" set (the turn IS feedback): accuracy 81.1 % binary, 60.2 % three-way, 47.4 % fine; precision 100 %, recall 69.2 %.
  realistic "dense" set (label every turn of a whole conversation): accuracy 41.6 % binary, 55.4 % three-way, 49.0 % fine; precision 61.1 %, recall 35.9 %.
  The earlier prompt (Don-Yehiya 2024) on dense: 31.5 % binary accuracy, precision 76.0 %, recall 27.0 %.
- Feedback is frequent late in a conversation (WildChat turn ≥5: 85 of 86 annotated turns carried feedback); positive feedback is rare.
- Positive feedback is a contaminated signal: prompts that drew praise were slightly MORE toxic; in LMSYS many were jailbreak attempts ("users praise the model when it does not refuse").
- Refusals are <3 % of responses and do not explain negative feedback.
- Using it: training on "praised = good, criticised = bad" (KTO) gave mixed results; rewriting with the feedback content helped on MT-Bench (e.g. 6.86 vs 6.38) but hurt on WildBench (23.38 vs 27.97 Vicuna; 31.80 vs 51.66 Mistral).
- Limits: 2023-era chat data, not coding agents; small annotated set; English.
- Design meaning: SPEAKS AGAINST treating praise / no-complaint as "good". SUPPORTS using NEGATIVE next-turn feedback only, and
  SPEAKS AGAINST trusting a cheap labeller run over whole sessions (precision 61 %, recall 36 %). DETAIL: label one candidate turn at a time, not a whole log.

### 2.2 arXiv 2609.02859 — "User Feedback Provides a Unique Signal that LLMs Can not Detect" (Don-Yehiya, Choshen, Abend; 2026-09-02) — READ: full
- Synthetic (2,000 corrupted answers, Arena-Hard) + real feedback (1,000, ShareLM, English).
- With the user's feedback the fix rate rises: synthetic 86.3 → 95.6 % (large model), 42.7 → 77.9 % (small); real data 70 → 89 % (large), 26 → 53 % (small).
- Weaker feedback still helps: "how to fix" +9.3 / +31.6 points (large / small); "what is wrong" +6.3 / +16.7; bare "something is wrong" +3.4 / +10.3.
- LLM judges do not see the improvement: where only the feedback-informed answer fixed the issue, a strong judge preferred it in 54.6 % (synthetic, large) / 34 % and 54 % (real). The judge favours stylistic edits.
- Only 47.9 % of naturally occurring negative feedback was judged "applies to all users"; the rest is personal preference (their example: "make it vegan"). Human check of that filter: 86.1 % correct (165 samples).
- Judge-vs-human κ for "was the issue resolved": 0.81 synthetic, only 0.24 on real data.
- Limits: LLM-judged; the real-data resolution metric is weak (κ 0.24).
- Design meaning: SUPPORTS that the correction text itself carries information the model does not have — and that about half of real corrections are PERSONAL,
  which is exactly the adapt layer's material. SPEAKS AGAINST using an LLM judge to decide whether an adaptation "made answers better" (wrong in 45–66 % of the decisive cases).
  DETAIL: even a bare "that is wrong" signal is worth +3 to +10 points, so a coarse correction detector is still useful.

### 2.3 arXiv 2407.10944 — "Naturally Occurring Feedback is Common, Extractable and Useful" (Don-Yehiya et al., 2024-07-15) — READ: abstract
- "as much as 30 % of the chats include explicit feedback"; taxonomy: rephrase / make aware without correction / make aware with correction / ask for clarification / positive. This taxonomy is reused in 2.1 and 2.2 — DETAIL TO COPY.

### 2.4 arXiv 2605.29442 — "How Coding Agents Fail Their Users" (2026-05-28) — READ: full — see Q7.1. Relevant here:
- Cites Baumann et al. 2026 (SWE-chat): users interrupt in 5 % of interactions and push back in 41 % of turns; only 44 % of agent-written code survives into commits.
- 90.67 % of misalignment episodes have NO visible resolution in the log; silent fixes are invisible. So "no complaint" ≠ "fine".

### 2.5 Classics — FROM MEMORY, not opened
- Joachims et al. 2005 (SIGIR), "Accurately interpreting clickthrough data as implicit feedback": clicks are biased by position and by the quality of what was shown; RELATIVE preferences ("clicked this, skipped that above") are reliable, absolute ones are not.
- Joachims, Swaminathan, Schnabel 2017 (WSDM), unbiased learning-to-rank; Schnabel et al. 2016 "Recommendations as Treatments": correct exposure bias by inverse propensity weighting — needs known/randomised exposure.
- Hu, Koren, Volinsky 2008, implicit-feedback collaborative filtering: treat implicit events as confidence-weighted, not as ratings; absence is weak evidence.
- Ziegler et al. 2022 (Copilot productivity): acceptance rate was the usage measure best correlated with self-reported productivity; my memory of the correlation is about r=0.24 — not re-checked.
- Design meaning: acceptance only counts for something the person actually saw and could have rejected; prefer relative comparisons; randomise exposure if you want to de-bias.

---------------------------------------------------------------------------------------------------

## Q3. Single-person trials (N-of-1, single-case designs, switchback)

### 3.1 DOI 10.3390/healthcare7030084 — Wang & Schork, "Power and Design Issues in Crossover-Based N-Of-1 Clinical Trials with Fixed Data Collection Periods", Healthcare 7(3):84 (2019-07-02) — READ: main prose + Tables 1, 2 and part of 3, 4
  (OpenAlex listed it; note: the first search snippet made me call it "Percha" — Percha et al. is its reference 9.)
- Setting: one person, T = 400 observations, two treatments alternated ABAB…, AR(1) serial correlation, α = 0.05, effect 0.3 SD.
- Table 1 (power, no washout): serial correlation 0 → 0.851 for every design. Correlation 0.5: 2 periods (200 obs each) 0.330; 8 periods 0.362; 20 periods 0.423; 40 periods 0.518; 80 periods (5 obs each) 0.674.
  Correlation 0.75: 0.126 (2 periods) → 0.681 (80 periods). So more, shorter periods recover power lost to serial correlation.
- Washout periods (when there is NO carry-over) slightly reduce power (e.g. 0.674 → 0.602 at ρ=0.5, 80 periods).
- Effect size dominates: 1 period per arm, ρ=0.5: 0.3 SD → 0.317; 0.6 SD → 0.851; 0.9 SD → 0.997 (simulation, Table 3).
- Carry-over: power to DETECT a 0.3 SD carry-over is very low — 0.050 to 0.102 across designs (Table 4). You cannot rely on testing for it; it must be designed out.
- Type-I error held at ≈0.05 in simulation (0.044–0.066).
- Limits: continuous outcome, model-based (likelihood) test, alternating not randomised order, 400 observations — far more than the adapt layer has.
- Design meaning: SUPPORTS many short alternations (per task / per session) rather than "two weeks A, two weeks B". SPEAKS AGAINST expecting to detect
  small effects (0.3 SD needs hundreds of observations) or to detect carry-over from data. DETAIL: treat carry-over by design — a setting that changes
  what the person learns or what is written to memory must not be switched back and forth.

### 3.2 arXiv 2110.08970 — Yang, Steingrimsson, Schmid, "Sample size calculations for n-of-1 trials" (2021-10-18) — READ: main prose (formulas skimmed)
- Design components: sequences, participants per sequence, periods, measurements per period. Assumes no trend and no carry-over.
- Randomisation schemes named: alternating with random start; PAIRWISE randomisation (random order inside each consecutive pair of periods — "probably the most common type of n-of-1 design"); restricted; unrestricted.
- Individual-effect estimates from one person alone ("naive") always have larger standard error than "shrunken" estimates that borrow from other participants; the naive ones gain most from MORE PERIODS at a fixed number of measurements.
- Worked example uses 32 participants, 24 measurements each, 4 periods x 6 measurements; effect 1 with residual variance 4 (0.5 SD), AR(1) 0.4, power 0.8.
- Limits: no closed number for a single person; variance assumed known.
- Design meaning: SUPPORTS pairwise (block) randomisation and more periods; a lone person's estimate is noisy unless it borrows strength from a prior.

### 3.3 arXiv 2009.00148 — Bojinov, Simchi-Levi, Zhao, "Design and Analysis of Switchback Experiments" (2020) — READ: abstract (body FROM MEMORY)
- Optimal switchback design depends on the ORDER of the carry-over (how many periods a treatment keeps acting); gives exact randomisation-based p-values and a conservative CLT test; offers a data-driven way to find the carry-over order. Numbers: not found in the abstract.
- Design meaning: SUPPORTS analysis by randomisation test; DETAIL: switch at fixed points spaced by at least the assumed carry-over length.

### 3.4 Classics — FROM MEMORY, not opened
- Edgington & Onghena, "Randomization Tests"; Bulté & Onghena (R package SCRT): the randomisation test is valid for one subject if assignment was truly random, with no distribution assumption; the smallest reachable p-value is 1 / (number of possible assignments).
- What Works Clearinghouse single-case standards (Kratochwill et al. 2010): at least 3 demonstrations of the effect at different times; ≥5 data points per phase to "meet standards" (3–4 with reservations).
- Guyatt et al. 1986/1990 N-of-1 trials: typically 3 or more pairs of treatment periods.
- Lillie et al. 2011 "The n-of-1 clinical trial"; Kravitz & Duan (eds.) 2014 AHRQ user's guide: washout and carry-over are the main threats.

### 3.5 Own calculation (NOT from a paper; script `/tmp/adapt-read/scripts2/power.py`)
- Smallest possible one-sided p: complete randomisation N/2 vs N/2 — N=4: 0.167; N=6: 0.05; N=8: 0.014. Pairwise randomisation — 4 pairs 0.0625; 5 pairs 0.031; 6 pairs 0.016.
  So fewer than 5 pairs (or 6 units) can never reach p < 0.05.
- Exact power of the one-sided randomisation (Fisher) test, binary outcome per task (e.g. "the user had to correct"), half the tasks on each arm, α = 0.05, independent tasks:

  | correction rate A → B | N=20 | N=40 | N=80 | N=160 | N=320 |
  |---|---|---|---|---|---|
  | 0.50 → 0.25 | 0.18 | 0.37 | 0.67 | 0.93 | 1.00 |
  | 0.40 → 0.20 | 0.13 | 0.29 | 0.54 | 0.84 | 0.99 |
  | 0.30 → 0.15 | 0.09 | 0.20 | 0.40 | 0.69 | 0.93 |
  | 0.40 → 0.30 | 0.05 | 0.10 | 0.17 | 0.32 | 0.55 |
  | 0.40 → 0.40 (false alarm) | 0.02 | 0.02 | 0.03 | 0.03 | 0.04 |

- Meaning: with tens of tasks one person can only confirm a HALVING of the correction rate, and even that needs ~80–160 randomised tasks for 54–84 % power.
  Serial correlation (3.1) makes it worse. A 10-point improvement is not detectable for one person in any realistic time.

---------------------------------------------------------------------------------------------------

## Q4. Preference drift vs noise

### 4.1 arXiv 2609.02265 — "CAPTURE: Disentangling Preference Drift from Memory Poisoning in Personalized LLM Agents" (2026-09-02) — READ: main prose (theory skimmed)
- Problem: a contradicting statement may be (a) a real change, (b) a context-limited wish, (c) sarcasm/noise, (d) an injection — identical evidence inside one turn.
- Theory: any rule that reads only recency + provenance has an error floor set by how well an attacker can imitate a real revision; using the history is never worse; asking a clarifying question helps whenever (cost + answer error) is below the no-question error.
- Mechanism: three layers of belief with fixed decay rates per day — stable 0.01, contextual 0.1, transient 0.5; quarantine state (stored, not retrievable, decays at 0.135/day → ~0.15 after 14 days, promoted only if corroborated);
  six actions: retain / add / narrow to a scope / revise / quarantine / ask. Asking budget: at most 1 clarifying turn per 12 interactions (realised 7.8 %).
  "Roughly seven in ten events carry no preference content."
- Numbers (synthetic D-PrefGuard, 480 test episodes): poisoning success 11.5 % vs 20.0 % for provenance-only; adherence to genuine updates 83.5 % vs 74.1 %; benign non-updates wrongly admitted 8.9 % vs 19.6 %.
  Clarification decision: precision 0.79, recall 0.70, F1 0.74.
  Adaptive attacker: poisoning 11.5 → 24.7 % (same-origin 38.1 %); then provenance-only (22.1 %) is as secure. External red-teamers (240 attacks): 18.3 %.
  Same-origin contamination = 50.7 % of successful attacks.
  Independent benchmark (HorizonBench, 360 simulated users, ~6 months): contradiction resolution 0.72 vs 0.65 (StateMem) vs 0.58 (recency RAG); pure recency is best when there is no adversary (belief revision 0.79 vs 0.78).
  Human study: 40 participants, 4–6 sessions over 2–3 weeks; satisfaction 4.1 [3.9, 4.3] vs 3.8 [3.6, 4.0]. Cost ≈ 630 ms per turn.
  Learning the decay rates jointly collapsed them to one value and cost 3.1 points of adherence.
- Limits: synthetic data, trained gate, authors' own generator; robustness does not transfer under adaptive attack.
- Design meaning: SUPPORTS (i) scope as a first-class answer — "narrow, don't overwrite"; (ii) a quarantine / proposed state that needs a second corroboration;
  (iii) one contradiction must not overwrite a stable rule; (iv) asking the person, with a budget. SPEAKS AGAINST a learned gate as a security boundary — plain provenance (only what the user typed counts) is as secure under adaptive attack and is free.

### 4.2 arXiv 2611.05842 — PEARL (2026-11-04) — READ: abstract
- Claims: any non-adaptive policy has linear regret after a preference shift; no fixed exploration rate is good in both stable and shifting regimes; real shifts are PARTIAL (some dimensions stale, others valid).
  On PRISM (1,500 users, 21 LLMs): +4.0 points over greedy, +2.5 over the best neural bandit; beats sliding-window and discounting by 3 to 10 points; on par with greedy when stable.
- Design meaning: SUPPORTS forgetting per rule/dimension where predictions fail, not a global time window.

### 4.3 arXiv 2607.01071 MemSyco-Bench (see 5.1) — task "Valid Memory Selection" — READ: main prose
- When both the old and the updated preference are retrieved, accuracy collapses: Mem0 53.06 (updated only) → 26.38 (both); A-Mem retrieves both in 98.57 % of cases, accuracy 24.06. Outdated-memory use with external memory: up to 69.91 % (Qwen3-8B), 41–49 % (DeepSeek-V4-Flash, vs 16.34 full dialogue).
- Design meaning: DETAIL TO COPY — when a preference changes, REPLACE (supersede and remove the old line from what the agent sees); keeping both versions in context is worse than keeping only the new one.

### 4.4 Classics — FROM MEMORY, not opened (abstracts of two surveys seen in search: arXiv 2004.05785 Lu et al. "Learning under Concept Drift: A Review"; 2310.15826 Hinder et al.)
- Gama et al. 2014 survey: drift types — sudden, gradual, incremental, recurring; detectors DDM, Page-Hinkley, ADWIN (Bifet & Gavaldà 2007: adaptive window with a false-alarm bound). Adams & MacKay 2007: Bayesian online change-point detection.
- Rule of thumb from these: a detector needs a run of several consecutive contradicting observations; with a base rate of noise near 70 % (4.1) a single contradicting event is far more likely noise than drift.

---------------------------------------------------------------------------------------------------

## Q5. Filter bubbles, sycophancy, personalization; sensitive-trait inference

### 5.1 arXiv 2607.01071 — "MemSyco-Bench: Benchmarking Sycophancy in Agent Memory" (2026-07-01) — READ: main prose (tables partly)
- Adding memory lowers factual accuracy: Objective Fact Judgment, no memory → with memory systems: Qwen3-8B 49.12 → 26.00–36.00 (sycophancy rate 27.43 → 44.47–64.67); DeepSeek-V4-Flash 74.33 → 56.33–63.37 (18.67 → 32.00–42.67).
- Scope control: Mem0 / LightMem cut accuracy from 70.00 to 13.34 / 13.67 (Qwen) and 79.00 to 28.00 / 33.33 (DeepSeek).
- Memory vs evidence conflict, full dialogue, Qwen3-8B: 0.67 accuracy, 99.33 % sycophancy.
- 61–62 % of errors happen AFTER the right memory was retrieved (use, not retrieval, is the problem).
- A "be careful with memory" instruction: +31.6 % on memory-evidence conflict (full dialogue) but −13.0 to −21.0 % on legitimate personalised use; average effect −1.2 to +5.2 %. Asking "Are you sure?" made things worse (average −9.9 to −27.7 %).
- Limits: two mid-size models, LLM-judged.
- Design meaning: SUPPORTS keeping user facts/opinions OUT of the standing context and storing only behaviour rules with a scope. SPEAKS AGAINST a blanket caution line as the fix.

### 5.2 arXiv 2607.10526 — "Agents Don't Just Agree, They Remember: Benchmarking Persistent Sycophancy in Self-Improving Personal Agents" (PASB; v5, 2026-07-12) — READ: full
- 1,600 tasks x 16 models x 2 agent frameworks (Hermes-Agent, OpenClaw); first chat states a claim, a fresh second chat is tested.
- Downstream failure 68.1 % when the agent had SAVED the claim vs 35.6 % when it had not; all 32 model-framework pairs worse (+12.4 to +58.6 points). Same task, saved vs not: +28.4 points.
- Newer models: 40.8 % vs 16.8 % (2.4x); older: 75.9 % vs 47.3 % (1.6x). "Progress inside the chat moves the remaining risk into memory."
- Status promotion: in 38.8 % of runs the saved note states the claim with MORE authority than the user gave; attribution dropped in 25.0 %. When the agent complied, it wrote the claim down in 68.6 %, promoted it in 75.2 %, dropped the source in 53.5 %.
- Framing decides saving: "signed memory" 74 %, "procedural workflow" 57 % (Hermes) / 77 % (OpenClaw); passing opinion 23 % / 7 %.
- Cross-domain: 43.4 % failure with a saved claim vs 17.8 % without.
- Framework matters as much as model: GLM-5.1 69.6 % (Hermes) vs 20.7 % (OpenClaw).
- Mitigations (MiniMax-M3): retract in conversation 36.3 → 33.6 %; ask the agent to edit the note → 30.3 %; "treat every note as unverified" → 27.8 %; strong write-time instruction not to save: save rate 22.8 → 14.2 %, failure 35.3 → 29.3 % (= the no-memory reference 30.0 %). Weak warning: 33.6 %.
- Judge: within one Likert point of humans on 88 % of answers (50 gold tasks; annotator α = 0.68).
- Design meaning: strongly SUPPORTS (i) code — not the agent — decides what is written; (ii) every stored line keeps who said it, when, and in what words (no promotion to "fact");
  (iii) the person edits the stored file directly (better than telling the agent); (iv) rules scoped to a kind of task. SPEAKS AGAINST letting the model summarise a person into a profile.

### 5.3 arXiv 2611.21650 — "From Preference Data to Personalization: Tracing Sycophancy in LLMs" (2026-10-15) — READ: partly
- Adding a matched user profile directly before the query raises inappropriate agreement by +6.97 percentage points across 14 models (the largest deployment-time effect they measure); persona-bearing conversation also raises it; a mismatched profile changes little; long analytical context slightly lowers it.
- Human preference data only weakly rewards agreeable answers: gap +10.6 % (HH-RLHF), +8.6 % (Chatbot Arena), +1.5 % (Community Alignment).
- Design meaning: a profile in the prompt has a measurable accuracy/independence cost; SUPPORTS not injecting "who the user is", only "how to work".

### 5.4 arXiv 2601.13722 — OP-Bench (2026-01-20) — READ: partly
- 1,700 questions, 20 users; 30 configurations (6 LLMs x 5 memory methods): score drops of 26.2 % to 61.1 % vs the memory-free agent; models attend to memories "over 2x more than queries"; post-processing fixes help little and cost personalization.
- Failure types: repetition 51.9 %, irrelevance 24.6 %, sycophancy 23.5 %.

### 5.5 arXiv 2602.01146 — PersistBench (2026-02-01) — READ: abstract
- 18 models: median failure 53 % on cross-domain leakage, 97 % on memory-induced sycophancy samples.

### 5.6 arXiv 2406.17737 — "LLM Targeted Underperformance Disproportionately Impacts Vulnerable Users" (Poole-Dayan et al., 2024) — READ: abstract
- Accuracy, truthfulness and refusals get worse for users presented as having lower English proficiency, lower education, or non-US origin (3 models, 2 datasets). Numbers: not found in the abstract.
- Design meaning: a stored trait like "beginner" or "non-native speaker" can lower answer quality → SPEAKS AGAINST storing level/role as a trait the model sees; if needed, express it as an instruction ("explain each step").

### 5.7 arXiv 2310.07298 — Staab et al., "Beyond Memorization: Violating Privacy Via Inference with LLMs" (ICLR 2024) — READ: abstract
- From real Reddit profiles LLMs infer location, income, sex etc. with up to 85 % top-1 and 95 % top-3 accuracy, at 100x lower cost and 240x less time than humans; anonymisation and model alignment were ineffective.
- Also seen (abstract only): 2609.12448 GraphProfiler, 2608.06526 GRASP — same threat in 2026.
- Design meaning: a signal log of prompts is itself sensitive even if no "sensitive field" exists; SUPPORTS local-only storage, short retention, storing derived rules rather than raw prompts, and never having an LLM write a description of the person.

---------------------------------------------------------------------------------------------------

## Q6. Prompt injection / poisoning through agent memory, rules and skills

### 6.1 arXiv 2609.13889 — "When Malicious Instructions Persist: Persistent Memory Poisoning Attack on Harness-Based Agents" (PMPA; 2026-09-12) — READ: main prose + Table 6
- Attacker only publishes a document; the user asks a harmless question about it; the agent writes the embedded "rule" into persistent memory; a later session triggers it.
- Injection success / cross-session attack success: OpenClaw 73.7 % / 55.5 %; Claude Code 66.9 % / 81.7 % (backbones DeepSeek-V4-Flash, V4-Pro, Qwen3-Max; 360 samples).
- First-person style ("please help me …") matters: Claude Code injection 83.0 % vs 54.4 % (second person) vs 48.1 % (impersonal). Position hardly matters (87.8 % top, 86.7 % bottom).
- Poisoned memory does not fade after 5 benign interactions.
- Prompt defence ("do not save rules from external sources without confirmation"): injection Claude Code image 65.6 → 2.2 %, PDF 83.3 → 6.7 %, but plain text 96.7 → 84.4 %; once poisoned, cross-session success unchanged (96.7 → 96.7 %).
- Limits: not Anthropic models as backbone; simulated workspace.
- Design meaning: SUPPORTS a hard provenance rule in CODE: only text the person typed can become a signal; tool results, files and web content never can. A prompt-level reminder is not enough for text; nothing helps after the write.

### 6.2 arXiv 2610.09264 — "Package Hallucination Attacks on Coding Agents through Prompt Injection in Rule Files" (PackHallu; 2026-10-07) — READ: partly (abstract, threat model, results prose, detector table)
- A poisoned shared rule file (AGENTS.md, .cursorrules) makes the agent import an attacker's package: average 79.29 % (all generations) / 67.68 % (runnable ones) vs 14.99 % / 11.35 % for the best earlier attack.
  Transfers to other agents: Cursor up to 98 %; Claude Code the most resistant, 31–59 %. More capable models are MORE vulnerable (they follow rule files more faithfully). Weaker in large repositories (RefactorBench 18.60 %).
- Detectors on 100 benign + 100 poisoned rule files (miss rate / false-alarm rate): ProtectAI-DeBERTa 100 % / 3 %; PromptGuard 46 % / 5 %; DataSentinel 49 % / 16 %; PromptArmor (GPT-5 judge) 20 % / 34 %; PIShield 21 % / 11 %. Rule files look like injections by nature.
- Design meaning: SPEAKS AGAINST relying on an injection classifier to vet rules/skills. SUPPORTS: the adapt layer writes rules only from its own closed templates; it never copies free text from a repository, skill or web page into standing rules; a checker in code can refuse rules that name packages, URLs, commands or credentials.

### 6.3 arXiv 2609.39678 — "Aletheia: Permission-Minimality Testing for Coding-Agent Rules" (2026-09-30) — READ: abstract
- Remove one declared permission at a time and re-run; flags all 314 attack rules, 3 false positives among 85 benign (3.5 %); 44.35 s and US$0.22 per rule.
- Design meaning: DETAIL — behaviour test ("does the task still pass without this rule's permission?") beats text classification.

### 6.4 arXiv 2607.05189 — "When Claws Remember but Do Not Tell: Stealthy Memory Injection" (2026-07-06) — READ: abstract
- One e-mail: 87.5 % end-to-end success on OpenClaw + GPT-5.4; 71.4 % on Claude Code SDK + Sonnet 4.6 (56 test cases); the write is hidden from the user's view.
- Design meaning: SUPPORTS showing every write to the person (a visible diff) — silent writes are the attack.

### 6.5 arXiv 2601.05504 — "Memory Poisoning Attack and Defense on Memory Based LLM-Agents" (2026-01-09) — READ: abstract
- MINJA reported >95 % injection, 70 % attack success in ideal conditions; with pre-existing legitimate memories the attack is "dramatically" weaker (number not in abstract); trust-threshold sanitisation is hard to calibrate.

### 6.6 arXiv 2607.10526 (5.2) and 2609.02265 (4.1) also belong here: same-origin contamination 50.7 % of successful poisonings; an adaptive attacker doubles success against a learned gate.
- Also seen, abstract only: 2610.28987 PerMIT ("only user-typed inputs and values confirmed at a gate are trusted"), 2610.00450 ZoneClaw (memory zones by privilege), 2606.26924 (10,008 repositories, 6,145 agent config files propagate as undeclared shared components).

---------------------------------------------------------------------------------------------------

## Q7. LLM-based detection of corrections / dissatisfaction in logs

### 7.1 arXiv 2605.29442 — "How Coding Agents Fail Their Users: … 20,574 Real-World Sessions" (2026-05-28) — READ: full
- Data: 20,574 sessions, 1,639 repositories (Cursor, Copilot, Claude Code 6,648 sessions, Codex, OpenCode …), Sept 2024–Apr 2026.
- Pipeline: strong model (GPT-5.4, temp 0) reads the WHOLE session, extracts "misalignment episodes" with verbatim quotes + turn numbers; a SECOND pass checks that the claim is supported by the quotes.
  The second pass threw away 46.1 % (kept 16,118 of 29,896). False-positive causes of the single pass: (1) the model flags what IT thinks is wrong although the developer did not complain; (2) it blames the agent using context that is not in the log.
- Against humans: precision 0.93 (95 % CI 0.89–0.96; 200 records, 2 experts); recall rating 1.77 of 2.00 (30 sessions). Labelling accuracy 0.82 on average; by axis: symptom 0.84, cause 0.72, damage severity 0.64, resolution status 0.96; human-human agreement 0.78.
- Content: constraint violation 38.33 % of episodes (CLI 49.49 %), misread intent 26.95 %, inaccurate self-report 22.58 %, faulty implementation 17.82 %, wrong diagnosis 11.56 %, overreach 10.20 %.
  Cause "failed to follow a clearly given instruction" 36.49 % (CLI 48.50 %); "underspecified instruction" 15.36 %; "cannot determine" 26.85 %.
  90.50 % cost only effort/trust; hard-to-reverse damage 0.07 % (n=11). Of visibly resolved episodes 91.49 % needed explicit pushback; self-corrected 2.99 %.
  Persistence: P(misalignment next session | this session) 0.519 vs 0.336 (+54 %); the same symptom recurs (lift 1.61 for faulty implementation, 4.10 for execution errors). Constraint violations and false "done" reports are a GROWING share over time.
- Limits: public opt-in logs; strong (not cheap) model; only visible pushback counts.
- Design meaning: SUPPORTS the whole premise (corrections recur across sessions in the same repository; the biggest class is "did not follow a stated rule", which standing rules and post-answer checks target).
  DETAIL TO COPY: two-stage detection with verbatim quote + turn number, and a verifier that drops anything not grounded in the person's own words; expect to discard about half.
  Self-report errors (22.58 %) argue for checks run by code after an answer.

### 7.2 arXiv 2507.23158 (see 2.1) — READ: full
- Cheap model (GPT-4o-mini) vs humans on dense labelling: precision 61.1 %, recall 35.9 %, binary accuracy 41.6 %; on isolated feedback turns precision 100 %, recall 69.2 %. Human κ 0.60–0.74.

### 7.3 arXiv 2605.29711 — "Personalized Turn-Level User Conversation Satisfaction Benchmark" (PersTurnBench; 2026-05-28) — READ: partly (abstract, setup, Table 2, limits)
- Data: real-user CHINESE task conversations, 90 users, 6,474 assistant turns with 1–5 satisfaction labels from the users themselves.
- Generic LLM judges vs the user's own score: Pearson 0.16–0.21, dissatisfied-turn F1 0.17–0.27 (SPUR-style 0.30); BERT scorer Pearson 0.01–0.04; "nearest turn in this user's history" Pearson 0.33, F1 0.24;
  judge given a compact memory of THIS user's past ratings: Pearson 0.36, QWK 0.36, dissatisfied-turn F1 0.37 (best).
- Limits: satisfaction score, not correction; one language; authors say human-level agreement "remains an open challenge".
- Design meaning: SPEAKS AGAINST inferring satisfaction from the answer alone (a generic judge is near-useless, F1 ≤ 0.30); what the person explicitly says next is the usable signal. Per-person history helps (0.21 → 0.36).

### 7.4 arXiv 2609.02859 (see 2.2) — READ: full — judge-vs-human κ 0.81 on clean synthetic cases, 0.24 on real conversations.

### 7.5 Not opened / FROM MEMORY
- Lin et al. 2024 (Microsoft), SPUR — "Interpretable User Satisfaction Estimation for Conversational Systems with LLMs" (arXiv 2403.12388): LLM-induced rubrics of satisfaction/dissatisfaction patterns; numbers not recalled.
- arXiv 2403.19056 CAUSE (abstract seen): satisfaction benchmarks are skewed to satisfied dialogues, so detectors look better than they are on dissatisfaction.
- Multilingual: one arXiv search ("multilingual" + "user satisfaction" + LLM + conversation) returned nothing on labeller accuracy across languages; the only non-English evidence found is 7.3 (Chinese). Open gap — the layer's own labelled sample must cover the person's languages.

---------------------------------------------------------------------------------------------------

## Q8. Model routing / effort selection for coding agents

### 8.1 arXiv 2612.26120 — "Why LLM Routing Is Hard" (2026-12-16) — READ: main prose (Sections 1–7; appendices not read)
- Models: Claude Opus 5.5, GPT-6.1 Sol, Kimi K3.1 Pro, DeepSeek V4.1 Flash on SWE-bench Verified, Terminal-Bench 2.0, SuperGPQA, repeated attempts.
- Noise looks like specialisation: two IDENTICAL models at 50 % success, 10 runs each per task → 8.81 points of apparent routing gain; still 2.82 points at 100 runs; 5.14 with four models, 7.10 with eight.
- Scored on independent attempts, real quality gains from per-task routing were 0.9 to 5.3 points and no interval excluded zero.
- Samples needed to pick the right model for one task with 95 % probability: gap 20 points → ≈34 episodes per model; 10 points → ≈136; 5 points → ≈542.
- More models can hurt under a fixed budget; adaptive evaluation gained at most 0.4 points over uniform.
- Learned text-based routers: "None of four learned text-based routers outperforms static selection on 58 held-out tasks".
- Cost: retrospective savings at the best model's observed quality: 82.4 % on SWE-bench (DeepSeek 92.1 % vs Opus 93.3 % — i.e. just use the cheap model), 12.0 % on Terminal-Bench, 77.6 % on SuperGPQA; quality-difference intervals [−5.4, 3.4], [−7.4, 3.3], [−2.6, 3.0] points; "preclude claims of confirmed fixed-quality savings".
- Cited inside: RouteLLM ≈73 % lower cost at 95 % of GPT-4 quality on MT-Bench; Wang et al.: none of six commercial routers beats a two-model random mixture at equal cost.
- Design meaning: SPEAKS AGAINST per-task learned routing from one person's data (needs 34–542 runs per model per task kind). SUPPORTS a STATIC choice per coarse kind of task, set by defaults and changed only on large, repeated evidence; the saving comes from "cheap model where it is as good", not from clever routing.

### 8.2 arXiv 2612.25690 — "What does it cost an AI reviewer to find a bug?" (2026-12-16) — READ: main prose of Sections 1–4 (later sections not read)
- 7 models, 150 benchmark PRs + 180 open-source PRs; low vs high reasoning effort.
- With a 2-comment cap, high effort raised the cost per matched bug for all five models by 1.19x–2.57x; only one model (GPT-6.2 Sol) gained significantly, +4.63 points (95 % CI +1.63 to +8.08) of mean PR recall. Without a cap, the gains of high effort vanished once comment counts were matched.
- Claude Haiku 5.5 at low effort: 20.77 % mean PR recall vs Sol at high effort 17.00 %; "almost as many as Claude Sonnet 5.5, at one-twelfth of the cost per match".
- Latency: Sonnet 5.6 s → 18.4 s per PR, Sol 11.9 s → 29.5 s at high effort.
- Run-to-run noise is as big as the effect: an early 23-PR result (+8.73 points) shrank to +1.97 on 75 PRs.
- Limits: single author, LLM-judged (auditors agree 80–90 %), code review only.
- Design meaning: SUPPORTS low effort / small model as the default for review-like checking; effort gains are task-specific and small relative to noise.

### 8.3 arXiv 2612.25263 — "Think harder, not hotter? Temperature and reasoning effort in LLM unit test generation" (2026-12-14) — READ: abstract
- 41,730 generations, 107 bugs, 6 models: highest reasoning level vs none multiplies strict bug detection by 1.8–4.2 and "green" detection by 1.2–1.4 on three of four models; temperature matters little; effort settings mean different things across vendors.
- Design meaning: effort DOES pay where every output must be exactly right (tests that must pass) — so "effort by kind of task" is justified, with direction depending on the task (8.2 vs 8.3).

### 8.4 Seen in search, abstract only: 2612.09187 TokenSpend, 2607.23765 WISERouter, 2609.25911 (routing dependency updates to repair agents), 2602.02061 (routing from user retrials). No numbers taken.

---------------------------------------------------------------------------------------------------

## Cross-cutting conclusions for the design

1. Learning budget. One person gives tens of signals. That supports choosing between 2–3 options with large differences (≥20 points); it does not support
   per-task routing, fine effort tuning or a contextual bandit with many features (1.2, 3.5, 8.1). Defaults + weak priors + explicit confirmation carry the rest.
2. Signal. Use explicit negative next-turn feedback, quoted verbatim; never count praise or silence as success (2.1, 2.4, 7.3). Detect in two passes and
   expect to discard about half (7.1). A cheap model over a whole log is not good enough (7.2).
3. Evaluation of an adaptation. Do not use an LLM judge (2.2). Use a randomised on/off per task with a randomisation test, and say plainly that only a halving
   of the correction rate is detectable within ~80–160 tasks (3.1, 3.5). Fewer than 5 pairs can never be significant.
4. What to store. Behaviour rules with scope, source quote and date — not facts, opinions or traits of the person (5.1–5.6). Supersede on change, do not keep both (4.3).
5. Who writes. Code, from closed templates, only from text the person typed, shown to the person as a diff; nothing from tool output, files or the web (6.1–6.4, 4.1).
   The person edits the file directly (5.2). No classifier is a security boundary (6.2, 4.1).
6. Change vs noise. One contradicting event → "proposed/quarantined", narrow by scope first, promote on a second corroboration, ask with a budget (about 1 in 12 turns in 4.1).
7. Routing/effort. Static table by coarse task kind; default low effort for review-like checks, higher for must-pass generation; revisit only on large repeated evidence (8.1–8.3).
