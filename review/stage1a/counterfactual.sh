#!/bin/bash
# What the two main causes cost. Patches COPIES of src/ in $W (never the repo): a = keyword fix in the chunker, b = a + pack cutoffs lifted (maxRanges 200, ratio 0),
# c = a + COMMON_SHARE 1 (no 30% rule), d = b + COMMON_SHARE 1.
# One shot each, no values searched. usage: counterfactual.sh (after dump.ts/baselines have been run into /home/user/work)
set -e
W=/home/user/work/cf; R=$(cd "$(dirname "$0")/../.." && pwd)
for x in a b c d; do rm -rf $W/$x; mkdir -p $W/$x/review/stage1a $W/$x/db; cp -r $R/src $R/package.json $W/$x/; cp $R/review/stage1a/dump.ts $W/$x/review/stage1a/
python3 -I - $W/$x/src/chunker.ts <<'P'
import sys
p=sys.argv[1]; s=open(p).read(); a=r"override|readonly|get|set)\s+)*(\w+)\s*\("; assert s.count(a)==1
open(p,'w').write(s.replace(a, r"override|readonly|get|set)\s+)*(?!(?:if|for|while|switch|catch|with)\b)(\w+)\s*\("))
P
done
for x in b d; do sed -i 's/ratio: 0.2, maxRanges: 10, /ratio: 0, maxRanges: 200, /' $W/$x/src/pack.ts; grep -q 'maxRanges: 200' $W/$x/src/pack.ts; done
for x in c d; do sed -i 's/^const COMMON_SHARE = 0.3;/const COMMON_SHARE = 1;/' $W/$x/src/search.ts; grep -q 'COMMON_SHARE = 1;' $W/$x/src/search.ts; done
for x in a b c d; do node --no-warnings $W/$x/review/stage1a/dump.ts /home/user/work/snaps /home/user/kstack/evals/code-search $W/$x/db $W/$x/dump.json & done; wait
for x in a b c d; do echo "##### variant $x"; python3 -I $R/review/stage1a/score.py $W/$x/dump.json /home/user/work/snaps /home/user/work/out/baselines.json | grep -E '==|^hfy' | grep -v 'plain fill'; python3 -I $R/review/stage1a/diagnose.py $W/$x/dump.json /home/user/work/snaps grep; done
