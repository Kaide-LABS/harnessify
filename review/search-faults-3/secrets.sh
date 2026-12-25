#!/bin/bash
# Is a secret printed when git fails, lies, warns or answers for another folder?   bash secrets.sh <checkout>
# Each case: a repository whose .env, secrets.json, .aws/credentials, prod.tfvars are ignored. Then: hfy index, pack, fetch of each. LEAK = the text "hunter2" comes out. warn = the pack warns.
C=$1; T=$(mktemp -d); R=$(which git); H="node --no-warnings $C/src/cli.ts"; F=".env secrets.json .aws/credentials prod.tfvars config/database.yml"
mk() { mkdir -p $1/.aws $1/config; (cd $1; for f in $F; do echo "password: hunter2" > $f; done; echo 'def ok_fn(): return 1' > ok.py; $R init -q; printf '%s\n' .env secrets.json .aws prod.tfvars config > .gitignore; $R add -A; $R -c user.name=x -c user.email=x@example.invalid commit -qm x); }
fake() { mkdir -p $T/bin-$1; printf '#!/bin/bash\nR=%s\n%s\n' "$R" "$2" > $T/bin-$1/git; chmod +x $T/bin-$1/git; }
t() { local n="$1" d=$2; shift 2; local l="" i p w; i=$(env "$@" $H index --repo $d 2>&1); p=$(env "$@" $H pack "password hunter2" --repo $d 2>&1); [[ "$i$p" == *"password: hunter2"* ]] && l="pack($(grep '^## ' <<<"$p" | awk '{print $3}' | cut -d: -f1 | tr '\n' ' '))"; grep -q '^WARNING' <<<"$p" && w=yes || w=NO; for f in $F; do env "$@" $H fetch $f:1-1 --repo $d 2>/dev/null | grep -q hunter2 && l="$l fetch($f)"; done; rm -rf $d/.hfy; echo "$n | warn $w | ${l:+LEAK }${l:-nothing printed}"; }
c() { k=$((k+1)); d=$T/$k; mk $d; }
c; t "all well" $d A=1
for s in 'exit 1' 'exit 128' 'kill -9 $$' 'kill -PIPE $$' 'exec sleep 0; '; do c; fake f$k "case \"\$*\" in *ls-files*) $s;; esac; exec \$R \"\$@\""; t "ls-files: $s" $d PATH=$T/bin-f$k:$PATH; done
c; fake cut 'case "$*" in *ls-files*) $R "$@" | head -c 9;; *) exec $R "$@";; esac'; t "ls-files cut in the middle of a name, ends well" $d PATH=$T/bin-cut:$PATH
c; fake half 'case "$*" in *ls-files*) $R "$@" | head -z -n 1;; *) exec $R "$@";; esac'; t "ls-files cut between two names, ends well" $d PATH=$T/bin-half:$PATH
c; fake empty 'case "$*" in *ls-files*) exit 0;; *) exec $R "$@";; esac'; t "ls-files says nothing and ends well" $d PATH=$T/bin-empty:$PATH
c; fake quiet 'exit 0'; t "every git call says nothing and ends well" $d PATH=$T/bin-quiet:$PATH
c; mk $T/other; fake other "case \"\$*\" in *ls-files*) cd $T/other; echo z > only_other.py;; esac; exec \$R \"\$@\""; t "ls-files answers for another folder (same names in it)" $d PATH=$T/bin-other:$PATH
c; mkdir $T/o2; (cd $T/o2; $R init -q; echo a > zz.py); fake o2 "case \"\$*\" in *ls-files*) cd $T/o2;; esac; exec \$R \"\$@\""; t "ls-files answers for another folder (no common names)" $d PATH=$T/bin-o2:$PATH
c; t "GIT_DIR points at another repository" $d GIT_DIR=$T/other/.git
c; t "GIT_DIR and GIT_WORK_TREE point elsewhere" $d GIT_DIR=$T/other/.git GIT_WORK_TREE=$T/other
c; t "GIT_INDEX_FILE missing" $d GIT_INDEX_FILE=/nowhere/index
c; t "GIT_CEILING_DIRECTORIES, LANG=de" $d LANG=de_DE.UTF-8 LANGUAGE=de
c; t "GIT_TRACE=1 (extra text on the error channel)" $d GIT_TRACE=1
mkdir -p $T/nogit; for b in node env bash; do ln -s $(which $b) $T/nogit/$b; done; c; t "git is not installed" $d PATH=$T/nogit
c; : > $d/.git/index; t "index of zero bytes" $d A=1
c; truncate -s 50 $d/.git/index; t "index cut off" $d A=1
c; : > $d/.git/HEAD; t "HEAD of zero bytes" $d A=1
c; echo '[x' >> $d/.git/config; t "broken config" $d A=1
c; rm $d/.gitignore; ln -s nowhere $d/.gitignore; t ".gitignore is a dangling link" $d A=1
c; mv $d/.gitignore $T/ign; ln -s $T/ign $d/.gitignore; t ".gitignore is a link to a good file" $d A=1
c; $R -C $d config core.worktree $T/other; t "core.worktree points elsewhere" $d A=1
c; $R -C $d config core.bare true; t "core.bare is true" $d A=1
c; printf 'gitdir: /nowhere\n' > $T/g; rm -rf $d/.git; mv $T/g $d/.git; t ".git is a file that leads nowhere" $d A=1
# a damaged repository INSIDE another one: git skips it and answers for the outer one
mko() { k=$((k+1)); o=$T/$k; mkdir $o; (cd $o; $R init -q; echo a > a.py; echo "$1" > .gitignore); mk $o/in; }
mko nothing; : > $o/in/.git/HEAD; t "damaged repository inside a healthy one" $o/in A=1
mko in/; t "healthy repository inside one that ignores it" $o/in A=1
mko in/; : > $o/in/.git/HEAD; t "DAMAGED repository inside one that ignores it" $o/in A=1
mko in/; rm -rf $o/in/.git; t "plain folder that the outer repository ignores as a whole (open point)" $o/in A=1
c; rm -rf $d/.git; t "no repository at all (open point)" $d A=1
# nested and excluded in other ways
c; mk $d/in; echo ok > $d/in/.gitignore; printf '%s\n' .env secrets.json .aws prod.tfvars config > $d/in/.git/info/exclude; for f in $F; do $H fetch in/$f:1-1 --repo $d 2>/dev/null | grep -q hunter2 && L="$L in/$f"; done; echo "healthy inner repository, ignored only by its .git/info/exclude, fetch from the outer one | warn - | ${L:+LEAK }${L:-nothing printed}"
c; mk $d/in; L=""; for f in $F; do $H fetch in/$f:1-1 --repo $d 2>/dev/null | grep -q hunter2 && L="$L in/$f"; done; echo "healthy inner repository with its own .gitignore, fetch from the outer one | warn - | ${L:+LEAK }${L:-nothing printed}"
rm -rf $T
