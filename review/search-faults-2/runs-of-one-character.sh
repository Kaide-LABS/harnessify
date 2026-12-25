#!/bin/bash
# A file that is one long run of a single character. bash runs-of-one-character.sh <checkout> <limit in s>   time of `hfy index` by size
C=$1; L=${2:-100}; T=$(mktemp -d)
one() { # name, extension, unit, KB
  d=$T/$1-$4; mkdir -p $d; echo 'def ok_fn(): return 1' > $d/ok.py
  node -e 'require("fs").writeFileSync(process.argv[1], process.argv[2].repeat(process.argv[3]*1000/process.argv[2].length)+"\n")' $d/a.$2 "$3" $4
  a=$(date +%s%N); timeout $L node --no-warnings $C/src/cli.ts index --repo $d >/dev/null 2>&1; r=$?; b=$(date +%s%N)
  echo "$1 $4 KB: $(( (b-a)/1000000 )) ms$([ $r = 0 ] || echo " STOPPED ($r)")"; }
for k in ${3:-25 50 100 200 390}; do
 one cs-quotes cs '"' $k & one cs-dollars cs '$' $k & one swift-hashes swift '#' $k & wait
done | sort -t' ' -k1,1 -k2,2n; rm -rf $T
