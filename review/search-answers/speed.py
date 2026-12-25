# Whole command, versions in turn, nothing else running: build (median of 3), first caller question, then N rounds of three questions.   python3 -I speed.py <rounds> <work> <repo> <name that stands once> <name with calls> <version=src dir>...
import sys, subprocess, time, resource, os, statistics as st
n, w, repo, once, called = int(sys.argv[1]), *sys.argv[2:6]; V = [v.split('=') for v in sys.argv[6:]]; T = {}
def run(k, src, db, *a):
    t = time.perf_counter(); r = os.fork()
    if r == 0:
        d = os.open('/dev/null', 1); os.dup2(d, 1); os.dup2(d, 2); os.execvp('node', ['node', '--no-warnings', src + '/cli.ts', '--repo', repo, '--db', db, *a])
    _, s, u = os.wait4(r, 0); T.setdefault(k, []).append(((time.perf_counter() - t) * 1000, u.ru_maxrss / 1024)); assert s == 0, k
for i in range(3):
    for v, src in V:
        db = f'{w}/s-{v}.db'
        for e in ('', '-wal', '-shm'):
            if os.path.exists(db + e): os.remove(db + e)
        run((v, 'build'), src, db, 'index')
        run((v, 'first caller question'), src, db, 'pack', f'what calls {once}()?')
for i in range(n):
    for v, src in V:
        for q, t in ((f'none found', f'what calls {once}()?'), ('with calls', f'what calls {called}()?'), ('other', 'how are errors written to the log')): run((v, q), src, f'{w}/s-{v}.db', 'pack', t)
for q in ('build', 'first caller question', 'none found', 'with calls', 'other'): print(os.path.basename(repo), '|', q, '|', ' | '.join(f"{v} {st.median(x[0] for x in T[(v,q)]):.0f} ms (min {min(x[0] for x in T[(v,q)]):.0f}) {max(x[1] for x in T[(v,q)]):.0f} MB" for v, _ in V))
