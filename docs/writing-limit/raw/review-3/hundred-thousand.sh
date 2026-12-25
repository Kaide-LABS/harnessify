S=$1; D=$S/hundred; rm -rf $D; mkdir -p $D; cd $D; git init -q -b main .
python3 - <<'P' | git fast-import --quiet
import sys
w=sys.stdout.write
for i in range(100000):
    b="feat" if i>=50000 and i%2 else "main"
    fr = "" if i==0 else ("from :1\n" if i==50001 else "")
    d=f"let v{i} = f({i});\n"
    w(f"commit refs/heads/{b}\n{"mark :1" + chr(10) if i==49999 else ""}committer t <t@example.invalid> {1600000000+i*60} +0000\ndata 1\nc\n{fr}M 100644 inline {b}/f{i%300}.ts\ndata {len(d)}\n{d}\n")
P
git config user.name t; git config user.email t@example.invalid; git checkout -q -f feat
export XDG_STATE_HOME=$S/hs XDG_CONFIG_HOME=$S/hc HFY_LIMIT=1; rm -rf $S/hs
H="node --no-warnings $S/tool/src/limit/cli.ts"
t() { local a=$(date +%s%N); "$@" | cut -c1-330; echo "   $(( ($(date +%s%N)-a)/1000000 )) ms"; }
git rev-list --count --all
t $H start --task t --units 600 --kind feature
t $H status
git merge -q --no-edit main; echo 'own(1);' > own.ts
t $H status
git update-ref refs/remotes/origin/main main; git commit -q --allow-empty -m x; git update-ref refs/remotes/origin/x HEAD
t $H check
t $H close
