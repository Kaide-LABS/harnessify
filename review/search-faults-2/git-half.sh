#!/bin/bash
# git answers one question and not the other. Is .env printed, and does the answer warn? bash git-half.sh <checkout>
C=$1; T=$(mktemp -d); H="node --no-warnings $C/src/cli.ts"; t() { d=$T/$RANDOM; mkdir $d; cd $d; git init -q; echo .env > .gitignore; echo secret.yaml >> .gitignore; echo "TOKEN=hunter2" > .env; echo "password: hunter2" > secret.yaml; echo 'x = 1' > a.py; git add -A; git -c user.name=x -c user.email=x@example.invalid commit -qm x; eval "$2"; f=$($H fetch .env:1-1 --repo $d 2>/dev/null); p=$($H pack "password hunter2" --repo $d 2>/dev/null); cd /; echo "$1: rev-parse $(git -C $d rev-parse --git-dir >/dev/null 2>&1 && echo works || echo fails), ls-files $(git -C $d ls-files >/dev/null 2>&1 && echo works || echo fails) | fetch .env $(echo "$f" | grep -q hunter2 && echo PRINTED || echo refused) | secret.yaml in pack $(echo "$p" | grep -q '^## .*secret.yaml' && echo YES || echo no) | warning $(echo "$p" | grep -q ^WARNING && echo yes || echo NO)"; }
t "all well" true
t "index cut off (full disk, crash)" 'truncate -s 40 .git/index'
t "index of zero bytes" ': > .git/index'
t "split index, shared part gone" 'git update-index --split-index; rm .git/sharedindex.*'
t "index of a newer version" "printf 'DIRC\\0\\0\\0\\011' | dd of=.git/index conv=notrunc 2>/dev/null"
t "index not readable as a file" 'rm .git/index; mkdir .git/index'
t "index.lock left behind" 'touch .git/index.lock'
t "HEAD damaged" 'echo x > .git/HEAD'
t "objects gone" 'rm -rf .git/objects'
rm -rf $T
