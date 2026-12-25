# Lists each false "X defines NAME" that once.mjs + is-definition.py found: names whose only place is an extension, a friend, a "throws". Reads raw/once. Prints: project name place line
for f in raw/once/*.jsonl; do p=$(basename $f .jsonl); python3 -I - "$f" "/tmp/once/$p" "$p" <<'P'
import sys,json,re
for l in open(sys.argv[1]):
    w,p,n=json.loads(l); t=open(f'{sys.argv[2]}/{p}',encoding='utf8',errors='replace').read().split('\n')[n-1]
    e=p.rsplit('.',1)[-1]; W=re.escape(w)
    if re.search(rf'\bfriend\s+(class|struct)\s+{W}\s*;|\b(throws|extends|implements|assert)\s+([\w., ]+,\s*)?{W}\s*[{{;]|^\s*(class|struct)\s+{W}\s*;',t) or (e=='swift' and re.search(rf'\bextension\s+{W}\b',t)) or (e in('kt','kts') and re.search(rf'\bfun\s+(<[^>]*>\s*)?{W}\b[<.]',t)): print(sys.argv[3],w,f'{p}:{n}',t.strip()[:110],sep='\t')
P
done
