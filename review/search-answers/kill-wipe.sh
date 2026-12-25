#!/bin/bash
# kill -9 every STEP ms over the whole update that wipes; the index is copied back before each.   bash kill-wipe.sh <src> <work folder> <first ms> <last ms> <step>
N="node --no-warnings"; C=$1/cli.ts; W=$2; mkdir -p $W; cd $W; rm -rf k; mkdir k; git -C k init -q; printf 'def target_fn(x):\n    return x\n' > k/a.py
python3 -I - <<'P'
for i in range(3000): open(f'k/m{i}.py','w').write(''.join(f'def fun_{i}_{j}(a):\n    return other_{i}_{j}(a)\n' for j in range(12)))
for i in range(60): open(f'k/conf{i}.py','w').write(f"zqxsecretword_{i} = 'zqxsecretword'\n")
P
$N $C --repo k index > /dev/null; cp -r k/.hfy base; echo 'conf*.py' > k/.gitignore; t0=$(date +%s%N); $N $C --repo k update; echo "whole update $(( ($(date +%s%N)-t0)/1000000 )) ms"
killed=0; stay=0; bad=0; wrong=0
for ms in $(seq $3 $5 $4); do rm -rf k/.hfy; cp -r base k/.hfy; timeout -s KILL $(printf '0.%03d' $ms) $N $C --repo k update > /dev/null 2>&1; [ $? = 137 ] && killed=$((killed+1)); a=$($N $C --repo k pack 'what calls target_fn()?' 2>&1 | grep '^calls of'); [[ "$a" == *"none found outside a.py:1, the only place of the name in the 3002 files"* ]] || { wrong=$((wrong+1)); echo "$ms: $a"; }; n=$(cat k/.hfy/index.db* | grep -ac zqxsecretword); [ $n -gt 0 ] && { stay=$((stay+1)); echo "killed at $ms ms: the word is still in the bytes"; }; [ "$($N -e 'const {DatabaseSync:D}=require("node:sqlite");console.log(new D(process.argv[1]).prepare("PRAGMA integrity_check").get().integrity_check)' k/.hfy/index.db)" = ok ] || bad=$((bad+1)); done 2>/dev/null
echo "killed $killed; word left after the next question $stay; damaged index $bad; wrong answer $wrong"
