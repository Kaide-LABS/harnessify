# Take back each fix alone, and the damages that the review called worth a test: does a test notice?   python3 dmg.py <checkout> <empty work folder>
import sys, os, shutil, subprocess
from concurrent.futures import ThreadPoolExecutor
src, work = sys.argv[1:3]
D = [
 ("callers.ts", '${c.once ? "the name was seen in one place only, but this" : "this"}', 'the name was seen in one place only, but this', "1: 'one place only' beside other places"),
 ("words.ts", "  for (const p of rest) look(p, kept.get(p));", "  for (const p of rest) if (unseen.length === 0 || p.endsWith('/')) look(p, kept.get(p));", "1: the search ends at the first thing that can not be looked at"),
 ("callers.ts", "  out.push(...c.not);\n", "", "1: packed and ignored files are not named beside other sentences"),
 ("callers.ts", '    if (!c.everywhere) out.push(', '    if (false) out.push(', "2: it is not said that only indexed files were searched"),
 ("callers.ts", '|| !c.everywhere ? "at least "', '? "at least "', "2: a number of indexed files only is given as exact"),
 ("words.ts", "[...new Set(texts.flatMap((t) => [...linesWith(t, spellings).keys()]))]", "[...new Set(texts.flatMap((t) => [...linesWith(t, spellings).keys()]))].slice(0, 1)", "2: only the first line of a file counts"),
 ("callers.ts", "        unseen.push(`${path} (missing or not readable)`);\n", "", "1: an indexed file that is gone is not named"),
 ("words.ts", 'const text = parts.join("-");', 'const text = parts.join(" ");', "3: files with the single words are read each time"),
 ("words.ts", "if (whole !== 0) n = put(pair(whole, h), n, mask);", "", "3: pairs after a backslash are lost"),
 ("words.ts", "=== TAR.sign) return", "=== 'x') return", "4: a tar is read as text"),
 ("words.ts", "if (PROGRAM.test(start)) return not(A_PROGRAM);", "", "4: a program is read as text"),
 ("words.ts", "if (size > room) return not(null, 1);", "", "4: no limit for zero bytes on the first question"),
 ("words.ts", "if (o.zeros === 1) binary += o.size;", "", "4: the sum for zero bytes is not kept"),
 ("git.ts", ', GIT_ALLOW_PROTOCOL: "none"', "", "5: git may fetch"),
 ("index.ts", "const wipe = unfinished ||", "const wipe =", "6: an unfinished wipe is not finished"),
 ("words.ts", "[db, `${db}-wal`, `${db}-shm`, `${db}-journal`].includes(path)", "path.startsWith(db)", "files whose names start like the index"),
 ("git.ts", 'while (!existsSync(join(top, ".git")) && dirname(top) !== top) top = dirname(top);', "", "review: a git in the project around a subfolder"),
 ("git.ts", "|| inProject(file)", "", "review: a link on the PATH to a git in the project"),
 ("index.ts", "unfinished || words.some(looksSecret) ||", "unfinished ||", "review: no wipe if only words of a secret go"),
 ("index.ts", 'SCHEMA_VERSION = "13"', 'SCHEMA_VERSION = "12"', "review: the format number is not raised"),
 ("cli.ts", "for (const w of argv.slice(i + 1)) words.push(w);", "", "review: words after -- are lost"),
 ("words.ts", "if (MEDIA.test(start)) return not(NO_CODE);\n", "", "guard: a picture is read"),
 ("words.ts", "  const zeros = buf.includes(0);\n", "  if (MEDIA.test(start)) return not(NO_CODE);\n  const zeros = buf.includes(0);\n", "review: a text that starts like a picture counts as one"),
 ("words.ts", "submodules that are not checked out, or files replaced by an empty folder", "submodules that are not checked out", "9: a replaced file is called a submodule"),
]
def run(i):
    f, a, b, what = D[i]; d = f'{work}/{i}'; os.makedirs(d); [shutil.copytree(f'{src}/{x}', f'{d}/{x}') for x in ('src', 'bench')]; shutil.copy(f'{src}/package.json', d)
    s = open(f'{d}/src/{f}').read()
    if s.count(a) != 1: return f'?? {what}: found {s.count(a)} times'
    open(f'{d}/src/{f}', 'w').write(s.replace(a, b))
    r = subprocess.run(['node', '--no-warnings', '--test', '--test-concurrency=1', 'src/faults5.test.ts', 'src/truth.test.ts', 'src/answers.test.ts'], cwd=d, capture_output=True, text=True, timeout=400).stdout
    bad = [l for l in r.split('\n') if l.startswith('not ok')]; shutil.rmtree(d, ignore_errors=True)
    return f"{'noticed' if bad else 'NOT NOTICED'} | {what} | {len(bad)} tests | {(bad or [''])[0][:110]}"
with ThreadPoolExecutor(3) as ex:
    for l in ex.map(run, range(len(D))): print(l, flush=True)
