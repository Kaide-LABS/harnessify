Review scripts for Stage 1a (commit d90146e). They read `src/`, never change it, and call no model.
Paths used: snapshots in `/home/user/work/snaps/{osa,hms,osa-clean}` (git archive of kstack 2ac3f97, mizan fe60f06, kstack 4e2c517), kstack in `/home/user/kstack` after `npm ci --ignore-scripts`.

    node --no-warnings review/stage1a/dump.ts <snaps> <kstack>/evals/code-search <dbDir> dump.json   # packs and hits, no scoring
    python3 -I review/stage1a/score.py dump.json <snaps> baselines.json                              # independent scorer
    python3 -I review/stage1a/diagnose.py dump.json <snaps> grep [-v]                                # cause per missed range (-v lists held-out queries too: do not tune on those)
    bash review/stage1a/counterfactual.sh                                                            # patches COPIES of src/

Others: `extra_counts.py`, `precision_ceiling.py`, `baselines_k.ts`, `chunk_keywords.ts`, `preamble_loss.ts`, `fuzz.ts`, `edges.ts`, `crash.sh`, `dropped_terms.ts`, `grep_cap.ts`, `hard_negatives.ts`. Usage is in the first lines of each.
`concurrent.sh` (8 short processes at once) did not trigger a lock failure; the last part of `crash.sh` (a long update running) does.
