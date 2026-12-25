// Time must grow in step with the size of the input: a line or a file made to be slow must not be able to hang `measure`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { memory, put, repo, size } from "./testkit.ts";

/** Lines made to be slow for a careless pattern, `n` characters long. */
const SLOW: Record<string, (n: number) => string> = {
  letters: (n) => "a".repeat(n),
  spaces: (n) => `a${" ".repeat(n)}b`,
  "if else if": (n) => "if else if ".repeat(n / 11),
  "imports and quotes": (n) => `import ${"' from use ".repeat(n / 11)}`,
  "question marks": (n) => "?".repeat(n),
  "question colon": (n) => "?a:b ".repeat(n / 5),
  "for heads": (n) => "for (".repeat(n / 5),
  "for spaces": (n) => `for${" ".repeat(n)}`,
  "open brackets": (n) => `[${"[".repeat(n)}`,
  "escaped quotes": (n) => `"${'\\"'.repeat(n / 2)}`,
  quotes: (n) => `"'`.repeat(n / 2),
  "triple quotes": (n) => `x"""'''`.repeat(n / 7),
  "comment blocks": (n) => "/**/".repeat(n / 4),
  "eval calls": (n) => "eval(".repeat(n / 5),
  "eval strings": (n) => `eval("a`.repeat(n / 7),
  "stubs in strings": (n) => `"throw '" todo!( `.repeat(n / 16),
  "stubs after quotes": (n) => `"a" todo!( `.repeat(n / 11),
  "digests": (n) => `sha: ${"a".repeat(40)} `.repeat(n / 46),
  "import dots": (n) => `import "/tests/${"a.".repeat(n / 2)}"`,
  "runs of 39": (n) => `${"a".repeat(39)} `.repeat(n / 40),
  "commas": (n) => ",".repeat(n),
  "mixed scripts": (n) => "日a".repeat(n / 2),
  "marks": (n) => "\u0301".repeat(n),
  "semicolons": (n) => "; ".repeat(n / 2),
  "short lines": (n) => "a\n".repeat(n / 2),
  "distinct lines": (n) => Array.from({ length: n / 8 }, (_, i) => (1_000_000 + i).toString(36)).join("\n"),
  "import lines": (n) => 'import "./tests/a.b.c.d.e";\n'.repeat(n / 28),
  "sections": (n) => "[a.dependencies.b\n".repeat(n / 18),
};

test("time grows in step with the length of the input, for every kind of slow line in every kind of file", () => {
  const timed = (make: (n: number) => string, n: number): number => {
    const text = make(n);
    const old = `${text.slice(0, text.length / 2)}\nend`;
    const t = performance.now();
    memory({ "a.ts": old, "b.py": old, "tests/c.ts": old, "Cargo.toml": old, "go.mod": old, "requirements.txt": old, "package.json": old, "d.html": old }, { "a.ts": text, "b.py": text, "tests/c.ts": text, "Cargo.toml": text, "go.mod": text, "requirements.txt": text, "package.json": text, "d.html": text });
    return performance.now() - t;
  };
  timed(SLOW.letters as (n: number) => string, 50_000);
  for (const [name, make] of Object.entries(SLOW)) {
    const small = timed(make, 30_000);
    let large = timed(make, 240_000);
    // One pause of a machine that runs other tests beside this one is not the time of the code: the best of three counts. What is slow by itself is slow each time.
    for (let again = 0; again < 2 && large >= 24 * small + 1000; again++) large = Math.min(large, timed(make, 240_000));
    if (process.env.SHOW) console.log(name, Math.round(small), Math.round(large));
    // Eight times the input: in step is 8, squared would be 64. The constant allows for a busy machine.
    assert.ok(large < 24 * small + 1000, `${name}: ${small} ms, then ${large} ms`);
  }
});

test("time and files: many small files, and a file at the largest size that is read", () => {
  const dir = repo({});
  put(dir, Object.fromEntries(Array.from({ length: 2000 }, (_, i) => [`d${i % 50}/f${i}.ts`, `let v${i} = ${i};\n`])));
  let t = performance.now();
  assert.equal(size(dir).counted, 10_000);
  assert.ok(performance.now() - t < 20_000);
  for (const text of ["a = '\\'b';".repeat(490_000), `"${'\\"'.repeat(2_400_000)}`, "x\n".repeat(2_400_000)]) {
    t = performance.now();
    memory({}, { "b.py": text });
    assert.ok(performance.now() - t < 60_000);
  }
});
