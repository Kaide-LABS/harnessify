# Damages the code in small ways and runs the tests: does one fail?   python3 damage5.py <checkout> <empty work folder>
import sys, os, shutil, subprocess, glob
from concurrent.futures import ThreadPoolExecutor
src, work = sys.argv[1:3]
D = [
 ("git.ts", '"-c", "core.fsmonitor=false", ', '', "the project's monitor may run"),
 ("git.ts", 'if (within(top, realpathSync.native(folder)) || within(top, realpathSync.native(file))) continue;', '', "git from the project is taken"),
 ("git.ts", 'if (!isAbsolute(entry) || ', 'if (', "relative folders on the PATH count"),
 ("git.ts", 'timeout: GIT_TIME.ms, ', '', "no time limit"),
 ("git.ts", ', killSignal: "SIGKILL"', '', "git can refuse to be stopped"),
 ("git.ts", 'stuck.add(dir)', 'void 0', "a git that hangs is asked again"),
 ("git.ts", 'r.error !== undefined || r.status === null', 'false', "a stopped git counts as an answer"),
 ("files.ts", 'if (status !== 0 || warned) return null;', 'if (status !== 0) return null;', "a warning while listing what is ignored does not count"),
 ("files.ts", 'if (status !== 0 || warned) return null;', '', "a failure means that nothing is ignored"),
 ("files.ts", '!p.startsWith(folder) && ', '', "what is in an ignored folder is named again"),
 ("words.ts", 'if (o.why === PACKED_AWAY) packed.push(path);', 'if (o.why === PACKED_AWAY) void 0;', "packed files are not named"),
 ("words.ts", 'else if (o.why === NO_CODE) media.push(path);', 'else if (o.why === NO_CODE) void 0;', "pictures are not named"),
 ("words.ts", ' || PACKED_NAME.test(path)', '', "packed files without a mark are taken for text"),
 ("words.ts", 'if (ignored.length > 0) not.push(', 'if (false) not.push(', "what git ignores is not named"),
 ("words.ts", 'path.endsWith("/") || missing.push(path)', 'undefined', "a missing submodule is not named"),
 ("words.ts", 'else if (o.why !== null) unseen.push(`${path} (${o.why})`);', 'else if (o.why !== null) void 0;', "a file that is too large is passed over"),
 ("words.ts", 'if (ix.warning !== "") return', 'if (false) return', "secret names left out do not weaken"),
 ("callers.ts", 'left -= Math.min(n, p.length);', '', "no limit for all places together"),
 ("callers.ts", 'left -= Math.min(n, d.length);', '', "places in text do not count for the limit"),
 ("callers.ts", 'if (c.testCalls.length > 0) out.push(', 'if (false) out.push(', "certain calls in tests are not told"),
 ("callers.ts", 'USES.test(before) || ', '', "a base class counts as defined"),
 ("callers.ts", ' || MODIFIERS.test(before)', '', "a base class on a line of its own counts as defined"),
 ("callers.ts", r'(?:$|\{|:(?![^{]*;\s*$))', r'(?:[:{;]|$)', "a forward declaration counts as the definition"),
 ("callers.ts", r' && !/,\s*$/.test(after)', '', "a keyword argument at the margin counts as defined"),
 ("index.ts", 'if (lstatSync(file, { throwIfNoEntry: false }) === undefined) ', '', "(Windows only) .gitignore is written through a link"),
]
def run(i):
    f, a, b, what = D[i]; d = f'{work}/{i}'; os.makedirs(d); [shutil.copytree(f'{src}/{x}', f'{d}/{x}') for x in ('src', 'bench')]; shutil.copy(f'{src}/package.json', d)
    s = open(f'{d}/src/{f}').read(); assert s.count(a) == 1, (f, a, s.count(a)); open(f'{d}/src/{f}', 'w').write(s.replace(a, b))
    for t in (['answers'], ['faults4', 'faults3', 'faults']): # the older tests only if the new ones notice nothing
        try: r = subprocess.run(['node', '--no-warnings', '--test', '--test-concurrency=1', *(f'src/{x}.test.ts' for x in t)], cwd=d, capture_output=True, text=True, timeout=100).stdout; bad = [l for l in r.split('\n') if l.startswith('not ok')]
        except subprocess.TimeoutExpired: bad = ['stopped after 100 s']
        if bad: break
    shutil.rmtree(d); return f"{'noticed' if bad else 'NOT NOTICED'} | {f}: {what} | {(bad or [''])[0][:110]}"
with ThreadPoolExecutor(4) as ex:
    for l in ex.map(run, range(len(D))): print(l, flush=True)
