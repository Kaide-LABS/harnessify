#!/usr/bin/env python3
"""Writes docs/effort-test/tasks.json and DRAW.md from the screening, the judgements below and texts.py. 6 tasks a repository, in the drawn order."""
import json, os
from screen import order, population, git, W, HERE, SEED
from texts import R, HEAD, TAIL
READ = {  # judged by reading the change, before any paid run
 ('kstack', 0): 'a new feature, not a repair', ('kstack', 1): 'only a stricter test and a place to hook it in, no fault',
 ('kstack', 4): 'adapts tests to an earlier change and takes a change back, no fault',
 ('kstack', 7): 'a new feature, not a repair', ('kstack', 10): 'a new feature, not a repair', ('kstack', 15): 'a new feature, not a repair',
 ('kstack', 9): 'the hidden tests ask for 77 exact wordings to be refused or let through; the request could only state them by giving the tests away'}
OUT = os.path.dirname(os.path.dirname(HERE)) + '/docs/effort-test'
tasks = []; L = []; 
for r in ('harnessify', 'kstack'):
    O = order(r); n = 0; L += [f'\n## {r}: {len(population(r))} commits in the population\n', '| place | commit | seconds of the tests | decision |', '|---|---|---|---|']
    for i, h in enumerate(O):
        if n == 6: break
        p = f'{W}/screen/{r}-{i:02d}.json'; d = json.load(open(p)) if os.path.exists(p) else {}
        why = READ.get((r, i)) or d.get('out')
        if not why:
            n += 1; assert (r, i) in R, (r, i)
            tasks.append(dict(id=f'{r[0]}{i}', repo=r, fix=h, files=d['files'], f2p=d['f2p'], must=d['must'], request=HEAD + R[r, i] + TAIL)); why = f'**taken as {r[0]}{i}**: {len(d["f2p"])} tests fail in all 5 runs before the fix and pass in all 5 after it; {len(d["must"])} tests must pass'
            if d['fail_after']: why += f'; {len(d["fail_after"])} left out because they need the history and fail on both sides'
        else: why = 'out: ' + why
        s = d.get('after_s') or d.get('before_s'); L.append(f'| {i} | {h[:10]} | {max(s) if s else "-"} | {why} |')
json.dump(tasks, open(OUT + '/tasks.json', 'w'), indent=1, ensure_ascii=False)
open(OUT + '/DRAW.md', 'w').write(f"""# The draw of the 12 tasks

Population, by rule (`bench/effort/screen.py`): every commit on `origin/main` that is no merge and changes at least one test file and 1 to 4 other code files with 4 to 150 changed lines in them. Order: shuffled with the seed `{SEED}-<repository>`. Taken: the first 6 of each repository that pass. `labels/v1` was not opened.

Out are: changes that repair no fault (judged by reading), fixes whose tests pass before the fix, tests that need the network (all ran without one), differ between 5 runs on either side, or take over 3 minutes, and fixes whose hidden tests ask for more than a request can say. All of it was decided before any paid run.

State before the fix = the parent commit with the test files of the fix laid over it; after = the commit itself. Both as a folder with one single commit. The exact tests are in `tasks.json`; the requests are printed below.
""" + '\n'.join(L) + '\n\n# The requests\n\nEach begins with:\n\n> ' + HEAD.strip().replace('\n', '\n> ') + '\n\nand ends with:\n\n> ' + TAIL.strip() + '\n' + ''.join(f'\n## {t["id"]} ({t["repo"]} {t["fix"][:10]})\n\n{t["request"][len(HEAD):-len(TAIL)]}\n' for t in tasks))
print([t['id'] for t in tasks])
