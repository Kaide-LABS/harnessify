# Scripts of the third review

Nothing scanned is ever started. Made-up addresses end in `.invalid`. Planted programs only write their own name into a file.

```
export ADAPT=<checkout of feat/check-skills>/src/adapt
export SKILLSPECTOR=<path of skillspector 2.14.0>   # only for earnest.mjs and realworld3.mjs scan
node --no-warnings misstate.mjs        # is another command shown than the one that runs
node --no-warnings host-http-hook.mjs  # what Claude Code itself does with such a hook; a listener on this computer, needs `claude`
node --no-warnings masks.mjs           # labels for secrets that cover the program
node --no-warnings links.mjs           # links that lead to another computer, needs strace
node --no-warnings planted.mjs         # planted programs, Linux and macOS
node --no-warnings scripts3.mjs        # further ways to start a script, which is then swapped
node --no-warnings assign.mjs          # OUT=$(bash x.sh) and similar
node --no-warnings limit.mjs           # the limit of 1 GB; two commands that differ behind a label
node --no-warnings earnest.mjs         # earnest dangerous instructions in ordinary words
node --no-warnings realworld3.mjs <folder with clones> <answers.jsonl> own|scan [number per publisher]
python3 mutants.py <checkout> <scratch folder> <lanes>
node windows.mjs <src/adapt>           # ONLY on a Windows computer that is thrown away: it makes a share and switches on Windows' own lists
```

`kit.mjs` and `realworld3.mjs` come from the second review. `results.txt` holds the answers.
