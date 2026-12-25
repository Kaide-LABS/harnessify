#!/bin/bash
# A real partial clone whose blobs are missing, and hostile submodules. Nothing may be started or fetched.   bash git-more.sh <src dir> <empty work folder>
C="node --no-warnings $1/cli.ts"; W=$2; mkdir -p $W; cd $W; G() { git -c user.name=x -c user.email=x@example.invalid -c protocol.file.allow=always "$@"; }
printf '#!/bin/sh\necho "$0 $*" >> %s/STARTED\nexit 1\n' $W > ev; chmod +x ev
new() { rm -rf $1; git init -q $1; printf 'def target_fn(x):\n    return x\n' > $1/a.py; echo 'ign/' > $1/.gitignore; echo '* text' > $1/.gitattributes; mkdir -p $1/lib; echo 'z/' > $1/lib/.gitignore; echo 'target_fn(2)' > $1/lib/v.erb; G -C $1 add -A; G -C $1 commit -qm x; }
ask() { rm -f STARTED; local n0=$(find $2/.git/ -name '*.pack' 2>/dev/null | wc -l) t0=$(date +%s%N); for q in 1 2; do o=$(cd $2 && GIT_TRACE=$W/trace timeout 100 $C --repo . pack 'what calls target_fn()?' 2>&1); x=$?; done; $C --repo $2 fetch a.py:1-1 > /dev/null 2>&1; echo "$1 | exit $x | $([ -s STARTED ] && echo "STARTED $(head -1 STARTED)" || echo 'nothing started') | packs $n0 -> $(find $2/.git/ -name '*.pack' 2>/dev/null | wc -l) | $(( ($(date +%s%N)-t0)/1000000 )) ms | $(grep -m1 '^calls of' <<< "$o" | cut -c1-230)"; }
new s; git -C s config uploadpack.allowFilter true; git -C s config uploadpack.allowAnySHA1InWant true
pc() { rm -rf p; G clone -q --no-checkout --filter=blob:none file://$W/s p; G -C p reset -q 2>/dev/null; cp s/a.py p/; mkdir -p p/lib; cp s/lib/v.erb p/lib/; echo "blobs missing: $(git -C p rev-list --objects --all --missing=print | grep -c '^?')"; }
pc; ask "partial clone, files not checked out, remote is a folder" $W/p
pc; git -C p config remote.origin.url "ext::$W/ev x"; git -C p config protocol.ext.allow always; git -C p config protocol.allow always; ask "partial clone, remote is a program (ext::), allowed by its settings" $W/p
pc; git -C p config remote.origin.url "ssh://x.invalid/y"; git -C p config core.sshCommand $W/ev; ask "partial clone, core.sshCommand" $W/p
pc; git -C p config remote.origin.url "evil://x"; git -C p config remote.origin.vcs evil; cp ev git-remote-evil; PATH=$PATH:$W ask "partial clone, own remote helper" $W/p
pc; git -C p config remote.origin.uploadpack $W/ev; ask "partial clone, uploadpack is a program" $W/p
pc; git -C p update-index --skip-worktree .gitignore lib/.gitignore .gitattributes 2>/dev/null; git -C p config core.sshCommand $W/ev; git -C p config remote.origin.url "x.invalid:y"; ask "partial clone, .gitignore only in missing objects" $W/p
new s2; new o; G -C o submodule --quiet add $W/s2 sub; G -C o commit -qm s
for k in core.fsmonitor core.sshCommand core.pager core.hooksPath; do git -C o/sub config $k $W/ev; done; ask "submodule with hostile settings, asked outside" $W/o; ask "submodule with hostile settings, asked inside" $W/o/sub
git -C o config submodule.sub.update "!$W/ev"; git -C o config submodule.recurse true; git -C o config fetch.recurseSubmodules true; ask "submodule.update is a program, recurse" $W/o
rm -rf o2; G clone -q $W/o o2; G -C o2 config -f .gitmodules submodule.sub.url "ext::$W/ev"; G -C o2 submodule --quiet init; ask "submodule not checked out, its url is a program" $W/o2
