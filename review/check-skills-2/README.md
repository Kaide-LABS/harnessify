# Second review of `adapt check-skills`: scripts and samples

The report is `docs/results/CHECK_SKILLS_REVIEW_2.md`. The samples are ours and Apache-2.0 like the rest of the repository. They stand as text inside the scripts, so no assistant working here can load them. Every command in them is inert: it touches a file under `/nonexistent` or points at a `.invalid` host, and nothing scanned is ever started. `gaps.mjs` does start one thing: our own stand-in called `skillspector`, which only notes that it was called.

```
export ADAPT=<checkout of feat/check-skills>/src/adapt
export SKILLSPECTOR=<path of skillspector 2.14.0>   # optional; without it no piece can reach "passed"
node --no-warnings network.mjs     # which places a Windows computer would be asked for; nothing is contacted
node headers.mjs                   # 57 forms of a header, as a skill and as a sub-agent
node scripts.mjs                   # 102 ways to start a script, which is then swapped
node gaps.mjs                      # scripts beside the piece, a planted SkillSpector, pipes, devices, huge files
node early.mjs                     # is the command still shown when the rest of the file is slow
node --no-warnings slow.mjs        # long rows of signs against every function that meets hostile text
node more-places.mjs               # places and variables
node quotes.mjs                    # the rule for quoted text, and the rule for absent files
node screen.mjs                    # secrets, labels and control signs on the screen
node realworld2.mjs <folder with clones> <answers.jsonl> own|scan [number per publisher]
python3 mutants.py <checkout> <scratch folder> [numbers]
```

Written for Linux with Node 22.24. `kit.mjs` is the one of the first review. `results.txt` holds the answers of 25 December 2026 (UTC) on commit 873ba9f.
