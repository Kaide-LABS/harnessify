#!/bin/bash
# A kill between the two steps of the wipe (rows deleted and committed, full text not yet written anew). The copy of the code kills itself there.   bash kill-between.sh <src> <empty work folder>
W=$2; N="node --no-warnings"; mkdir -p $W; cd $W; rm -rf src r; cp -r $1 src; cp $1/../package.json .; sed -i 's/if (wipe) this.optimize();/if (wipe) process.kill(process.pid, "SIGKILL");/' src/index.ts; grep -c 'SIGKILL' src/index.ts
mkdir r; git -C r init -q; for i in $(seq 300); do echo "def f$i(): return $i" > r/m$i.py; done; echo 'zqxsecretword = "hunterzz"' > r/conf.py; Q() { $N $1/cli.ts --repo r pack 'what calls f1()?' 2>&1 | grep '^calls of' | cut -c1-90; }; B() { cat r/.hfy/index.db* | grep -ac zqxsecretword; }
Q $1; echo "before: $(B)"; echo conf.py > r/.gitignore; Q src; echo "after the kill: $(B)"; for i in 1 2 3; do Q $1; echo "after question $i: $(B)"; done; echo '# x' >> r/m3.py; Q $1; echo "after a change in another file: $(B)"
