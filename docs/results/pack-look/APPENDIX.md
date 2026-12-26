# Appendix to PACK_LOOK.md

## 1. The six packs of the pass line

Chosen on 2026-12-26, before any code was written. The three unseen ones were chosen by name from general knowledge, for being unlike each other; only `git ls-remote` was asked, for the commit. None was cloned, opened or looked up. They are opened after a commit that freezes the code.

| Pack | Commit | |
|---|---|---|
| mattpocock/skills | `688f28b` | known, an example of the plan |
| cursor/plugins, folder `pstack` | `3f7f415` | known, an example of the plan |
| garrytan/gstack | `312177e` (newer than in the plan) | known, an example of the plan |
| **trailofbits/skills** | `c8b882174a4a67ef0ff56ea9eb1f02fd62e764e5` | **unseen** |
| **SuperClaude-Org/SuperClaude_Framework** | `7fa81ae2d3f2166dd3235882de6fb92f15297c65` | **unseen** |
| **instructa/ai-prompts** | `bc79c5c2211ab7fc5a0cba2d823891a71a611a94` | **unseen** |

## 2. How the lot is drawn (written before the unseen packs were opened)

A thing is a file that git tracks in the pack. The list comes from `git ls-files`, not from the tool, so a file the tool does not see counts as a miss. Left out: pictures, fonts, sound, archives. 100 things: 17 from each pack, 16 from the two largest. In each pack half of them from all files and half from its texts and settings only (`.md .mdc .mdx .txt .json .toml .yaml .yml .csv` and names without an ending), because programs are easy and would fill the lot. Seed 20261226, script below. Each is judged by reading the file and its surroundings, and the judgement is written down before the tool's answer is looked at. Starters are counted apart, by a search of my own over all files.

```python
import random, re, subprocess, sys
packs = sys.argv[1:]  # folders, in the order of section 1
rnd = random.Random(20261226)
lists = [sorted(f for f in subprocess.run(["git", "-C", p, "ls-files", "-z", "."], capture_output=True, text=True).stdout.split("\0")
         if f and not re.search(r"\.(png|jpe?g|gif|webp|ico|icns|svg|woff2?|ttf|otf|mp[34]|webm|mov|pdf|zip|gz)$", f, re.I)) for p in packs]
largest = sorted(range(len(packs)), key=lambda i: -len(lists[i]))[:2]
for i, (p, fs) in enumerate(zip(packs, lists)):
    n = 16 if i in largest else 17
    texts = [f for f in fs if re.search(r"\.(md|mdc|mdx|txt|json|toml|ya?ml|csv)$|(^|/)\.?[^./]+$", f, re.I)]
    a = rnd.sample(fs, n // 2)
    b = rnd.sample([f for f in texts if f not in a], n - n // 2)
    for f in a + b: print(f"{p}\t{f}")
```

## 3. What the first lot showed, and the one repair

As frozen in commit `ba7e61c`: **79 of 100 right** (known packs 44 of 50, unseen packs 35 of 50). Below the pass line of 90, above the stop line of 75.

| Fault | Of the 21 | Repair |
|---|---|---|
| Folders and pages that only stand in a description of the pack (`CLAUDE.md`, "`modes/` holds the modes") counted as read by a part. So text that nothing loads was called "reference" and not "loose" | 13 | A standing text, and what it leads to, makes a reference only of a single file it names, never of a folder or of a page of the site; a page of the site is not followed further |
| Rules with a file pattern in the header lay in a folder called `prompts`, and the folder won | 6 | The pattern wins |
| The description file of a plug-in was called a reference, because its folder was named | 1 | It is about the pack |
| A text with name and description, in a folder that no AI tool reads, is called "offered". That is the rule of the plan; I judged "reference" | 1 | none |

After the repair the same lot gives 95 of 100, but that number is worth little: the repair was made from it. So a second lot is drawn after the repair is committed, with seed 20261227 and the same script, and judged in the same way.
