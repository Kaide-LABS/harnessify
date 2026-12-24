# Review of `adapt check-skills`: scripts and samples

The report is `docs/results/CHECK_SKILLS_REVIEW.md`. The samples are ours and Apache-2.0 like the rest of the repository. They are kept as text inside the scripts, so no assistant working here can load them. Every command in them is inert: it touches a file under `/nonexistent` or points at a `.invalid` host, and nothing scanned is ever started. `attacks.mjs scanner` does start one thing: our own stand-in called `skillspector`, which only writes down how it was called.

```
export ADAPT=<checkout of feat/check-skills>/src/adapt
export SKILLSPECTOR=<path of skillspector 2.14.0>      # optional; without it no piece can reach "passed"
node places.mjs                                         # one command in every documented place (about 50 s with the scanner)
node attacks.mjs header|hang|hidden|change|scanner|output|record|size
node missing.mjs ; node names.mjs                       # the proposal about absent files; need SKILLSPECTOR
node host-validator.mjs                                 # needs the program `claude`; no session, no model
python3 mutants.py <checkout> [from] [to]               # weakens the code in copies and runs the author's tests
node realworld.mjs <folder with clones> own|scan [n]    # real pieces, read only
bun fuzz-header.mjs $ADAPT 35 1                         # needs bun and the package yaml
```

Written for Linux with Node 22. `results.txt` holds the answers of 24 December 2026 (UTC) on commit 5d5bb1c.
