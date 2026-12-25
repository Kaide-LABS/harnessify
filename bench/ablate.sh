#!/bin/bash
# What each ranking change contributes: switch it off in a COPY of src/ and score again. Settings that are options need no copy.
#   bench/ablate.sh <workDir> <score.ts arguments: --questions ... --root ...>
H=$(cd "$(dirname "$0")/.." && pwd); D=$1; shift; mkdir -p "$D"
cat > "$D/patch.py" <<'P'
import sys, re
d, name = sys.argv[1:]
def sub(f, a, b):
    s = open(f'{d}/{f}').read(); assert s.count(a) >= 1, (name, a); open(f'{d}/{f}', 'w').write(s.replace(a, b))
if name == 'stemmer':  # the light suffix rules of Stage 1a
    open(f'{d}/stem.ts', 'w').write('''export function stem(w: string): string {
  const un = (x: string): string => (x.length > 3 && x[x.length - 1] === x[x.length - 2] && !"slfz".includes(x[x.length - 1] as string) ? x.slice(0, -1) : x);
  if (w.length > 5 && w.endsWith("ing")) return un(w.slice(0, -3));
  if (w.length > 4 && w.endsWith("ied")) return `${w.slice(0, -3)}y`;
  if (w.length > 4 && w.endsWith("ed")) return un(w.slice(0, -2));
  if (w.length > 4 && w.endsWith("ies")) return `${w.slice(0, -3)}y`;
  if (w.length > 3 && w.endsWith("s") && !w.endsWith("ss")) return w.slice(0, -1);
  return w;
}''')
elif name == 'common-words':  # words in over 30% of chunks are dropped again
    sub('search.ts', '  const present = all.filter((t) => t.df > 0)', '  const present = all.filter((t) => t.df > 0 && t.df / N <= 0.3)')
elif name == 'chunker': pass  # chunker.ts of the bug-fix commit is copied in
elif name == 'callers-only': sub('search.ts', 'if (beside.size <= NAME_ONLY_WORDS)', 'if (false)')
elif name == 'name-only': sub('search.ts', 'if (asked.size > 0)', 'if (false)')
P
run() { # label, patch or "", cfg
  local s="$H/src"
  if [ -n "$2" ]; then s="$D/$2"; rm -rf "$s"; cp -r "$H/src" "$s"; [ "$2" = chunker ] && git -C "$H" show 38f5aee:src/chunker.ts > "$s/chunker.ts" && echo 'export const isCodeFile = (p: string): boolean => (EXT_TO_FINDER[extensionOf(p)] ?? "md") !== "md"; export const definedOn = (): string | null => null;' >> "$s/chunker.ts"; python3 -I "$D/patch.py" "$s" "$2" || return; fi
  node --no-warnings "$H/bench/score.ts" --engines hfy --src "$s" --db "$D/db-${2:-main}" --cfg "$3" "${A[@]}" | grep -m1 '^| hfy' | sed "s/^| hfy/| $1/" > "$D/out-$4"
}
A=("$@")
node --no-warnings "$H/bench/score.ts" --engines hfy --src "$H/src" --db "$D/db-main" "${A[@]}" > /dev/null
i=10
while IFS='~' read -r l p c; do i=$((i + 1)); run "$l" "$p" "$c" $i & while [ "$(jobs -rp | wc -l)" -ge 4 ]; do wait -n; done; done <<'L'
everything on~~{}
all questions treated as one kind~~{"plain":true}
no "name" kind (callers kept)~callers-only~{}
no "callers" kind (name kept)~name-only~{}
no evidence along calls~~{"weights":{"callee":0}}
stop rule off: fill the budget~~{"fill":true}
stop rule off: first 10 ranges~~{"patience":1000000000,"maxRanges":10}
Stage 1a chunk boundaries~chunker~{}
Stage 1a stemmer~stemmer~{}
words in over 30% of chunks dropped~common-words~{}
imports not marked down~~{"weights":{"preamble":1}}
prose not marked down~~{"weights":{"prose":1}}
tests not marked down~~{"weights":{"test":1}}
name and path not weighted~~{"weights":{"sym":0,"path":0}}
L
wait
echo '| switched off | range recall @2k | @4k | @8k | @16k | precision @8k | file recall@5 | @10 | @20 | tokens used @8k, median (mean) | flagged weak |'; echo '|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|'; cat "$D"/out-*; rm -f "$D"/out-*
