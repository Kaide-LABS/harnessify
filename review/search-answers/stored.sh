#!/bin/bash
# The stored index: old formats, a secret that is ignored later, kill -9 during the wipe, two processes, links, a read-only folder.   bash stored.sh <src> <main src> <old src> <empty work folder>
N="node --no-warnings"; C=$1/cli.ts; M=$2/cli.ts; O=$3/cli.ts; W=$4; mkdir -p $W; cd $W
new() { rm -rf $1; mkdir -p $1; git -C $1 init -q; printf 'def target_fn(x):\n    return x\n' > $1/a.py; }
q() { $N $1 --repo $2 pack "${3:-what calls target_fn()?}" 2>&1; }; line() { grep -m1 -E '^(calls of|match:|hfy:)' | cut -c1-200; }
bytes() { cat $1/.hfy/index.db* | grep -ac "$2"; }
echo "== old formats: built by main and by 09bcb30, then used by this version, then by main again"
for v in $M $O; do new f; q $v f > /dev/null; q $C f | line; q $C f | line; echo "back: $(q $v f | line)"; $N $C --repo f stats; done
new f; mkdir -p f/.hfy; echo garbage-not-a-database-at-all > f/.hfy/index.db; echo "garbage index, now: $(q $C f | tail -1 | cut -c1-120)  main: $(q $M f | tail -1 | cut -c1-120)"
echo "== a file that is indexed, then ignored: are its words gone from the bytes? (main / now)"
for v in $M $C; do new g; for i in $(seq 300); do echo "def f$i(): return $i" > g/m$i.py; done; printf 'zqxsecretword = "hunterzz"\n' > g/conf.py; q $v g > /dev/null; b=$(bytes g zqxsecretword); echo conf.py > g/.gitignore; q $v g > /dev/null; echo "before $b, after $(bytes g zqxsecretword); path in the index: $(bytes g conf.py)"; done
echo "== kill -9 at many moments of the wipe, then a normal question"
new k; for i in $(seq 1500); do printf "def fun_$i(a):\n    return other_$((i+1))(a)\n" > k/m$i.py; done; for i in $(seq 40); do printf "zqxsecretword_$i = 'zqxsecretword'\n" > k/conf$i.py; done; q $C k > /dev/null; rm -rf base; cp -a k base
left=0; bad=0; wrong=0; for t in 0.10 0.13 0.16 0.18 0.20 0.21 0.22 0.23 0.24 0.25 0.26 0.27 0.28 0.29 0.30 0.31 0.32 0.33 0.34 0.35 0.36 0.38 0.40 0.43 0.46 0.50; do rm -rf k/.hfy; cp -a base/.hfy k/; echo 'conf*.py' > k/.gitignore; timeout -s KILL $t $N $C --repo k update > /dev/null 2>&1; r=$?; a=$(q $C k | line); n=$(bytes k zqxsecretword); q $C k > /dev/null; n2=$(bytes k zqxsecretword); ok=$($N -e 'const {DatabaseSync:D}=require("node:sqlite");const d=new D(process.argv[1]);console.log(d.prepare("PRAGMA integrity_check").get().integrity_check, d.prepare("SELECT count(*) c FROM files").get().c)' k/.hfy/index.db); printf "$t exit $r left $n/$n2 $ok | "; [ $n2 -gt 0 ] && left=$((left+1)); [[ "$ok" == "ok 1501" ]] || bad=$((bad+1)); [[ "$a" == *"none found outside a.py:1"* ]] || { wrong=$((wrong+1)); echo "$a"; }; rm k/.gitignore; done; echo; echo "secret word still in the bytes $left, damaged index $bad, wrong answer $wrong of 26"
echo "== three processes at once, while a file is ignored and shown again"
rm -rf k/.hfy; for r in 1 2 3; do for i in 1 2 3; do q $C k > p$i & done; sleep 0.2; echo 'conf*.py' > k/.gitignore; wait; for i in 1 2 3; do line < p$i | cut -c1-110; done; for i in 1 2 3; do q $C k > p$i & done; rm -f k/.gitignore; wait; for i in 1 2 3; do line < p$i | cut -c1-110; done; done | sort | uniq -c
echo "== links and read-only"
new l; ln -s $W/elsewhere l/.hfy; mkdir -p elsewhere; q $C l | tail -1 | cut -c1-160; ls elsewhere | wc -l; new l; mkdir l/.hfy; ln -s $W/victim l/.hfy/index.db; q $C l | tail -1 | cut -c1-160; ls victim 2>&1 | tail -1; new l; mkdir l/.hfy; ln -s $W/victim2 l/.hfy/.gitignore; q $C l | line; ls victim2 2>&1 | tail -1
R=$(mktemp -d /tmp/ro-XXXX); chmod 755 $R; mkdir $R/main $R/now; cp -r $2 $R/main/src; cp -r $1 $R/now/src; cp $1/../package.json $R/main; cp $1/../package.json $R/now; chmod -R a+rX $R
for v in main now; do new $R/ro; $N $R/$v/src/cli.ts --repo $R/ro index > /dev/null; chown -R 65534 $R/ro; chmod -R a-w $R/ro; for x in "with an index" "without one"; do echo "$v, read-only, $x: $(HOME=/tmp setpriv --reuid 65534 --clear-groups $N $R/$v/src/cli.ts --repo $R/ro pack 'what calls target_fn()?' 2>&1 | grep -E 'calls of|match:|hfy:|rror' | head -1 | cut -c1-160)"; chmod u+w $R/ro; rm -rf $R/ro/.hfy; chmod a-w $R/ro; done; chmod -R u+w $R/ro; done; rm -rf $R
[ -n "$SHORT" ] && exit
echo "== limit of 100 MB: 60 files of 2.4 MB in one repository"
new b; for i in $(seq 60); do head -c 1800000 /dev/urandom | base64 -w 60 > b/x$i.log; done; for i in 1 2; do t0=$(date +%s%N); q $C b | grep 'calls of' | cut -c1-420; echo "$(( ($(date +%s%N)-t0)/1000000 )) ms"; done; du -m b/.hfy | cut -f1
