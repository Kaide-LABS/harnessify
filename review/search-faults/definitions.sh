#!/bin/bash
# Definitions that are cut without the word CUT, or run on. bash definitions.sh <src dir>
D=$(mktemp -d); cd $D
printf 'class Job\n  def run_job\n    open_it\n  rescue IOError => e\n    log(e)\n  ensure\n    close_it\n  end\n\n  def later\n    1\n  end\nend\n' > a.rb
printf 'export class TopBox extends Component<\n  any,\n  State\n> {\n  state = 1;\n  render() {\n    return 2;\n  }\n}\n' > b.ts
printf 'export function meetLine<\n  P extends A,\n>(\n  a: P,\n): P[] {\n  const x = 1;\n  return [a];\n}\n' > c.ts
printf 'namespace N\n{\n    public class DefBinder :\n#pragma warning disable 618\n        Binder,\n#pragma warning restore 618\n        IBinder\n    {\n        int a;\n    }\n}\n' > d.cs
printf '<?php\nfunction first_one() {\n  return "<?xml ?>";\n}\n\nfunction second_one() {\n  return 2;\n}\n\nfunction third_one() {\n  return 3;\n}\n' > e.php
printf 'package a\n\nfunc Pick[\n\tT any,\n](x T) T {\n\treturn x\n}\n' > f.go
printf 'def many(\n    a,\n    b,\n):\n    return a\n\n\nX = 1\n' > g.py
printf 'int old_style(a)\n  int a;\n{\n  return a;\n}\n\nstatic int next_one(void)\n{\n  return 1;\n}\n' > h.c
for q in "run_job 2-8" "TopBox 1-9" "meetLine 1-8" "DefBinder 3-10" "first_one 2-4" "Pick 3-7" "many 1-5" "next_one 7-10"; do set -- $q; node --no-warnings $SRC/cli.ts pack "what does $1 do?" --repo $D > o.txt; echo "$1 (true $2): $(grep -oE '^## \S+ \S+' o.txt | cut -d' ' -f3 | tr '\n' ' ') | $(grep '^definitions' o.txt) $(grep -c '^CUT' o.txt) CUT notes"; done
