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

## 4. The second lot

After the repair (commit `b09ba7d`, the same with `94f4aa3`): **94 of 100** (known 49 of 50, unseen 45 of 50). The packs were no longer unseen, so this shows that the repair holds on other files, not how a new pack fares. The six: four pages of the maker, called "read by a part" because a text of the pack names them; one page of refused ideas called "loose"; one mode called "offered", as in the first lot.

| | first lot, as frozen | second lot, repaired |
|---|---|---|
| mattpocock/skills | 15 of 17 | 16 of 17 |
| pstack | 14 of 17 | 17 of 17 |
| gstack | 15 of 16 | 16 of 16 |
| trailofbits/skills | 15 of 16 | 16 of 16 |
| SuperClaude_Framework | 9 of 17 | 12 of 17 |
| instructa/ai-prompts | 11 of 17 | 17 of 17 |

**Starters**, against a search of my own over all files (settings, headers, `!` commands, install scripts): gstack 106 (94 commands on loading in 56 skills, 11 in the headers of four, 1 in its plug-in), trailofbits 8, SuperClaude 5, the others 0. None was missed as frozen, none was invented.

**Loose share.** By my own reading of the lists, not of every file: SuperClaude about 10% (its `modes`, `mcp`, `core` and `examples` folders, which nothing loads). As frozen the tool said 1%, now 11%. The other five are within 5 points before and after.

**Needs.** 40 needs by lot (seed 5) from the unseen packs, each read in its line: 35 right. The five wrong ones took a file of the person's project (`settings.json`, `finding.json`, `~/.claude/CLAUDE.md`) or an import in code for a file of the pack. Not repaired.

## 5. Twenty for the owner

Drawn by lot from the second lot (seed 20). Open each one and say which fits: *called by its name; picked by the assistant by its description; role for a helper; comes in with certain files; always there; program; read because a part names it; about the pack itself; loose*. The tool's answers stand below.

1. [mattpocock/skills: skills/engineering/wayfinder/agents/openai.yaml](https://github.com/mattpocock/skills/blob/688f28b1fffc493a91d0d92f4a41ec1a8a853194/skills/engineering/wayfinder/agents/openai.yaml)
2. [mattpocock/skills: .changeset/perfect-docs-skill.md](https://github.com/mattpocock/skills/blob/688f28b1fffc493a91d0d92f4a41ec1a8a853194/.changeset/perfect-docs-skill.md)
3. [mattpocock/skills: .claude-plugin/marketplace.json](https://github.com/mattpocock/skills/blob/688f28b1fffc493a91d0d92f4a41ec1a8a853194/.claude-plugin/marketplace.json)
4. [mattpocock/skills: skills/in-progress/writing-shape/agents/openai.yaml](https://github.com/mattpocock/skills/blob/688f28b1fffc493a91d0d92f4a41ec1a8a853194/skills/in-progress/writing-shape/agents/openai.yaml)
5. [mattpocock/skills: .github/workflows/release.yml](https://github.com/mattpocock/skills/blob/688f28b1fffc493a91d0d92f4a41ec1a8a853194/.github/workflows/release.yml)
6. [cursor/plugins: pstack/skills/statechart/scripts/test/corpus/CounterRules/verdict-4.out](https://github.com/cursor/plugins/blob/3f7f415a493a0d5d42c8a178469f0146e8e7f6a1/pstack/skills/statechart/scripts/test/corpus/CounterRules/verdict-4.out)
7. [cursor/plugins: pstack/skills/statechart/scripts/test/corpus/CounterGuard/ChartRun.out](https://github.com/cursor/plugins/blob/3f7f415a493a0d5d42c8a178469f0146e8e7f6a1/pstack/skills/statechart/scripts/test/corpus/CounterGuard/ChartRun.out)
8. [cursor/plugins: pstack/skills/figure-it-out/SKILL.md](https://github.com/cursor/plugins/blob/3f7f415a493a0d5d42c8a178469f0146e8e7f6a1/pstack/skills/figure-it-out/SKILL.md)
9. [garrytan/gstack: test/helpers/ship-bin-fixture.ts](https://github.com/garrytan/gstack/blob/312177ea16933bbbcf845609bf0e0990e2e5f53a/test/helpers/ship-bin-fixture.ts)
10. [garrytan/gstack: bin/gstack-design-doc-find](https://github.com/garrytan/gstack/blob/312177ea16933bbbcf845609bf0e0990e2e5f53a/bin/gstack-design-doc-find)
11. [trailofbits/skills: plugins/modern-python/skills/modern-python/references/migration-checklist.md](https://github.com/trailofbits/skills/blob/c8b882174a4a67ef0ff56ea9eb1f02fd62e764e5/plugins/modern-python/skills/modern-python/references/migration-checklist.md)
12. [trailofbits/skills: plugins/testing-handbook-skills/skills/testing-handbook-generator/templates/tool-skill.md](https://github.com/trailofbits/skills/blob/c8b882174a4a67ef0ff56ea9eb1f02fd62e764e5/plugins/testing-handbook-skills/skills/testing-handbook-generator/templates/tool-skill.md)
13. [trailofbits/skills: plugins/writing-lean-proofs/evals/cases/02-missing-api/prompt.md](https://github.com/trailofbits/skills/blob/c8b882174a4a67ef0ff56ea9eb1f02fd62e764e5/plugins/writing-lean-proofs/evals/cases/02-missing-api/prompt.md)
14. [SuperClaude-Org/SuperClaude_Framework: plugins/superclaude/commands/index-repo.md](https://github.com/SuperClaude-Org/SuperClaude_Framework/blob/7fa81ae2d3f2166dd3235882de6fb92f15297c65/plugins/superclaude/commands/index-repo.md)
15. [SuperClaude-Org/SuperClaude_Framework: plugins/superclaude/commands/recommend.md](https://github.com/SuperClaude-Org/SuperClaude_Framework/blob/7fa81ae2d3f2166dd3235882de6fb92f15297c65/plugins/superclaude/commands/recommend.md)
16. [SuperClaude-Org/SuperClaude_Framework: docs/reference/README.md](https://github.com/SuperClaude-Org/SuperClaude_Framework/blob/7fa81ae2d3f2166dd3235882de6fb92f15297c65/docs/reference/README.md)
17. [instructa/ai-prompts: prompts/remix-2/aiprompt.json](https://github.com/instructa/ai-prompts/blob/bc79c5c2211ab7fc5a0cba2d823891a71a611a94/prompts/remix-2/aiprompt.json)
18. [instructa/ai-prompts: prompts/clerk-react/setup-clerk-react.md](https://github.com/instructa/ai-prompts/blob/bc79c5c2211ab7fc5a0cba2d823891a71a611a94/prompts/clerk-react/setup-clerk-react.md)
19. [instructa/ai-prompts: prompts/better-auth-svelte/rule-better-auth-svelte-coding-standards.md](https://github.com/instructa/ai-prompts/blob/bc79c5c2211ab7fc5a0cba2d823891a71a611a94/prompts/better-auth-svelte/rule-better-auth-svelte-coding-standards.md)
20. [instructa/ai-prompts: prompts/neon-astro/aiprompt.json](https://github.com/instructa/ai-prompts/blob/bc79c5c2211ab7fc5a0cba2d823891a71a611a94/prompts/neon-astro/aiprompt.json)

<details><summary>What the tool says</summary>

1 read because a part names it; 2 about the pack itself; 3 about the pack itself; 4 read because a part names it; 5 about the pack itself; 6 about the pack itself; 7 about the pack itself; 8 called by its name; 9 about the pack itself; 10 program; 11 read because a part names it; 12 read because a part names it; 13 about the pack itself; 14 called by its name; 15 called by its name; 16 about the pack itself; 17 about the pack itself; 18 comes in with certain files; 19 comes in with certain files; 20 about the pack itself.

</details>
