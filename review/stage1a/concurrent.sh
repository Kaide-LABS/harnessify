#!/bin/bash
# N hfy processes on one index at once; how many fail? usage: concurrent.sh <repo copy> <n>
H=$(cd "$(dirname "$0")/../.." && pwd); D=$(mktemp -d); node --no-warnings $H/src/cli.ts index --repo $1 --db $D/i.db >/dev/null
for i in $(seq $2); do (node --no-warnings $H/src/cli.ts pack "config loader $i" --no-grep --repo $1 --db $D/i.db > $D/o$i 2> $D/e$i; echo $? > $D/c$i) & done; wait
echo "processes $2, failed $(cat $D/c* | grep -vc '^0$')"; grep -h "Error:" $D/e* | sort | uniq -c
