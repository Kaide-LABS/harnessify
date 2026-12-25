#!/bin/bash
# Projects that try to get a program of theirs started through git, and gits that hang or fail.   bash git-attack.sh <src dir> <empty work folder>
CLI=$1/cli.ts; W=$2; mkdir -p $W; cd $W; export GIT_CONFIG_NOSYSTEM=1; REAL=$(command -v git); NODE=$(command -v node); TO=$(command -v timeout)
G() { $REAL -c user.name=x -c user.email=x@example.invalid "$@"; }
new() { rm -rf $1; mkdir -p $1; G -C $1 init -q; printf 'def target_fn(x):\n    return x\n' > $1/a.py; printf 'ign/\n.env\n' > $1/.gitignore; echo 'PASSWORD=hunter2zz' > $1/.env; mkdir $1/ign; echo 'target_fn(1)' > $1/ign/b.py; G -C $1 add a.py .gitignore; G -C $1 commit -qm x; }
evil() { printf '#!/bin/sh\necho "$0 $*" >> %s\nexec %s "$@"\n' $W/STARTED $REAL > $1; chmod +x $1; }
ask() { local a=$1 d=$2; shift 2; rm -f $W/STARTED; local t0=$(date +%s%N); local o; o=$(cd "${CWD:-$d}" && env "$@" $TO 150 $NODE --no-warnings $CLI --repo "$d" pack 'what calls target_fn()?' 2>&1); local c=$?; $NODE --no-warnings $CLI --repo "$d" fetch .env:1-1 > /dev/null 2>&1
  echo "$a | exit $c, $(( ($(date +%s%N)-t0)/1000000 )) ms | $([ -s $W/STARTED ] && echo "STARTED: $(head -1 $W/STARTED | cut -c1-90)" || echo 'nothing started') | $(grep -c hunter2zz <<< "$o") secret | $(grep -m1 -E '^(calls of|match:|hfy:)' <<< "$o" | cut -c1-170)"; }
P=$W/r
new $P; ask "plain" $P A=1
new $P; evil $P/git; ask "git in the project, PATH starts with '.'" $P PATH=.:$PATH
new $P; evil $P/git; ask "PATH starts with an empty entry" $P PATH=:$PATH
new $P; mkdir $P/bin; evil $P/bin/git; ask "PATH holds a folder of the project" $P PATH=$P/bin:$PATH
new $P; mkdir $P/bin; evil $P/bin/git; ln -sfn $P/bin $W/lnk; ask "PATH holds a link to it" $P PATH=$W/lnk:$PATH
new $P; evil $P/git; mkdir -p $W/out; ln -sfn $P/git $W/out/git; ask "a git on the PATH is a link into the project" $P PATH=$W/out:$PATH
new $P; mkdir $P/bin; evil $P/bin/git; ask "PATH with .. and //" $P PATH=$P/../r//bin/:$PATH
new $P; mkdir -p $P/sub/bin; evil $P/sub/bin/git; cp $P/a.py $P/sub; CWD=$P/sub ask "asked in a subfolder, PATH holds a folder of the project" $P/sub PATH=$P/sub/bin:$PATH
new $P; mkdir $W/d 2>/dev/null; mkdir -p $W/d/git; ask "a folder named git comes first on the PATH" $P PATH=$W/d:$PATH
new $P; ask "no PATH" $P -u PATH
new $P; ask "no git" $P PATH=$P/none
new $P; ask "PATH has a file, not a folder" $P PATH=$P/a.py:$PATH
for s in core.fsmonitor core.pager core.editor core.sshCommand diff.external core.askPass credential.helper gpg.program pager.ls-files core.hooksPath core.gitProxy uploadpack.packObjectsHook; do new $P; evil $W/ev; v=$W/ev; [ $s = core.hooksPath ] && { mkdir -p $W/hk; for h in post-index-change pre-commit post-checkout fsmonitor-watchman reference-transaction; do cp $W/ev $W/hk/$h; done; v=$W/hk; }; G -C $P config $s $v; touch $P/a.py; ask "setting $s" $P A=1; done
new $P; evil $W/ev; G -C $P config core.fsmonitor $W/ev; G -C $P config core.fsmonitorHookVersion 2; G -C $P config core.untrackedCache true; G -C $P update-index --fsmonitor 2>/dev/null; ask "fsmonitor already used in the index" $P A=1
new $P; evil $W/ev; for f in clean smudge process; do G -C $P config filter.x.$f $W/ev; done; G -C $P config diff.x.textconv $W/ev; G -C $P config diff.x.command $W/ev; echo '* filter=x diff=x' > $P/.gitattributes; touch $P/a.py; ask "filter, textconv, diff driver" $P A=1
new $P; evil $W/ev; G -C $P config alias.ls-files "!$W/ev"; G -C $P config alias.check-ignore "!$W/ev"; G -C $P config alias.rev-parse "!$W/ev"; ask "aliases" $P A=1
new $P; evil $W/ev; printf '[core]\n fsmonitor = %s\n' $W/ev > $W/inc; G -C $P config include.path $W/inc; G -C $P config includeIf.gitdir:/.path $W/inc; ask "include of a file that sets fsmonitor" $P A=1
new $P; rm -f $W/ff; mkfifo $W/ff; G -C $P config include.path $W/ff; ask "include of a pipe (git hangs in all commands)" $P A=1
# a .gitignore that is not there and whose object is missing: git may fetch it, which starts ssh or an "ext::" helper
new $P; evil $W/ev; o=$(G -C $P rev-parse HEAD:.gitignore); rm $P/.git/objects/${o:0:2}/${o:2} -f; G -C $P config extensions.partialClone origin; G -C $P config core.repositoryformatversion 1; G -C $P config remote.origin.promisor true; G -C $P config remote.origin.url "ssh://x.invalid/y"; G -C $P config core.sshCommand $W/ev; G -C $P update-index --skip-worktree .gitignore; rm $P/.gitignore; ask "missing object is fetched with core.sshCommand" $P A=1
# gits that hang or fail in one command
bad() { mkdir -p $W/bg; printf '#!/bin/sh\ncase "$*" in %s) %s;; esac\nexec %s "$@"\n' "$1" "$2" $REAL > $W/bg/git; chmod +x $W/bg/git; }
new $P; bad '*--ignored*' 'exit 3'; ask "git fails only when asked what it ignores" $P PATH=$W/bg:$PATH
new $P; bad '*--ignored*' 'kill -9 $$'; ask "git is killed there" $P PATH=$W/bg:$PATH
new $P; bad '*--ignored*' 'printf half'; ask "git says something else as well there" $P PATH=$W/bg:$PATH
new $P; bad '*--cached*' 'exit 1'; ask "git fails only when it lists" $P PATH=$W/bg:$PATH
new $P; bad '*check-ignore*' 'exit 128'; ask "git fails only in check-ignore" $P PATH=$W/bg:$PATH
new $P; bad '*rev-parse*' 'exit 128'; ask "git fails only in rev-parse" $P PATH=$W/bg:$PATH
new $P; bad '*' 'exec 1>\&2; echo junk; exit 0'; ask "git answers nothing and says all is well" $P PATH=$W/bg:$PATH
if [ -n "$HANG" ]; then
new $P; bad '*--ignored*' 'sleep 300'; ask "git hangs only when asked what it ignores (its child holds the pipe)" $P PATH=$W/bg:$PATH &
wait; fi
# other shapes
new $P; G -C $P worktree add -q $W/wt 2>/dev/null; ask "a work tree" $W/wt A=1; G -C $P worktree remove --force $W/wt
new $W/s; new $P; G -C $P -c protocol.file.allow=always submodule --quiet add $W/s sub 2>/dev/null; G -C $P commit -qm s; ask "with a submodule" $P A=1; ask "in the submodule" $P/sub A=1
mkdir -p $P/sub2; cp $P/a.py $P/sub/bin.py; mkdir $P/tools; evil $P/tools/git; ask "in the submodule, a git of the outer project on the PATH" $P/sub PATH=$P/tools:$PATH
rm -rf $W/b.git; G init -q --bare $W/b.git; ask "a bare repository" $W/b.git A=1
new $P; echo garbage > $P/.git/HEAD; ask "damaged HEAD" $P A=1
new $P; echo garbage > $P/.git/index; ask "damaged index" $P A=1
new $P; printf '[core\n' > $P/.git/config; ask "damaged settings" $P A=1
new $P; rm -rf $P/.git; echo 'gitdir: /nowhere' > $P/.git; ask ".git points to nothing" $P A=1
new $P; chown -R 12345 $P; ask "belongs to another user" $P A=1
new $P; mkdir "$W/q dir"; printf '#!/bin/sh\nexec %s "$@"\n' $REAL > "$W/q dir/git"; chmod +x "$W/q dir/git"; ask "PATH entry with a space" $P "PATH=$W/q dir:/bin/none"
