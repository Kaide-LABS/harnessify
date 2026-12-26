# Damages the code in small ways and runs the tests: does one fail?   python3 damage5.py <checkout> <empty work folder> [first number, of the ones to try]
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
 ("words.ts", 'if (o.why === PACKED_AWAY) packed.push(o.path);', 'if (o.why === PACKED_AWAY) void 0;', "packed files are not named"),
 ("words.ts", 'else if (o.why === NO_CODE) media.push(o.path);', 'else if (o.why === NO_CODE) void 0;', "pictures are not named"),
 ("words.ts", ' || PACKED_NAME.test(path)', '', "packed files without a mark are taken for text"),
 ("words.ts", 'if (ignored.length > 0) not.push(', 'if (false) not.push(', "what git ignores is not named"),
 ("words.ts", 'path.endsWith("/") || missing.push(path)', 'undefined', "a missing submodule is not named"),
 ("words.ts", 'else if (o.why !== null) unseen.push(`${o.path} (${o.why})`);', 'else if (o.why !== null) void 0;', "a file that is too large is passed over"),
 ("words.ts", 'if (ix.warning !== "") return', 'if (false) return', "secret names left out do not weaken"),
 ("callers.ts", 'left -= Math.min(n, p.length);', '', "no limit for all places together"),
 ("callers.ts", 'left -= Math.min(n, d.length);', '', "places in text do not count for the limit"),
 ("callers.ts", 'if (c.testCalls.length > 0) out.push(', 'if (false) out.push(', "certain calls in tests are not told"),
 ("callers.ts", '(open ? !DECLARES.test(before) : /\\bnew\\s+[\\w.:\\\\]*$/.test(before))', 'false', "a place that can itself be a call gets 'none found'"),
 ("callers.ts", 'c.recorded ? ", which the index lists as a definition" : ""', '", which the index lists as a definition"', "every place is called a definition"),
 ("callers.ts", 'c.recorded ? `definition of ${c.name}, not a call` : `not a call of ${c.name}`', '`definition of ${c.name}, not a call`', "the weaker answer calls every place a definition"),
 ("callers.ts", '(guardLines([part]).lines[0] as string)', 'part', "the line that is shown does not pass the guard"),
 ("callers.ts", 'if (mentions.length === 0 && !more) {', 'if (mentions.length === 0) {', "review 4, gap: a search that was cut short counts as whole"),
 ("callers.ts", '&& !/[^_$]\\$+[^_$]/.test(asked + " " + written)', '', "a name with '$' inside gets 'none found'"),
 ("callers.ts", 'if (lines.size === 0 && !inText.has(path) && spellings[0]?.sure === true) unseen.push', 'if (false) unseen.push', "review 4, gap: text that is not clear is not named"),
 ("words.ts", 'f.size !== w.size || f.mtime !== w.mtime || f.ctime !== w.ctime', 'false', "review 4, gap: old words of a file that changed are used"),
 ("words.ts", 'scope === null ? ["files that git ignores (it did not list them)"] : []', '[]', "review 4, gap: nothing is said when git does not list what it ignores"),
 ("words.ts", 'if (ix.warning !== "") return { places, unseen: [', 'if (ix.warning !== "") return { places, unseen: [], scope: null }; if (false) return { places, unseen: [', "review 4, gap: nothing is said when files were left out for their names"),
 ("words.ts", '.replace(/\\p{Cf}/gu, "")', '', "review 4, gap: characters that can not be seen split a name"),
 ("words.ts", '.filter((o) => !looksSecret(o.path))', '', "words of names that look like secrets are kept"),
 ("words.ts", 'if (looksSecret(path)) return void secret.push(path);', '', "names that look like secrets are looked at"),
 ("words.ts", 'if (looksSecret(path)) return void secret.push(path);', 'if (looksSecret(path)) return;', "names that look like secrets are passed over without a word"),
 ("words.ts", '!listed.has(p) || looksSecret(p)', 'looksSecret(p)', "words of files that are ignored by now stay"),
 ("words.ts", '!listed.has(p) || looksSecret(p)', '!listed.has(p)', "words that an older version kept of secrets stay"),
 ("words.ts", 'total + f.size > OUTSIDE.most', 'false', "no limit for all files outside the index"),
 ("words.ts", 'found.sort(bySize).forEach(sort);\n  }', 'found.forEach(sort);\n  }', "the limit does not take the smallest files first"),
 ("index.ts", 'if (wipe) this.optimize();', '', "deleted words stay in the full text"),
 ("index.ts", 'if (words.length > 0) db.exec("PRAGMA secure_delete=ON");', '', "deleted words stay in free pages"),
 ("tokenize.ts", 'for (const p of pairs(raw.toLowerCase())) out.push(p);', 'out.push(...pairs(raw.toLowerCase()));', "a long run of Chinese letters stops the index"),
 ("index.ts", 'if (lstatSync(file, { throwIfNoEntry: false }) === undefined) ', '', "(Windows only) .gitignore is written through a link"),
]
def run(i):
    f, a, b, what = D[i]; d = f'{work}/{i}'; os.makedirs(d); [shutil.copytree(f'{src}/{x}', f'{d}/{x}') for x in ('src', 'bench')]; shutil.copy(f'{src}/package.json', d)
    s = open(f'{d}/src/{f}').read()
    assert s.count(a) == 1, (f, a, s.count(a)); open(f'{d}/src/{f}', 'w').write(s.replace(a, b))
    for t in (['answers'], ['faults4', 'faults3', 'faults']): # the older tests only if the new ones notice nothing
        try: r = subprocess.run(['node', '--no-warnings', '--test', '--test-concurrency=1', *(f'src/{x}.test.ts' for x in t)], cwd=d, capture_output=True, text=True, timeout=100).stdout; bad = [l for l in r.split('\n') if l.startswith('not ok')]
        except subprocess.TimeoutExpired: bad = ['stopped after 100 s']
        if bad: break
    shutil.rmtree(d); return f"{'noticed' if bad else 'NOT NOTICED'} | {f}: {what} | {(bad or [''])[0][:110]}"
with ThreadPoolExecutor(4) as ex:
    for l in ex.map(run, range(int((sys.argv[3:] or [0])[0]), len(D))): print(l, flush=True)
