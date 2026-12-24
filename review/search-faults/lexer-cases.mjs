// Hard cases for src/lexer.ts, per language. In every sample yes( is a call in code and no( is text (comment, string, regular expression).
// node lexer-cases.mjs <src dir>       BAD lines: "hidden" = real calls lost, "leaked" = text taken for code
import { pathToFileURL } from "node:url";
const { lex } = await import(pathToFileURL(`${process.argv[2]}/lexer.ts`).href);
const R = String.raw;
const C = [
  // JavaScript / TypeScript / JSX
  ["js", "nested templates, three deep", "x = `no(${a ? `no(${b ? `no(${yes(1)}` : ''}no(` : `no(`}no(`; yes(2)"],
  ["js", "object literal and braces in a template hole", "x = `${ {a:{b:yes(1)}}.a } no( } { ${yes(2)}`; yes(3)"],
  ["js", "string holding } in a template hole", "x = `${ f('}') + yes(1) } no(`; yes(2)"],
  ["js", "comment holding } in a template hole", "x = `${ /* } */ yes(1) } no(`; yes(2)"],
  ["js", "regex holding ` and } in a template hole", "x = `${ s.replace(/[`}]/g, yes(1)) } no(`; yes(2)"],
  ["js", "tagged template, escaped ${ and `", "x = sql`no( \\${no(1)} \\` no(`; yes(1)"],
  ["js", "division after )", "x = (a + b) / 2; y = yes(1) / 3; // no("],
  ["js", "division after ]", "x = a[0] / yes(1) / 2"],
  ["js", "division after }", "x = `${a}` / yes(1) / 2"],
  ["js", "division after a block-valued name and quote", "x = a / 2 + '\"' + yes(1) / 2 + '\"'"],
  ["js", "regex after ) of if", "if (x) /no('/.test(s); yes(1); // '"],
  ["js", "regex after ) of if, holding a quote and /*", "if (x) /[\"'`]/.exec(s);\nyes(1);\nconst q = '`';\nyes(2);"],
  ["js", "regex at start after }", "function f() {}\n/no(\"/.test(s); yes(1); // \""],
  ["js", "x++ / y", "z = x++ / yes(1) / 2"],
  ["js", "regex with a class holding /", "r = /[/'\"]no(/; yes(1)"],
  ["js", "regex with // inside class", "r = /[//]no(/; yes(1)"],
  ["js", "v flag nested classes", "r = /[[a-z]--[/]]no(/v; yes(1)"],
  ["js", "a < b regex-like comparison", "if (a < b / c && d > e / yes(1)) yes(2)"],
  ["js", "regex after => and in arguments", "a.map(x => /no('/.test(x)); b(/no(\"/, yes(1))"],
  ["js", "url in string and label:// comment", "switch (a) { case 1://no(\n yes(1) }"],
  ["js", "object key colon followed by // comment", "x = { a://no(it's\n yes(1) }"],
  ["js", "ts type annotation then comment", "let a: string;//no(\nyes(1)"],
  ["js", "apostrophe right after a word", "import a from'b';yes(1);export*from'no('"],
  ["js", "keyword glued to a string", "case'no(':yes(1)"],
  ["js", "line separator and CRLF", "x = 'no(\\\r\nno('; yes(1)\r\nyes(2)"],
  ["js", "hashbang", "#!/usr/bin/env node it's no(\nyes(1)"],
  ["js", "private field #x", "class A { #x = yes(1); get() { return this.#x + yes(2) } }"],
  ["js", "HTML entity, unclosed quote in JSX text", "const a = <p>5\" x 7\" {yes(1)} it's</p>;\nyes(2)"],
  ["js", "one quote in JSX text, call on the same line", "const a = <p>6\" {yes(1)} \"</p>; yes(2)"],
  ["js", "backtick in JSX text", "const a = <p>use ` here {yes(1)}</p>;\nconst b = `no(`;\nyes(2)"],
  ["js", "/* in JSX text", "const a = <p>text/* {yes(1)}</p>;\nyes(2);\n/* no( */\nyes(3)"],
  ["js", "// in JSX text", "const a = <p>a // b {yes(1)}</p>; yes(2)"],
  ["js", "JSX comment and attribute with '", "const a = <A t=\"it's no(\" u={yes(1)}>{/* no( */}{yes(2)}</A>"],
  ["js", "JSX multi-line attribute string", "const a = <A t=\"no(\n no(\" u={yes(1)} />"],
  ["js", "JSX closing tag then /", "const a = <A>{yes(1)}</A>; const b = c / yes(2)"],
  ["js", "generic arrow in ts", "const f = <T,>(x: T) => yes(x); const s = 'no('"],
  ["js", "unclosed template at the end", "yes(1); x = `oops ${yes(2)} \nyes(3)"],
  ["js", "unclosed template, a good one after", "yes(1);\nx = `oops;\nyes(2);\ny = `no(`;\nyes(3)"],
  ["js", "unclosed /*, a good one after", "yes(1);\n'a' + /* oops\nyes(2);"],
  // Python
  ["py", "nested f-strings (3.12, same quote)", "x = f\"no( {yes(f\"no( {yes(2)}\")} no(\"\nyes(3)"],
  ["py", "f-string format spec with nested hole", "x = f'{yes(1):{yes(2)}} no('; yes(3)"],
  ["py", "f-string {{ }} and dict", "x = f'{{no(}} { {\"a\": yes(1)}[\"a\"] }'; yes(2)"],
  ["py", "f-string {{{x}}}", "x = f'{{{yes(1)}}} no('; yes(2)"],
  ["py", "f-string lone hole with # in a string", "x = f\"{yes('#')} no(\"; yes(2)"],
  ["py", "raw string ending in backslash-quote", "x = r'no(\\'; yes(1)' ; yes(2)".replace("yes(1)' ;", "no(' ;")],
  ["py", "raw string with two backslashes", "x = r'no(\\\\'; yes(1)"],
  ["py", "prefix after a word character", "xf = 1; bar'no('".replace("bar'no('", "yes(1)")],
  ["py", "triple quote closed by four quotes", "x = \"\"\"no( \"a\"\"\"\"; yes(1)".replace('""""; ', '"""; ')],
  ["py", "adjacent strings and # in string", "x = 'no(#' \"no('\" ; yes(1) # no("],
  ["py", "unclosed triple quote at the end", "yes(1)\nx = '''oops\nyes(2)"],
  ["py", "unclosed quote in the middle", "x = 'oops\nyes(1)\ny = 'no('\nyes(2)"],
  ["py", "apostrophe in a comment", "# don't no(\nyes(1)\n# won't no("],
  ["py", "backslash continuation in string", "x = 'no(\\\nno('; yes(1)"],
  ["py", "t-string", "x = t'no( {yes(1)}'; yes(2)"],
  ["py", "multi-line hole in a triple f-string", "x = f'''no( {\n  yes(1)\n} no('''; yes(2)"],
  ["py", "keyword glued to a string", "x = 1 if'no('else yes(1)"],
  // Go
  ["go", "raw string with backslash at the end", "x := `no(\\`; yes(1)"],
  ["go", "runes: quote, backslash, unicode", R`a := '"'; b := '\\'; c := '\''; d := '\u00e9'; e := '\x00'; f := '\U0001F600'; yes(1); g := "no("`],
  ["go", "multi-byte runes", "a := '世'; b := '😀'; c := '\"'; yes(1)"],
  ["go", "unclosed raw string", "a := `oops\nyes(1)\n"],
  ["go", "/* in raw string, // in string", "a := `/*no(`; b := \"//no(\"; yes(1)"],
  // Rust
  ["rs", "lifetimes and labels beside chars", "fn f<'a, 'b>(x: &'a str, y: &'b u8) { 'l: loop { break 'l; } let c = 'a'; let d = '\"'; yes(1); let s = \"no(\"; }"],
  ["rs", "lifetime list that looks like a char", "fn f<'a,'b>(x: &'a u8) { yes(1) } fn g(y:&'b str) { yes(2) }"],
  ["rs", "impl<'a>'-like pairs", "type A = X<'a>; let q = 'b'; yes(1); let z: Y<'_>; yes(2)"],
  ["rs", "raw strings with two hashes", "let s = r##\"no( \"# no(\"##; yes(1)"],
  ["rs", "byte and c strings", "let s = b\"no(\\\"\"; let c = b'\"'; let d = b'\\''; let e = c\"no(\"; let f = cr#\"no(\"no(\"#; yes(1)"],
  ["rs", "deep nested comments", "/* no( /* no( /* no( */ no( */ no( */ yes(1)"],
  ["rs", "char escapes", R`let a = '\u{1F600}'; let b = '\\'; let c = '\n'; yes(1); let d = '{'; yes(2)`],
  ["rs", "doc comment with code fence and quote", "/// it's no( \"\n//! no(\nyes(1)"],
  ["rs", "raw identifier", "let r#type = yes(1); let s = \"no(\"; yes(2)"],
  ["rs", "string over lines with backslash", "let s = \"no( \\\n   no(\"; yes(1)"],
  ["rs", "unclosed string", "let s = \"oops;\nyes(1);\n"],
  ["rs", "unclosed string, then good strings after", "let s = \"oops;\nyes(1);\nlet t = \"no(\";\nyes(2);\n"],
  // Java
  ["java", "text block with escaped triple quote", "s = \"\"\"\n no( \\\"\"\" no(\n \"\"\"; yes(1);"],
  ["java", "char and unicode escape", R`char c = '\''; char d = '\u0022'; char e = '"'; yes(1); s = "no(";`],
  // Kotlin / Scala
  ["kt", "raw string with ${} and quotes", "val s = \"\"\"no( \"${yes(1)}\" no(\"\"\"; yes(2)"],
  ["kt", "raw string that ends in four quotes", "val s = \"\"\"no(\"\"\"\"; yes(1)"],
  ["kt", "nested comment", "/* no( /* no( */ no( */ yes(1)"],
  ["scala", "symbol and type-variable quote", "val s = 'abc; yes(1); val c = '\"'; yes(2)"],
  // Swift
  ["swift", "raw string #\"\"#", "let s = #\"no( \" no(\"#; yes(1)"],
  ["swift", "nested interpolation", "let s = \"no( \\(yes(\"no( \\(yes(2)) no(\")) no(\"; yes(3)"],
  ["swift", "multi-line string", "let s = \"\"\"\nno( \"no(\" \\(yes(1))\n\"\"\"; yes(2)"],
  // C#
  ["cs", "raw string with 4 quotes", "var s = \"\"\"\"no( \"\"\" no(\"\"\"\"; yes(1);"],
  ["cs", "$$ raw string", "var s = $$\"\"\"{no(} {{yes(1)}} no(\"\"\"; yes(2);"],
  ["cs", "verbatim path ending in backslash", "var p = @\"c:\\no(\\\"; yes(1);"],
  ["cs", "interpolated with format and nested string", "var p = $\"no( {yes(1):N2} {(a ? \"no(\" : \"\")}\"; yes(2);"],
  ["cs", "preprocessor with apostrophe", "#region it's no\nyes(1);\n#endregion"],
  ["cs", "char", R`var c = '\''; var d = '"'; yes(1); var e = "no(";`],
  // C / C++
  ["c", "line continued in a // comment", "// no( \\\n no(\nyes(1);"],
  ["c", "#error with an apostrophe", "#error don't no\nyes(1);\nchar c = '\"'; yes(2);"],
  ["c", "string continued with a backslash", "char*s = \"no( \\\n no(\"; yes(1);"],
  ["c", "prefix strings L u8 and wide chars", "auto s = L\"no(\"; auto c = L'\"'; auto d = u8\"no(\"; yes(1);"],
  ["c", "multi-character literal", "int x = 'abcd'; int y = '\"no('; yes(1);"],
  ["c", "digit separators", "int n = 0xFF'FF + 1'000; char c = '\"'; yes(1);"],
  ["c", "raw string with a prefix", "auto s = u8R\"(no( \" no()\"; yes(1); auto t = LR\"x(no()x\"; yes(2);"],
  // PHP
  ["php", "?> inside a string", "<?php $a = '?>'; yes(1); $b = \"no(\"; yes(2);"],
  ["php", "?> inside a comment ends php", "<?php // it's no( ?> no( <?php yes(1);"],
  ["php", "?> inside a block comment", "<?php /* no( ?> no( */ yes(1);"],
  ["php", "nowdoc and heredoc with a call after", "<?php $a = <<<'EOT'\nno( it's\nEOT; yes(1); $b = <<<\"X\"\n no(\n X; yes(2);"],
  ["php", "heredoc as an argument", "<?php f(<<<EOT\nno(\nEOT, yes(1));"],
  ["php", "<?xml in a string", "<?php $x = '<?xml no( ?>'; yes(1);"],
  ["php", "${} in a string", "<?php $x = \"no( ${yes(1)} no(\"; yes(2);"],
  ["php", "short tag and html apostrophes", "<p>it's</p><?= yes(1) ?> don't <?= yes(2) ?>"],
  ["php", "attribute", "<?php #[A(yes(1))]\nfunction f() {} # no("],
  // Ruby
  ["rb", "%w %q %Q literals", "a = %w[no( it's]\nb = %q(no( ' no()\nyes(1)"],
  ["rb", "a quote in %q", "a = %q{it's}\nyes(1)\nb = 'no('\nyes(2)"],
  ["rb", "#{} nested with quotes", "a = \"no( #{yes(\"no( #{yes(2)}\")} no(\"\nyes(3)"],
  ["rb", "heredoc with method and more args", "foo(<<~SQL, yes(1))\n no( it's\nSQL\nyes(2)"],
  ["rb", "bare heredoc <<SQL", "x = <<SQL\nno( it's\nSQL\nyes(1)\n"],
  ["rb", "two heredocs on a line", "f(<<~A, <<~B)\nno(\nA\nno( it's\nB\nyes(1)"],
  ["rb", "?' character literal", "a = ?'\nyes(1)\nb = 'no('\nyes(2)"],
  ["rb", "division and regex", "x = a / yes(1) / 2; y =~ /no('/; yes(2)"],
  ["rb", "regex after a method name", "s.gsub /no('/, yes(1)\nyes(2)"],
  ["rb", "$' and $\" globals", "a = $'\nyes(1)\nb = 'no('\nyes(2)"],
  ["rb", "single quote across lines after an unclosed one", "# fine\na = 'oops\nyes(1)\n"],
  ["rb", "#{} inside a regex and __END__", "x = /no(#{yes(1)}/\n__END__\nno( it's"],
];
let bad = 0;
const count = (s, r) => (s.match(r) ?? []).length;
const only = process.argv[3];
for (const [ext, name, t] of C) {
  if (only && ext !== only) continue;
  let code; try { code = lex(`a.${ext === "js" ? "jsx" : ext}`, t).code; } catch (e) { bad++; console.log(`BAD ${ext}: ${name}: throws ${e.message}`); continue; }
  const y = count(t, /\byes\(/g), gy = count(code, /\byes\(/g), n = count(code, /\bno\(/g);
  const shape = code.length !== t.length || code.split("\n").length !== t.split("\n").length;
  if (gy !== y || n > 0 || shape) { bad++; console.log(`BAD ${ext}: ${name}: hidden ${y - gy} of ${y}, leaked ${n}${shape ? ", SHAPE CHANGED" : ""}`); }
}
console.log(`${bad} of ${C.length} cases wrong`);
