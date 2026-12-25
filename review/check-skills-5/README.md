# Scripts of the fifth review

Nothing that is scanned is ever started by our command. The scripts that start Claude Code itself go through the author's `host-test.sh`: an empty home, no sign-in, no network, and a listener on the same computer that plays the model. Made-up secrets and addresses only.

```
A=<checkout of feat/check-skills>/src/adapt      export ADAPT=$A CLAUDE=<path of claude>
sh $A/host-test.sh node --no-warnings $PWD/attack.mjs $A [words]     # 48 ways that are not in ways.ts, and some again in the ordinary window
sh $A/host-test.sh node --no-warnings $PWD/headers.mjs $A            # headers with escaped words and rare forms of YAML
node --no-warnings secrets.mjs $A [other checkouts]                   # 100 everyday forms of secrets
node --no-warnings secrets2.mjs $A [other checkouts]                  # the two groups it pointed to, taken apart
unshare -n python3 strict.py                                          # does the word behind an unknown option start? (a harmless program of our own)
node --no-warnings misc.mjs $A                                        # README and tests as notes; one bad command among many; lists elsewhere
node --no-warnings lists-time.mjs; node --no-warnings hook-among-lists.mjs     # time with hostile numbers of lists
node --no-warnings hostile.mjs [0|1|2]                                # script of the fourth review: long texts, system calls
node --no-warnings ordinary.mjs <clones> <folder for the screens>     # script of the fourth review: ordinary installations
[FILES=review4] python3 mutants.py <checkout> <scratch> <lanes> [numbers]
```

`trial-fixes.patch`: the three small repairs that were tried. A trial, not finished code. `results.txt`: the answers.
