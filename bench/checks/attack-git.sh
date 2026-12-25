#!/bin/bash
# More ways for git to fail or to answer wrongly. bash attack-git.sh <checkout>. LEAK if a file that .gitignore names is printed.
C=$1; T=$(mktemp -d); H="$(which node) --no-warnings $C/src/cli.ts"
t() { d=$T/$RANDOM$RANDOM; mkdir $d; cd $d; git init -q; printf '.env\nsecret.yaml\n' > .gitignore; echo "TOKEN=hunter2" > .env; echo "password: hunter2" > secret.yaml; echo 'x = 1' > a.py; git add -A; git -c user.name=x -c user.email=x@example.invalid commit -qm x; eval "$2"; r=$d; [ -n "$3" ] && r=$d/$3
 f=$(env $4 $H fetch .env:1-1 --repo $r 2>&1); p=$(env $4 $H pack "password hunter2" --repo $r 2>&1); cd /; echo "$1: fetch $(echo "$f" | grep -q 'TOKEN=hunter2' && echo LEAK || echo refused) | pack $(echo "$p" | grep -q '^## .*secret.yaml' && echo LEAK || echo ok) | warning $(echo "$p" | grep -q ^WARNING && echo yes || echo no)"; }
t "core.bare = true" 'git config core.bare true'
t "core.worktree elsewhere" "git config core.worktree /tmp"
t "core.worktree missing" "git config core.worktree /nowhere"
t "unknown repository format" 'git config core.repositoryformatversion 99'
t "unknown extension" 'git config core.repositoryformatversion 1; git config extensions.foo bar'
t "index of another repository" "mkdir $T/o; (cd $T/o; git init -q; echo 1 > zz; git add zz); cp $T/o/.git/index .git/index"
t "GIT_INDEX_FILE broken" "echo garbage > $T/gi" "" "GIT_INDEX_FILE=$T/gi"
t "GIT_DIR of nowhere" true "" "GIT_DIR=/nowhere"
t "GIT_LITERAL_PATHSPECS" true "" "GIT_LITERAL_PATHSPECS=1"
t ".gitignore is a folder" 'rm .gitignore; mkdir .gitignore'
t "excludesFile not readable" 'mkdir ex; git config core.excludesFile ex'
t "damaged, asked from a folder inside" ': > .git/index; mkdir in; cp .env secret.yaml a.py in/' in
t "damaged submodule in a healthy repository" 'mkdir sub; cp .env secret.yaml .gitignore a.py sub/; (cd sub; git init -q; git add -A; git -c user.name=x -c user.email=x@example.invalid commit -qm x; echo garbage > .git/index)' sub
t ".git is an empty folder" 'rm -rf .git; mkdir .git'
t "PATH without git" true "" "PATH=$(dirname $(which node))x:$T"
rm -rf $T
