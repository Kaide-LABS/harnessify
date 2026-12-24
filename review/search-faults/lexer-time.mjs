// Is the scanner linear? Each input is made at growing sizes; every run has its own process and a limit of 8 s. node lexer-time.mjs <src dir> [names...]
import { spawnSync } from "node:child_process"; import { fileURLToPath, pathToFileURL } from "node:url";
const K = 1024, rep = (s, n) => s.repeat(Math.max(1, Math.floor(n / s.length)));
const M = {
  "plain JavaScript": ["a.js", (n) => rep("function f(a) { return g(a, 'x', `y${a}`) / 2; } // z\n", n)],
  "one long line": ["a.js", (n) => rep("f(a,'x',`y${a}`)/2;", n)],
  "/* never closed": ["a.js", (n) => rep("a /* ", n)],
  "nested /* never closed (Rust)": ["a.rs", (n) => rep("/* ", n)],
  "one unclosed backtick, holes": ["a.js", (n) => "`" + rep("${a} ", n)],
  "nested open templates `${": ["a.js", (n) => rep("`${", n)],
  "unclosed holes ${ in one template": ["a.js", (n) => "`" + rep("${ ", n) + "`"],
  "unclosed holes (Kotlin)": ["a.kt", (n) => '"""' + rep("${ ", n) + '"""'],
  "f-string with open braces": ["a.py", (n) => '"""' + "x" + '"""\nf"""' + rep("{ ", n) + '"""'],
  "quotes and { in f-strings": ["a.py", (n) => rep("f'{", n)],
  "C# holes": ["a.cs", (n) => rep('$"{', n)],
  "Ruby heredocs never closed": ["a.rb", (n) => rep("x = <<~SQL\n", n)],
  "Ruby =begin never closed": ["a.rb", (n) => rep("=begin\n", n)],
  "comments before a slash": ["a.js", (n) => rep("/**/", n / 2) + rep("/ 1 ", n / 2)],
  "backslashes": ["a.js", (n) => "'" + rep("\\\\", n)],
  "Rust quotes": ["a.rs", (n) => rep("r#\"", n)],
  "C raw strings never closed": ["a.cpp", (n) => rep('R"(', n)],
  "PHP tags": ["a.php", (n) => rep("<?php ' ?>", n)],
  "regex slashes": ["a.js", (n) => rep("=/[", n)],
  "regex slashes 2": ["a.js", (n) => "=" + rep("/a[b]c\\", n)],
};
if (process.argv[2] === "--one") {
  const [, , , src, name, n] = process.argv; const { lex } = await import(pathToFileURL(`${src}/lexer.ts`).href); const [p, f] = M[name]; const t = f(Number(n));
  const t0 = performance.now(); lex(p, t); console.log((performance.now() - t0).toFixed(0));
} else {
  const names = process.argv.slice(3).length ? process.argv.slice(3) : Object.keys(M);
  for (const name of names) { const out = []; for (const n of [60, 90, 10 * K, 100 * K, 390 * K]) { const r = spawnSync(process.execPath, ["--no-warnings", fileURLToPath(import.meta.url), "--one", process.argv[2], name, String(n)], { encoding: "utf8", timeout: 8000 }); out.push(`${n < K ? `${n} B` : `${n / K} KB`}: ${r.status === 0 ? `${r.stdout.trim()} ms` : r.error ? "over 8 s" : `CRASH ${(/\w*Error.*/.exec(r.stderr) ?? [""])[0]}`}`); if (r.status !== 0 && n > K) break; } console.log(`${name.padEnd(36)} ${out.join(", ")}`); }
}
