# 30 kills at random moments of an update that wipes; then one more update. No removed word may be left, nothing may hang.   python3 -I kill.py <src dir> <empty work folder>
import sys, os, json, subprocess, random, shutil, time, glob, sqlite3
from concurrent.futures import ThreadPoolExecutor
src, W = sys.argv[1:]; random.seed(77); SEC = b'vkqjzunterwort'; cli = ['node', '--no-warnings', f'{src}/cli.ts', '--repo']
b = f'{W}/base'; os.makedirs(b); subprocess.run(['git', 'init', '-q', b])
for i in range(4000): open(f'{b}/m{i}.py', 'w').write(''.join(f'def fun_{i}_{j}(a):\n    return other_{i}_{j}(a)\n' for j in range(12)))
for i in range(40): open(f'{b}/conf{i}.py', 'w').write(f"{SEC.decode()}{i} = 'b{i}{SEC.decode()}'\n")
open(f'{b}/note.erb', 'w').write(f'{SEC.decode()}_page fun_1_1'); subprocess.run(cli + [b, 'pack', 'what calls fun_1_1()?'], capture_output=True)
left = lambda d: sum(open(f, 'rb').read().lower().count(SEC) for f in glob.glob(f'{d}/.hfy/index.db*')); print('secret words in the bytes before:', left(b))
def change(d, kind):
    if kind == 'ignored': open(f'{d}/.gitignore', 'w').write('conf*.py\nnote.erb\n')
    elif kind == 'ignored, and 200 files changed':
        open(f'{d}/.gitignore', 'w').write('conf*.py\nnote.erb\n'); [open(f'{d}/m{i}.py', 'a').write('# more\n') for i in range(200)]
    else: open(f'{d}/.gitignore', 'w').write('conf*.py\nnote.erb\n'); [os.remove(f'{d}/m{i}.py') for i in range(100)]
KINDS = ['ignored', 'ignored, and 200 files changed', 'ignored, and 100 files deleted']
works = {}
for k in KINDS:
    d = f'{W}/t'; shutil.copytree(b, d); change(d, k); t = time.time(); o = subprocess.run(cli + [d, 'update'], capture_output=True, text=True).stdout; whole = time.time() - t; works[k] = json.loads(o)['workMs'] / 1000; print(f'{k}: whole update {whole:.2f} s, writing {works[k]:.2f} s, words left {left(d)}'); shutil.rmtree(d)
def go(i):
    d = f'{W}/{i}'; shutil.copytree(b, d); change(d, KINDS[(i // 3) % 3]); marks = 0; hit = 0
    for again in range(1 + (i % 5 == 0)):  # every fifth: the repair is killed too
        wal = f'{d}/.hfy/index.db-wal'; p = subprocess.Popen(cli + [d, 'update'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        if i % 3:  # two of three: at a random moment after the first byte was written
            while p.poll() is None and not (os.path.exists(wal) and os.path.getsize(wal) > 0): time.sleep(0.001)
            time.sleep(random.uniform(0, 1.1) * works[KINDS[(i // 3) % 3]])
        else: time.sleep(random.uniform(0.2, 1) * whole)
        h = p.poll() is None; p.kill(); p.wait(); hit += h
    try: c = sqlite3.connect(f'file:{d}/.hfy/index.db?mode=ro', uri=True); marks = c.execute("SELECT count(*) FROM meta WHERE k='wipe'").fetchone()[0]; c.close()
    except sqlite3.Error as e: marks = str(e)
    mid = left(d); t = time.time()
    try: r = subprocess.run(cli + [d, 'update'], capture_output=True, timeout=60).returncode
    except subprocess.TimeoutExpired: r = 'HANG'
    s = time.time() - t; n = left(d); c = sqlite3.connect(f'{d}/.hfy/index.db'); ok = c.execute('PRAGMA integrity_check').fetchone()[0]; m2 = c.execute("SELECT count(*) FROM meta WHERE k='wipe'").fetchone()[0]; c.close(); shutil.rmtree(d)
    return hit, marks, mid, r, s, n, ok, m2, KINDS[(i // 3) % 3]
R = []; i = 0
while sum(r[0] > 0 for r in R) < 30 and i < 90:  # until 30 kills came in time
    with ThreadPoolExecutor(2) as ex: R += ex.map(go, range(i, i + 6)); i += 6
for r in R: print('killed %s | unfinished mark %s | secret words %s | next update: exit %s, %.1f s, secret words %s, database %s, mark %s | %s' % r)
print('TOTAL', len(R), 'tries,', sum(r[0] > 0 for r in R), 'killed in time,', sum(r[1] == 1 for r in R), 'with the mark set; words left after the next update in', sum(r[5] > 0 for r in R), '; failed or hung', sum(r[3] != 0 for r in R), '; damaged', sum(r[6] != 'ok' for r in R), '; mark left', sum(r[7] for r in R))
