# Files outside the index that hold only different words, 4.9 MB each: memory, time and size of the index.   bash growth.sh <checkout> <work dir>
here=$(cd "$(dirname "$0")"; pwd); for n in 25 50 100; do d=$2/g$n; rm -rf $d; mkdir -p $d; cd $d; printf 'def target_fn(x):\n    return x\n' > a.py
python3 -I - $n <<'P'
import sys
D='0123456789abcdefghijklmnopqrstuvwxyz'
base=[]
for a in D:
  for b in D:
    for c in D:
      for e in D[:27]: base.append(a+b+c+e)
t=' '.join(base).encode()[:4900000]
import re
s=(t*2)[:4_900_000]
for i in range(int(sys.argv[1])): open(f'd{i}.dat','wb').write(s)
P
echo "== $n files, $(du -sm . | cut -f1) MB"; for q in 1 2; do python3 -I $here/timed.py node --no-warnings $1/src/cli.ts pack "what calls target_fn()?" --repo $d | grep -E "^calls|MB$" | cut -c1-120; done; ls -l .hfy/index.db | awk '{print "    index " $5}'; cd /; rm -rf $d; done
