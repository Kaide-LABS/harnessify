#!/bin/bash
# What does a version say for the samples in which the branch denies a real call?   bash main-says.sh <checkout>
T=$(mktemp -d); k=0; a() { k=$((k+1)); d=$T/$k; mkdir $d; printf "$3" > $d/def_.$2; printf "$4" > $d/use.$2; echo "== $1"; node --no-warnings $C/src/cli.ts pack "what calls ${5:-target_fn}()?" --repo $d | sed -n '4,40p' | grep -vE '^words|^text between|^```|^$' | head -14; }; C=$1
SD='object A {\n  def target_fn: Int = {\n    1\n  }\n}\n'
a 'Scala $name in s""' scala "$SD" 'object B {\n  def go = s"a $target_fn b"\n}\n'
a 'Scala 3, name: block' scala 'object A:\n  def target_fn(a: Int): Int =\n    a\n' 'object B:\n  def go =\n    target_fn:\n      1\n'
a 'Scala after import {}' scala "$SD" 'object B {\n  def go: Int = {\n    import A.{other, more}\n    target_fn\n  }\n}\n'
a 'Ruby short hash' rb 'def target_fn\n  1\nend\n' 'def go\n  bar(\n    target_fn:,\n    other: 1,\n  )\nend\n'
a 'C static macro' c '#define TARGET_FN(x) int x;\n' 'static inline_it TARGET_FN(x)\nint b;\n' TARGET_FN
a 'JS ternary' js 'export function target_fn(x) {\n  return x;\n}\n' 'const a = c ?\n  target_fn(1) : {\n    b: 1\n  };\n'
rm -rf $T
