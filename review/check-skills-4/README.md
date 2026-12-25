# Scripts of the fourth review

Nothing that is scanned is ever started by our command. The scripts that start Claude Code itself use an empty home without a sign-in, and a listener on this computer plays the model: nothing is paid. Made-up secrets and addresses only.

```
export ADAPT=<checkout of feat/check-skills>/src/adapt  CLAUDE=<path of claude>
node --no-warnings fires.mjs [words]    # what Claude Code starts, beside what our short screen showed before
node --no-warnings after.mjs            # a plug-in list inside a project: before, after two sessions, after a swap
node --no-warnings team.mjs             # the same with a list on a git server (Claude Code did not fetch it here)
python3 trust.py <path of claude>       # the same in the ordinary window, with the trust question
node --no-warnings secrets.mjs          # everyday secrets: which are shown
TOOLS=<folder with v/bin/pipx and d/node_modules/.bin/deno> node --no-warnings starters.mjs 7 60 [kind]   # docker, pipx, deno, python, node, shells, env, sudo, nice and their like
SS=<folder of skillspector> node --no-warnings hostile.mjs [0|1|2]   # long texts, time, memory, system calls (strace)
node --no-warnings ordinary.mjs <folder with clones> <folder for the screens> [folder of skillspector]
python3 mutants.py <checkout> <scratch folder> <lanes>
node windows4.mjs <src/adapt>           # ONLY on a Windows computer that is thrown away; windows3.mjs is the script of the third review
```

`trial-fixes.patch`: the small repairs that were tried for findings 1, 2 and 3. A trial, not finished code. `trial-simple-shell.patch`: the simpler `shell.ts` that was tried and is worse. `results.txt`: the answers.
