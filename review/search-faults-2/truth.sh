#!/bin/bash
# bash truth.sh <checkout> <python> <repo> <out.jsonl>
H=$(cd "$(dirname "$0")"; pwd); T=$(mktemp); node --no-warnings $H/paths.mjs $1/src $3 > $T
{ grep -i '\.php$' $T | php $H/truth.php $3; grep -i '\.rb$' $T | ruby $H/truth.rb $3; grep '\.go$' $T | (cd /tmp; go run $H/truth.go $3); grep -viE '\.(php|rb|go)$' $T | $2 -I $H/truth.py $3; } > $4; rm $T
