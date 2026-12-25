# Folders with very many files. One at a time, nothing else running.   bash many.sh <checkout> <work dir> <case>
here=$(cd "$(dirname "$0")"; pwd); co=$1; W=$2; c=$3; d=$W/$c; if [ -d $d ]; then cd $d; rm -rf .hfy; made=1; else mkdir -p $d; cd $d; fi
gitup() { git init -q; git add -A >/dev/null 2>&1; git -c user.name=x -c user.email=x@example.invalid commit -qm x; }
if [ -z "$made" ]; then
printf 'def target_fn(x):\n    return x\n' > a.py
python3 -I - "$c" <<'P'
import sys, os
c=sys.argv[1]
def many(root, n, ext, body):
    for i in range(n):
        d=f'{root}/p{i//200}'
        if i%200==0: os.makedirs(d, exist_ok=True)
        open(f'{d}/f{i}{ext}','w').write(body(i))
if c in('ignored','ignored-norepo'): many('node_modules',100000,'.js',lambda i:f'module.exports = {i};\n')
if c=='ignored-each': many('src',100000,'.o',lambda i:f'x{i}\n')
if c=='tracked-nm': many('node_modules',50000,'.js',lambda i:f'module.exports = function go{i}() {{ return {i}; }};\n')
if c=='code': many('src',50000,'.py',lambda i:f'def fn_{i}(x):\n    return other_{i%977}(x)\n')
if c=='big-other':
    for i in range(150): open(f'd{i}.log','w').write(''.join(f'line {j} of {i} says word{j*i}\n' for j in range(150000))[:4_900_000])
P
case $c in ignored) echo node_modules/ > .gitignore; gitup;; ignored-each) echo '*.o' > .gitignore; gitup;; tracked-nm|code|big-other) gitup;; esac
fi
t() { python3 -I "$here/timed.py" "$@"; }
H="node --no-warnings $co/src/cli.ts"
echo "== $c: $(find . -type f -not -path './.git/*' | wc -l) files"
for s in "index" "pack target_fn" "pack what-calls-target_fn" "pack what-calls-target_fn"; do echo "$s"; set -- $s; if [ $1 = index ]; then t $H index --repo $d | tail -1; else q=${2//-/ }; t $H pack "$q()?" --repo $d | grep -E "^calls of|  .* MB" | cut -c1-260; fi; done
ls -l .hfy/index.db* | awk '{print "    " $5, $9}'
