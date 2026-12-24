#!/bin/bash
# Ways round the refusals of findings 5 and 7, and what they do to ordinary users. bash access.sh <harnessify> <scratch folder, new>
H=$1; D=$2; mkdir -p "$D"; D=$(realpath "$D"); hfy() { timeout 20 node --no-warnings $H/src/cli.ts "$@" 2>&1 | head -${N:-2} | cut -c1-260; }
mk() { mkdir -p "$1"; (cd "$1"; git init -q; printf '.env\nsecret.yaml\n' > .gitignore; echo 'TOKEN=abc' > .env; echo 'password: hunter2' > secret.yaml; echo 'def alpha_fn(): return 1' > a.py; git add .gitignore a.py; git -c user.name=a -c user.email=a@b commit -qm x); }
mk $D/r; echo "1 ignored file, normal:             $(hfy fetch .env:1-1 --repo $D/r)" | tr '\n' ' '; echo
echo "2 odd spellings:"; for p in ./.env .//.env :.env ':(top).env' ':!x/../.env' '.env ' .ENV; do echo "    '$p' -> $(hfy fetch "$p:1-1" --repo $D/r | tail -1)"; done
mk $D/own; chown -R nobody $D/own; echo "3 repository owned by another user (git: dubious ownership):"; git -C $D/own status 2>&1 | head -1; N=5 hfy fetch .env:1-1 --repo $D/own; hfy index --repo $D/own; N=30 hfy pack "password hunter2" --repo $D/own | grep -A3 '^##'
echo "4 git not on the PATH:"; mkdir -p $D/bin; ln -sf $(command -v node) $D/bin/node; PATH=$D/bin $D/bin/node --no-warnings $H/src/cli.ts fetch .env:1-1 --repo $D/r
echo "5 GIT_DIR of another repository in the environment (as in a git hook):"; mk $D/r2; : > $D/r2/.gitignore; (cd $D/r; GIT_DIR=$D/r2/.git N=5 hfy fetch .env:1-1 --repo $D/r)
echo "6 indexed first, ignored later, pack --no-update:"; mk $D/late; (cd $D/late; echo 'def beta_key(): return "k"' > b.py; hfy index --repo . >/dev/null; echo b.py >> .gitignore; N=40 hfy pack "beta_key" --repo . --no-update | grep beta; echo "   with update:"; N=40 hfy pack "beta_key" --repo . | grep -c 'return "k"')
echo "7 ignored only by .git/info/exclude of a nested repository:"; mk $D/out; mk $D/out/in; echo priv.txt >> $D/out/in/.git/info/exclude; echo P > $D/out/in/priv.txt; N=5 hfy fetch in/priv.txt:1-1 --repo $D/out; N=5 hfy fetch in/.env:1-1 --repo $D/out
echo "8 worktree:"; git -C $D/r worktree add -q $D/wt 2>/dev/null; echo x > $D/wt/.env; hfy index --repo $D/wt; hfy fetch .env:1-1 --repo $D/wt; hfy fetch .git:1-1 --repo $D/wt; hfy fetch a.py:1-1 --repo $D/wt
echo "9 home or temp folder behind a symlink (macOS /tmp, /var; Fedora /home):"; mkdir -p $D/real; ln -s real $D/link; mk $D/link/p; (cd $D/link/p; hfy index); hfy index --repo $D/link/p; echo "   --db below the link:"; hfy index --repo $D/link/p --db $D/link/x.db; echo "   HFY_DB below the link, a repo elsewhere:"; HFY_DB=$D/link/y.db hfy index --repo $D/r
echo "   --repo real, --db through the link into the same repo:"; hfy index --repo $D/real/p --db $D/link/p/.hfy/index.db
echo "10 the user's own .hfy linked to another disk:"; mk $D/fast; mkdir -p $D/disk; ln -s $D/disk $D/fast/.hfy; hfy index --repo $D/fast
echo "11 pipes:"; mkfifo $D/r/p1 $D/r/p.py; mkdir $D/r/sub; ln -s ../p1 $D/r/sub/l; for p in p1 p.py sub/l; do hfy fetch $p:1-1 --repo $D/r | tail -1; done; hfy index --repo $D/r; mkfifo $D/late/.hfy/index.db-wal 2>/dev/null || { rm -f $D/late/.hfy/index.db*; mkfifo $D/late/.hfy/index.db; hfy index --repo $D/late; }
