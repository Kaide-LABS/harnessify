# Fifteen small damages to the changed lines, none from the author's list: does a test notice?   python3 damage.py <checkout> <empty work folder>
import sys, os, shutil, subprocess, glob
from concurrent.futures import ThreadPoolExecutor
src, work = sys.argv[1:3]
D = [
 ("words.ts", "if (before !== 0) n = put(pair(before, h), n, mask);", "", "pairs joined by a hyphen are not kept"),
 ("words.ts", "again = true; // the next", "again = false; // the next", "after a backslash the shortened word counts as a new one"),
 ("words.ts", "buf[i] === 45 ? h || 1 : 0", "buf[i] === 46 ? h || 1 : 0", "a dot joins pairs, not a hyphen"),
 ("words.ts", "zeros: 20_000_000", "zeros: 20_000", "the limit for zero bytes is a thousand times smaller"),
 ("words.ts", "return void unseen.push(`${o.path} (over the limit for files with zero bytes)`)", "return", "files over the limit for zero bytes are not named"),
 ("words.ts", 'if (programs.length > 0) not.push(', 'if (false) not.push(', "programs are not named"),
 ("words.ts", '(o.zeros === 0 || o.size <= room)', '(o.zeros === 0)', "a file once over the limit is never read later"),
 ("words.ts", 'if (!(name.pattern.exec(line)?.[0] ?? "-").includes("-")) return false;', 'return false;', "another spelling is not told"),
 ("words.ts", "if (!sure) unseen.push(\"files that git ignores (it did not list them)\");", "", "git's silence about ignored files is not told"),
 ("callers.ts", "        if (!other) seen += n;", "        seen += n;", "other spellings count as the name"),
 ("callers.ts", "const once = seen === 1 && mentions.length === 0;", "const once = seen === 1;", "once, though there are other places"),
 ("callers.ts", "textsUnread += files.length - i;", "textsUnread += 0;", "texts that were not searched are not counted"),
 ("index.ts", "if (wipe) db.exec(\"INSERT OR REPLACE INTO meta VALUES('wipe','')\");", "", "the mark for the wipe is never set"),
 ("index.ts", "db.exec(\"DELETE FROM meta WHERE k='wipe'\");", "", "the mark is never taken away"),
 ("index.ts", 'if (wipe || words.length > 0) db.exec("PRAGMA secure_delete=ON");', 'if (words.length > 0) db.exec("PRAGMA secure_delete=ON");', "the finished wipe does not overwrite free parts"),
]
first = ['src/faults5.test.ts', 'src/truth.test.ts', 'src/answers.test.ts']
def run(i):
    f, a, b, what = D[i]; d = f'{work}/{i}'; os.makedirs(d); [shutil.copytree(f'{src}/{x}', f'{d}/{x}') for x in ('src', 'bench')]; shutil.copy(f'{src}/package.json', d)
    s = open(f'{d}/src/{f}').read()
    if s.count(a) != 1: return f'?? {what}: found {s.count(a)} times'
    open(f'{d}/src/{f}', 'w').write(s.replace(a, b)); rest = sorted({os.path.relpath(p, d) for p in glob.glob(f'{d}/src/**/*.test.ts', recursive=True)} - set(first))
    for part in (first, rest):  # the other tests only if these notice nothing
        r = subprocess.run(['node', '--no-warnings', '--test', '--test-reporter=tap', '--test-concurrency=1', *part], cwd=d, capture_output=True, text=True, timeout=500).stdout
        bad = [l.strip() for l in r.split('\n') if l.strip().startswith('not ok') and 'finding 16: an unreadable' not in l]
        if bad: break
    shutil.rmtree(d, ignore_errors=True); return f"{'noticed' if bad else 'NOT NOTICED'} | {what} | {len(bad)} tests | {(bad or [''])[0][:120]}"
with ThreadPoolExecutor(2) as ex:
    for l in ex.map(run, range(len(D))): print(l, flush=True)
