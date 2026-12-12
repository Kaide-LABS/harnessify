import { test } from "node:test";
import assert from "node:assert/strict";
import { fixableDeclarationProblem, hasContractSection, isSharedFile, normaliseDeclaredPath, parseDeclaredFiles, pathsOverlap, planPartSplit } from "./part-split.ts";

function spec(partA: string, partB: string): string {
  return [
    "# Phase 1 spec",
    "",
    "## Goal",
    "Build the two helpers.",
    "",
    "## Part A (first agent)",
    partA,
    "",
    "## Part B (second agent)",
    partB,
    "",
    "## Acceptance-criteria mapping",
    "- AC1: slug",
  ].join("\n");
}

const A_FILES = "Files: src/slug.ts, src/slug.test.ts";
const B_FILES = "Files: src/clamp.ts, src/clamp.test.ts";

test("a spec with a Files line per part is read into one declaration per part", () => {
  const parsed = parseDeclaredFiles(spec(`${A_FILES}\nBuild slug.`, `${B_FILES}\nBuild clamp.`));
  assert.deepEqual(parsed, {
    ok: true,
    parts: [
      { letter: "A", files: ["src/slug.ts", "src/slug.test.ts"] },
      { letter: "B", files: ["src/clamp.ts", "src/clamp.test.ts"] },
    ],
  });
});

test("bullet, bold and semicolon forms of the Files line are read", () => {
  const parsed = parseDeclaredFiles(spec("- **Files:** `src/a.ts`; `src/a.test.ts`", "- Files: src/b.ts"));
  assert.deepEqual(parsed, {
    ok: true,
    parts: [
      { letter: "A", files: ["src/a.ts", "src/a.test.ts"] },
      { letter: "B", files: ["src/b.ts"] },
    ],
  });
});

test("a part with no Files line is undeclared, so the reading is refused", () => {
  const parsed = parseDeclaredFiles(spec(A_FILES, "Build clamp."));
  assert.equal(parsed.ok, false);
});

test("a part with two Files lines is refused", () => {
  const parsed = parseDeclaredFiles(spec(`${A_FILES}\nFiles: src/x.ts`, B_FILES));
  assert.equal(parsed.ok, false);
});

test("a part with an empty Files line is refused", () => {
  const parsed = parseDeclaredFiles(spec("Files:", B_FILES));
  assert.equal(parsed.ok, false);
});

test("a spec with no parts at all is refused", () => {
  assert.equal(parseDeclaredFiles("# Phase 1\nNo parts here.").ok, false);
});

test("up to four parts, A to D, are read", () => {
  const text = [
    "## Part A (first agent)", "Files: src/a.ts",
    "## Part B (second agent)", "Files: src/b.ts",
    "## Part C (third agent)", "Files: src/c.ts",
    "## Part D (fourth agent)", "Files: src/d.ts",
  ].join("\n");
  const parsed = parseDeclaredFiles(text);
  assert.equal(parsed.ok, true);
  if (parsed.ok) assert.deepEqual(parsed.parts.map((p) => p.letter), ["A", "B", "C", "D"]);
});

test("five parts (A to E) are read, and a sixth part (Part F) is refused, so the cap of five holds", () => {
  const five = ["A", "B", "C", "D", "E"].flatMap((l) => [`## Part ${l}`, `Files: src/${l.toLowerCase()}.ts`]);
  const reading = parseDeclaredFiles(five.join("\n"));
  assert.equal(reading.ok, true);
  assert.equal(reading.ok && reading.parts.length, 5);
  const six = parseDeclaredFiles([...five, "## Part F", "Files: src/f.ts"].join("\n"));
  assert.equal(six.ok, false);
  assert.match(six.ok ? "" : six.reason, /beyond Part E/);
});

test("parts that skip a letter, or repeat one, are refused", () => {
  const skipped = ["## Part A", "Files: src/a.ts", "## Part C", "Files: src/c.ts"].join("\n");
  const repeated = ["## Part A", "Files: src/a.ts", "## Part A", "Files: src/b.ts", "## Part B", "Files: src/c.ts"].join("\n");
  assert.equal(parseDeclaredFiles(skipped).ok, false);
  assert.equal(parseDeclaredFiles(repeated).ok, false);
});

test("a Files line in a later section is not read as part of a part", () => {
  const text = ["## Part A", "Files: src/a.ts", "## Notes", "Files: src/other.ts", "## Part B", "Files: src/b.ts"].join("\n");
  const parsed = parseDeclaredFiles(text);
  assert.deepEqual(parsed, { ok: true, parts: [{ letter: "A", files: ["src/a.ts"] }, { letter: "B", files: ["src/b.ts"] }] });
});

test("traversal paths are rejected: the whole reading is refused", () => {
  for (const bad of ["../secret.ts", "src/../../x.ts", "src/../../../etc/passwd"]) {
    const parsed = parseDeclaredFiles(spec(`Files: ${bad}`, B_FILES));
    assert.equal(parsed.ok, false, `${bad} is refused`);
  }
});

test("absolute, drive-letter, backslash and glob paths are refused", () => {
  for (const bad of ["/etc/passwd", "C:/x.ts", "C:\\x.ts", "src\\a.ts", "src/*.ts", "src/{a,b}.ts", "."]) {
    assert.equal(normaliseDeclaredPath(bad), null, `${bad} is refused`);
  }
});

test("a declared path is normalised: ./ and a trailing slash are dropped", () => {
  assert.equal(normaliseDeclaredPath("./src/a.ts"), "src/a.ts");
  assert.equal(normaliseDeclaredPath("src/lib/"), "src/lib");
  assert.equal(normaliseDeclaredPath("`src/a.ts`"), "src/a.ts");
});

test("the same file named by two parts overlaps", () => {
  assert.equal(pathsOverlap("src/a.ts", "src/a.ts"), true);
});

test("case is ignored when comparing paths", () => {
  assert.equal(pathsOverlap("src/Slug.ts", "src/slug.ts"), true);
  assert.equal(pathsOverlap("SRC/Lib/X.ts", "src/lib/x.ts"), true);
});

test("a folder overlaps any file inside it, with or without a trailing slash", () => {
  assert.equal(pathsOverlap("src/", "src/clamp.ts"), true);
  assert.equal(pathsOverlap("src/lib", "src/lib/deep/x.ts"), true);
  assert.equal(pathsOverlap("src/clamp.ts", "src"), true);
});

test("names that only share a prefix do not overlap", () => {
  assert.equal(pathsOverlap("src/a", "src/ab.ts"), false);
  assert.equal(pathsOverlap("src/slug.ts", "src/slug.test.ts"), false);
  assert.equal(pathsOverlap("src/slug.ts", "src/clamp.ts"), false);
});

test("a manifest or lockfile is shared, wherever it sits and in any case", () => {
  for (const shared of ["package.json", "packages/x/package.json", "Package-Lock.json", "pnpm-lock.yaml", "yarn.lock", "Cargo.lock", "go.sum"]) {
    assert.equal(isSharedFile(shared), true, `${shared} is shared`);
  }
  assert.equal(isSharedFile("src/slug.ts"), false);
});

test("two parts that touch disjoint files are split in parallel", () => {
  const plan = planPartSplit(spec(A_FILES, B_FILES));
  assert.equal(plan.parallel, true);
  if (plan.parallel) assert.deepEqual(plan.parts.map((p) => p.letter), ["A", "B"]);
});

test("four disjoint parts are split in parallel", () => {
  const text = [
    "## Part A", "Files: src/a.ts",
    "## Part B", "Files: src/b.ts",
    "## Part C", "Files: src/c.ts",
    "## Part D", "Files: src/d.ts",
  ].join("\n");
  assert.equal(planPartSplit(text).parallel, true);
});

test("parts that name the same file are built sequentially, with a reason", () => {
  const plan = planPartSplit(spec("Files: src/shared.ts", "Files: src/Shared.ts"));
  assert.equal(plan.parallel, false);
  if (!plan.parallel) assert.match(plan.reason, /overlap/i);
});

test("a folder named by one part and a file inside it in another is sequential", () => {
  const plan = planPartSplit(spec("Files: src/", "Files: src/clamp.ts"));
  assert.equal(plan.parallel, false);
});

test("a shared manifest in any part forces sequential, even when nothing else overlaps", () => {
  const plan = planPartSplit(spec("Files: src/a.ts, package.json", B_FILES));
  assert.equal(plan.parallel, false);
  if (!plan.parallel) assert.match(plan.reason, /shared/i);
});

test("an undeclared or unreadable list forces sequential", () => {
  assert.equal(planPartSplit(spec("Build slug.", B_FILES)).parallel, false);
  assert.equal(planPartSplit(spec("Files: ../escape.ts", B_FILES)).parallel, false);
});

test("a traversal path is never a route to parallel, even through the overlap check", () => {
  assert.equal(planPartSplit(spec("Files: ../a.ts", "Files: src/b.ts")).parallel, false);
});

test("a single part is sequential: there is nothing to run at once", () => {
  assert.equal(planPartSplit("## Part A\nFiles: src/a.ts").parallel, false);
});

test("a Windows short name (a ~ followed by a digit) in any segment is refused; a ~ before a letter is not", () => {
  for (const bad of ["src/SLUG~1.TS", "PROGRA~1/x.ts", "src/a/LONGNA~2/x.ts"]) {
    assert.equal(normaliseDeclaredPath(bad), null, `${bad} is refused`);
  }
  assert.equal(normaliseDeclaredPath("src/a~b.ts"), "src/a~b.ts");
});

test("a segment that ends in a dot or a space is refused", () => {
  for (const bad of ["src/a.ts.", "src/dir /x.ts", "src/dir./x.ts"]) {
    assert.equal(normaliseDeclaredPath(bad), null, `${bad} is refused`);
  }
});

test("names compare after Unicode NFC normalisation: the composed and decomposed forms are the same file", () => {
  const composed = "src/caf\u00e9.ts";
  const decomposed = "src/cafe\u0301.ts";
  assert.equal(normaliseDeclaredPath(decomposed), composed);
  assert.equal(pathsOverlap(composed, decomposed), true);
  assert.equal(planPartSplit(spec(`Files: ${composed}`, `Files: ${decomposed}`)).parallel, false);
});

test("tsconfig files and anything under runs/ or .osa/ are shared; other names that look alike are not", () => {
  for (const shared of ["tsconfig.json", "tsconfig.build.json", "packages/x/tsconfig.base.json", "runs/abc/PHASE_1.md", ".osa/config.json", "src/.osa/x.ts", "Runs/x.md"]) {
    assert.equal(isSharedFile(shared), true, `${shared} is shared`);
  }
  for (const own of ["src/tsconfig-helper.ts", "src/runs.ts", "src/osa.ts"]) {
    assert.equal(isSharedFile(own), false, `${own} is not shared`);
  }
});

test("a part that names a tsconfig or a file under .osa/ is built one after another", () => {
  assert.equal(planPartSplit(spec("Files: src/a.ts, tsconfig.json", B_FILES)).parallel, false);
  assert.equal(planPartSplit(spec("Files: src/a.ts", "Files: .osa/notes/x.md")).parallel, false);
});

test("the not-independent line forces a sequential build, with or without Files lines, also in emphasis", () => {
  const forms = ["Parts are not independent.", "  Parts are not independent.  ", "**Parts are not independent.**", "_Parts are not independent._", "- Parts are not independent."];
  for (const line of forms) {
    for (const md of [spec(`${A_FILES}\n${line}`, B_FILES), spec("Build slug.", `Build clamp.\n${line}`)]) {
      const plan = planPartSplit(md);
      assert.equal(plan.parallel, false, line);
      assert.match(plan.parallel ? "" : plan.reason, /says the parts are not independent/, line);
    }
  }
  assert.equal(planPartSplit(spec(`${A_FILES}\nIf needed, write "Parts are not independent." here.`, B_FILES)).parallel, true, "a mention inside a sentence is not the statement");
});

test("paths that differ only in letter case, or a folder holding the other part's file, build sequentially", () => {
  for (const [a, b] of [["Files: src/Slug.ts", "Files: src/slug.ts"], ["Files: src/lib", "Files: src/lib/clamp.ts"], ["Files: SRC/Lib/x.ts", "Files: src/lib"]] as const) {
    const plan = planPartSplit(spec(a, b));
    assert.equal(plan.parallel, false, `${a} | ${b}`);
    assert.match(plan.parallel ? "" : plan.reason, /overlap/, `${a} | ${b}`);
  }
});

test("hasContractSection: a heading with text under it counts; an empty one, a missing one and one inside a code fence do not", () => {
  assert.equal(hasContractSection("# Phase\n## Contract between parts\nPart A exports f().\n## Part A\nFiles: a.ts\n"), true);
  assert.equal(hasContractSection("### contract between parts:\n- f() is owned by A\n"), true);
  assert.equal(hasContractSection("## Contract between parts\n\n## Part A\nFiles: a.ts\n"), false);
  assert.equal(hasContractSection("## Part A\nFiles: a.ts\n"), false);
  assert.equal(hasContractSection("```\n## Contract between parts\nPart A exports f().\n```\n"), false);
});

test("fixableDeclarationProblem: a split spec with disjoint files and no contract section is fixable, with a reason that names the section", () => {
  const specNoContract = "## Part A\nFiles: src/a.ts\n## Part B\nFiles: src/b.ts\n";
  assert.match(fixableDeclarationProblem(specNoContract) ?? "", /Contract between parts/);
  assert.equal(fixableDeclarationProblem(`## Contract between parts\nA owns f().\n${specNoContract}`), null);
});
