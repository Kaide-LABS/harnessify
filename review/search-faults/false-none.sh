#!/bin/bash
# "none found; every indexed code file that holds the name was read", though there is a call. SRC=<checkout>/src bash false-none.sh
t() { D=$(mktemp -d); printf "$3" > $D/def.$2; printf "$4" > $D/use.$2; echo "$1: $(node --no-warnings $SRC/cli.ts pack "what calls target_fn()?" --repo $D | grep -E '^(calls of|match)' | cut -c1-110) | $(node --no-warnings $SRC/cli.ts pack "what calls target_fn()?" --repo $D | grep -c 'use\.')"; }
t 'PHP, "?>" in a string above' php '<?php\nfunction target_fn($x) {\n  return $x;\n}\n' '<?php\nfunction a() {\n  return "<?xml version=1 ?>";\n}\n\nfunction b() {\n  return target_fn(1);\n}\n'
t 'PHP, "?>" in a regular expression' php '<?php\nfunction target_fn($x) {\n  return $x;\n}\n' '<?php\nfunction a($s) {\n  return preg_match("/<br\\\\s*\\\\/?>/i", $s);\n}\n\nfunction b() {\n  return target_fn(1);\n}\n'
t 'C, a line "ok && target_fn(n)"' c 'int target_fn(int x)\n{\n  return x;\n}\n' 'int go(int ok, int n)\n{\n  if (n > 1 &&\n      ok && target_fn(n))\n    return 1;\n  return 0;\n}\n'
t 'C, a line "n * target_fn(n)"' c 'int target_fn(int x)\n{\n  return x;\n}\n' 'int go(int n)\n{\n  return 1 +\n      n * target_fn(n);\n}\n'
t 'C#, a line "? target_fn(1)"' cs 'class A {\n  static int target_fn(int x) { return x; }\n}\n' 'class B {\n  int Go(bool ok) {\n    return ok\n      ? A.target_fn(1)\n      : 0;\n  }\n}\n'
t 'C#, a line "? target_fn(1)", no class' cs 'class A {\n  static int target_fn(int x) { return x; }\n}\n' 'partial class A {\n  int Go(bool ok) {\n    return ok\n      ? target_fn(1)\n      : 0;\n  }\n}\n'
t 'Java, a line ": target_fn(1)"' java 'class A {\n  static int target_fn(int x) { return x; }\n}\n' 'class B extends A {\n  int go(boolean ok) {\n    return ok\n      ? 0\n      : target_fn(1);\n  }\n}\n'
t "Rust, two b'\"'" rs 'pub fn target_fn(x: u8) -> u8 {\n    x\n}\n' "fn a(c: u8) -> bool {\n    c == b'\"'\n}\n\nfn b() -> u8 {\n    target_fn(1)\n}\n\nfn d(c: u8) -> bool {\n    c == b'\"'\n}\n"
t "Ruby, ?' and a later quote" rb 'def target_fn(x)\n  x\nend\n' "def a(c)\n  c == ?'\nend\n\ndef b\n  target_fn(1)\nend\n\nS = 'x'\n"
t "JavaScript, a regular expression after if (...)" js 'function target_fn(x) {\n  return x;\n}\n' 'function a(s) {\n  if (s) /`/.test(s);\n}\n\nfunction b() {\n  return target_fn(1);\n}\n\nconst t = `x`;\n'
t "JSX, a back quote in text" jsx 'function target_fn(x) {\n  return x;\n}\n' 'const A = () => <p>press ` to open</p>;\n\nfunction b() {\n  return target_fn(1);\n}\n\nconst t = `x`;\n'
