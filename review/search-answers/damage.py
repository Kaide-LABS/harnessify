# Thirty small damages other than those of bench/checks/damage5.py: does a test notice?   python3 damage.py <checkout> <empty work folder> <from> <to>
import sys, os, shutil, subprocess
from concurrent.futures import ThreadPoolExecutor
src, work, a0, a1 = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4])
D = [
 ("callers.ts", 'seen === 1 && !more', 'seen >= 1 && !more', "'none found' though the name stands twice on known lines"),
 ("callers.ts", 'scope !== null && unseen.length === 0 ?', 'scope !== null ?', "'none found' though something was not clear"),
 ("callers.ts", '|| own.length + testCalls.length + doubts.length > 0', '', "calls in tests do not count as a possible call"),
 ("callers.ts", 'text: excerpt(text, columnOf(text, [name]))', 'text: excerpt(text, 0)', "a long line is shown from its start, without the name"),
 ("callers.ts", 'columnOf(text, [name])), scope } : null', 'columnOf(text, [name])), scope: { ...scope, files: scope.files + 1 } } : null', "one file too many is told"),
 ("callers.ts", 'files.set(path, [...(files.get(path) ?? []), line])', 'files.set(path, [line])', "only the last line of a file is named"),
 ("callers.ts", ', and ${p.length - max} more` : "")', '` : "")', "the rest is not counted"),
 ("callers.ts", 'const MOST_NAMED = 8;', 'const MOST_NAMED = 80;', "answers may name 80 places"),
 ("callers.ts", 'git ? "that git does not ignore" : "of this folder"', '"that git does not ignore"', "git is named where there is none"),
 ("callers.ts", 'look(other, others);', '', "other spellings are not looked for"),
 ("words.ts", 'if (st.isSymbolicLink()) {', 'if (st.isSymbolicLink()) return;\n    if (st.isSymbolicLink()) {', "links that lead out are passed over"),
 ("words.ts", 'if (size > LARGEST) return { words: null, why: "too large" };', 'if (size > LARGEST) return { words: new Uint8Array(0), why: null };', "a file above 5 MB counts as empty"),
 ("words.ts", 'if (buf === null) return { words: null, why: "not readable" };', 'if (buf === null) return { words: new Uint8Array(0), why: null };', "a file that can not be read counts as empty"),
 ("words.ts", 'if (o.why === null) total += o.size;', '', "the sum for the limit is not kept"),
 ("words.ts", 'if (buf.includes(0) && MEDIA.test(start))', 'if (MEDIA.test(start))', "a text that starts like a picture counts as one"),
 ("words.ts", '|xz|', '|xz|', "-"),
 ("words.ts", 'const all = buf.includes(0) ? Buffer.concat', 'const all = false ? Buffer.concat', "UTF-16 is not read"),
 ("words.ts", 'files: all.length, git, not', 'files: indexed.size, git, not', "only indexed files are counted"),
 ("words.ts", 'paths.slice(0, 3)', 'paths.slice(0, 2)', "two names but 'N-3 more'"),
 ("words.ts", 'known.size === st.size && known.mtime === st.mtimeMs && known.ctime === st.ctimeMs ? known', 'true ? known', "old words of files outside the index are used"),
 ("words.ts", 'if (places.length + unseen.length > 0) return { places, unseen, scope: null };', 'if (places.length > 0) return { places, unseen, scope: null };', "what was not looked at does not weaken"),
 ("files.ts", 'if (out !== "" && !out.endsWith("\\0")) return none; // cut off', '', "a list that is cut off counts"),
 ("files.ts", 'return { paths, sure: !warned };', 'return { paths, sure: true };', "a warning of git while listing does not count"),
 ("files.ts", 'return top === "" || !existsSync(top) || real(top) !== own;', 'return false;', "a damaged repository inside another"),
 ("git.ts", 'while (!existsSync(join(top, ".git")) && dirname(top) !== top) top = dirname(top);', '', "only the asked folder, not the project around it, is refused"),
 ("git.ts", '|| within(top, realpathSync.native(file))', '', "a link on the PATH to a git in the project"),
 ("git.ts", 'LC_ALL: "C"', '', "git may answer in another language"),
 ("git.ts", 'isDirectory() !== false', 'isDirectory() === true', "folders without git on the PATH are not passed over"),
 ("index.ts", 'const wipe = words.some(looksSecret) || gone.some(', 'const wipe = gone.some(', "no wipe if only words of a secret go"),
 ("index.ts", '.concat(gone.map((g) => g.path))', '', "words of files that are gone stay"),
 ("index.ts", 'export const SCHEMA_VERSION = "12";', 'export const SCHEMA_VERSION = "11";', "the format number is not raised"),
 ("cli.ts", 'for (const w of argv.slice(i + 1)) words.push(w);', '', "words after -- are lost"),
]
D = [d for d in D if d[3] != "-"]
def run(i):
    f, a, b, what = D[i]; d = f'{work}/{i}'; os.makedirs(d); [shutil.copytree(f'{src}/{x}', f'{d}/{x}') for x in ('src', 'bench')]; shutil.copy(f'{src}/package.json', d); s = open(f'{d}/src/{f}').read()
    if s.count(a) != 1: shutil.rmtree(d); return f'?? {f}: {what}: found {s.count(a)} times'
    open(f'{d}/src/{f}', 'w').write(s.replace(a, b)); bad = []
    for t in (['answers'], ['faults4', 'faults3'], ['faults2', 'faults', 'bugs', 'hfy', 'ranking', 'runs']):
        try: r = subprocess.run(['node', '--no-warnings', '--test', '--test-concurrency=1', *(f'src/{x}.test.ts' for x in t)], cwd=d, capture_output=True, text=True, timeout=400).stdout; bad = [l for l in r.split('\n') if l.startswith('not ok') and 'finding 16' not in l and 'time' not in l]
        except subprocess.TimeoutExpired: bad = ['stopped after 400 s']
        if bad: break
    shutil.rmtree(d, ignore_errors=True); return f"{'noticed' if bad else 'NOT NOTICED'} | {f}: {what} | {(bad or [''])[0][:100]}"
with ThreadPoolExecutor(4) as ex:
    for l in ex.map(run, range(a0, min(a1, len(D)))): print(l, flush=True)
print(len(D), 'damages in all')
