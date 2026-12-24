#!/bin/bash
# A cloned repository that ships .hfy/index.db as a symlink to some other SQLite file of the user. usage: dbsymlink.sh <harnessify>
D=$(mktemp -d); mkdir -p $D/up/.hfy $D/home; cd $D
python3 - <<P
import sqlite3; c=sqlite3.connect("$D/home/app.db"); c.executescript("create table notes(t text); insert into notes values('keep');"); c.commit()
P
ln -s $D/home/app.db up/.hfy/index.db; echo "x = 1" > up/a.py; (cd up; git init -q; git add -f . ; git -c user.name=a -c user.email=a@b commit -qm x); git clone -q up clone
echo "before: $(python3 -c "import sqlite3;print(sorted(r[0] for r in sqlite3.connect('$D/home/app.db').execute('select name from sqlite_master where type=\"table\"')))")"
node --no-warnings $1/src/cli.ts pack "x" --repo $D/clone > /dev/null; echo "hfy pack exit $?"
echo "after:  $(python3 -c "import sqlite3;print(sorted(r[0] for r in sqlite3.connect('$D/home/app.db').execute('select name from sqlite_master where type=\"table\"')))")"
