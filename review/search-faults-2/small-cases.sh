#!/bin/bash
# Small ordinary repositories with exactly one call outside tests. What does the answer say? bash small-cases.sh <checkout>
C=$1; T=$(mktemp -d); n=0
c() { n=$((n+1)); d=$T/$n; mkdir -p $d; printf "$3" > $d/def.$2; printf "$4" > $d/use.$2; a=$(node --no-warnings $C/src/cli.ts pack "what calls ${5:-target_fn}()?" --repo $d); l=$(echo "$a" | grep -E '^match|^calls|^definition of' | tr '\n' ' ' | cut -c1-${W:-250}); s=$(echo "$a" | grep -cE "^## .*use\.$2"); echo "$1 => $l [call shown: $s]"; }
JD='export function target_fn(x) {\n  return x;\n}\n'; KD='fun target_fn(x: () -> Int): Int {\n    return x()\n}\n'; RD='def target_fn\n  1\nend\n'
c "Kotlin, trailing block" kt "$KD" 'fun go(): Int {\n    return target_fn { 1 }\n}\n'
c "Kotlin, trailing block, one word" kt 'fun render(x: () -> Int): Int {\n    return x()\n}\n' 'fun go(): Int {\n    return render { 1 }\n}\n' render
c "Kotlin, private val x by f(1)" kt 'fun target_fn(x: Int): Lazy<Int> {\n    return lazy { x }\n}\n' 'class A {\n    private val x by target_fn(1)\n}\n'
c "Swift, trailing block" swift 'func target_fn(x: () -> Int) -> Int {\n    return x()\n}\n' 'func go() -> Int {\n    return target_fn { 1 }\n}\n'
c "Ruby, no brackets" rb "$RD" 'def go\n  target_fn\nend\n'
c "Ruby, one word with an argument" rb 'def render(x)\n  x\nend\n' 'def go\n  render 1\nend\n' render
c "Scala, block" scala 'object A {\n  def target_fn(x: => Int): Int = {\n    x\n  }\n}\n' 'object B {\n  def go: Int = {\n    A.target_fn { 1 }\n  }\n}\n'
c "Go, type argument with a star" go 'package a\n\nfunc target_fn[T any](x int) T {\n\tvar t T\n\treturn t\n}\n' 'package a\n\nfunc b() *B {\n\treturn target_fn[*B](1)\n}\n'
c "C#, new without brackets" cs 'public class TargetBox\n{\n    public int A;\n}\n' 'class B {\n  object Go() {\n    return new TargetBox { A = 1 };\n  }\n}\n' TargetBox
c "PHP, new without brackets" php '<?php\nclass TargetBox {\n  public $a;\n}\n' '<?php\nfunction go() {\n  return new TargetBox;\n}\n' TargetBox
c "Ruby, call in a string after .type" rb 'def target_fn(x)\n  x\nend\n' 'def go(n)\n  "#{n.type} #{target_fn(n)}"\nend\n'
c "JS, call in a template after .type" js "$JD" 'function go(n) {\n  return `${n.type} ${target_fn(n)}`;\n}\n'
c "TS, type argument with an object" ts "$JD" 'const a = target_fn<{\n  b?: string\n}>(1);\n'
c "JSX, back quote in text, then a component" jsx 'export function TargetBox(x) {\n  return x;\n}\n' 'const A = () => <p>press ` to open</p>;\n\nexport const B = () => <TargetBox a={1} />;\n\nconst t = `x`;\n' TargetBox
c "JSX, back quote in text, then f (1) with a space" jsx "$JD" 'const A = () => <p>press ` to open</p>;\n\nconst b = target_fn (1);\n\nconst t = `x`;\n'
c "C, f (1) with a space" c 'int\ntarget_fn (int x)\n{\n  return x;\n}\n' 'int go (int n)\n{\n  return target_fn (n);\n}\n'
c "C, call on a line of its own in a macro" c 'int target_fn(int x)\n{\n  return x;\n}\n' '#define GO(n) do { \\\n    target_fn(n); \\\n  } while (0)\n'
c "C++, two words then a call: T x(target_fn(1))" cpp 'int target_fn(int x) {\n  return x;\n}\n' 'void go() {\n  Box b{target_fn(1)};\n}\n'
c "Java, throw new X(target_fn(1))" java 'class A {\n  static int target_fn(int x) {\n    return x;\n  }\n}\n' 'class B extends A {\n  void go() {\n    throw new E(target_fn(1));\n  }\n}\n'
c "Python, decorator with a call" py 'def target_fn(x):\n    return x\n' '@target_fn(1)\ndef go():\n    pass\n'
c "PHP, first-class callable" php '<?php\nfunction target_fn($x) {\n  return $x;\n}\n' '<?php\n$f = target_fn(...);\n'
c "PHP, name as a string (callback)" php '<?php\nfunction target_fn($x) {\n  return $x;\n}\n' "<?php\nadd_action('init', 'target_fn');\n"
c "Rust, turbofish in a macro" rs 'pub fn target_fn<T>(x: T) -> T {\n    x\n}\n' 'fn go() {\n    println!("{}", target_fn::<u8>(1));\n}\n'
rm -rf $T
