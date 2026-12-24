// Strings, comments and doc strings, language by language. In every sample "yes(" is a call in code and "no(" is not.
import { test } from "node:test";
import assert from "node:assert/strict";
import { lex } from "./lexer.ts";

const cases: [string, string, string, number][] = [
  ["JavaScript: a path with /* in a string", "a.js", "app.get('/api/*', yes(1));\nyes(2); /* no( */ yes(3); // no(\n", 3],
  ["JavaScript: templates with code inside, also nested", "a.js", "const h = `no( ${yes(`no( ${yes(1)} no(`)} no(\nno(`;\nyes(2);\n", 3],
  ["JavaScript: a regular expression with quotes and /*", "a.js", "const r = /[\"'`/*]no(/g;\nyes(1);\nconst d = a / yes(2) / 3;\nreturn /no(\\/*/.test(yes(3));\n", 3],
  ["JavaScript: escapes and a line that ends in a backslash", "a.js", "x = 'it\\'s no(';\ny = \"no( \\\n no(\";\nyes(1);\n", 1],
  ["TypeScript: apostrophes and links in the text of an element", "a.tsx", "const a = <p>Don't {yes(1)} http://x.y {yes(2)}</p>;\nconst b = <br />;\nyes(3);\n", 3],
  ["TypeScript: a string that is never closed hides nothing", "a.ts", "const a = \"oops;\nyes(1);\n`oops\nyes(2);\n/* oops\nyes(3);\n", 3],
  ["Python: doc strings, comments, and //", "a.py", "def f(a):\n    \"\"\"no( here\n    // no(\n    \"\"\"\n    n = (a\n         // yes(1))  # no(\n    return n\n", 1],
  ["Python: triple quotes inside a call, a # and a quote in strings", "a.py", "run('''\nno(\n''', yes(1), \"#\", yes(2), '\"\"\"', yes(3))\n", 3],
  ["Python: code in an f-string, raw and byte strings", "a.py", "x = f\"no( {yes(1):>10} {{no(}} {yes('no(')!r}\"\ny = rb'no(\\'no('\nz = f'''no( {yes(2)}\nno('''\nyes(3)\n", 4],
  ["Go: a MIME pattern, raw strings, runes", "a.go", "\"text/*\": yes(1),\nx := `no( \\`; yes(2)\ny := '\"'; yes(3)\nz := '\\''; yes(4) // no(\n", 4],
  ["Rust: lifetimes, raw strings, nested comments", "a.rs", "fn f<'a>(x: &'a str) { yes(1); }\nlet s = r#\"no( \" no(\"#; yes(2);\n/* no( /* no( */ no( */ yes(3);\nlet c = '\"'; yes(4);\n", 4],
  ["Java: text blocks and characters", "A.java", "String s = \"\"\"\n  no( \" no(\n  \"\"\"; yes(1);\nchar c = '\"'; yes(2); /** no( */\n", 2],
  ["Kotlin: code in a string", "a.kt", "val s = \"no( ${yes(\"no(\")} /* no(\"\nyes(2)\n", 2],
  ["Swift: code in a string", "a.swift", "let s = \"no( \\(yes(\"no(\")) no(\"\nyes(2)\n", 2],
  ["C#: verbatim and interpolated strings", "a.cs", "var p = @\"c:\\no(\\\"; yes(1);\nvar q = $\"no( {yes(2)} {{no(}}\"; yes(3);\nvar r = @\"a \"\"no(\"\" b\"; yes(4);\n", 4],
  ["C++: raw strings and digit separators", "a.cpp", "auto s = R\"x(no( )\" no()x\"; yes(1);\nint n = 1'000'000; yes(2);\n", 2],
  ["PHP: page text, code in a string, here-documents", "a.php", "<p>Don't no(</p>\n<?php\n$s = \"no( {$o->yes(1)} no(\"; # no(\n#[Attr(yes(2))]\n$t = <<<EOT\nno(\nEOT;\nyes(3); ?>\nno(\n", 3],
  ["Ruby: code in a string, =begin, here-documents", "a.rb", "s = \"no( #{yes(1)} no(\" # no(\n=begin\nno(\n=end\nq = <<~SQL\n  no(\nSQL\nyes(2)\nx =~ /no('/\nyes(3)\n", 3],
];
for (const [name, path, text, calls] of cases) test(`lexer: ${name}`, () => {
  const { code } = lex(path, text);
  assert.equal(code.length, text.length);
  assert.equal(code.split("\n").length, text.split("\n").length);
  assert.equal((code.match(/\bno\(/g) ?? []).length, 0, code);
  assert.equal((code.match(/\byes\(/g) ?? []).length, calls, code);
});

test("lexer: which lines begin inside a string or comment", () => {
  assert.deepEqual([...lex("a.py", "q = \"\"\"\nA\nB\n\"\"\"\nx = 1\n").inside], [1, 2, 3]);
  assert.deepEqual([...lex("a.js", "/* a\n b */\nx = `\n${y}\n`;\n").inside], [1, 3, 4]);
  assert.deepEqual(lex("a.md", "it's /* text").code, "it's /* text");
});
