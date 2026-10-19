// Replies for the spec-chain steps (WS9), shared by the chain's own tests and by the pipeline fixtures' fake model.

export interface ChainFakeOptions {
  /** The verdict of each audit, in order (default: one CLEAR-TO-SHIP). After the list is used up the last one repeats. */
  readonly verdicts?: readonly string[];
  /** Replaces the Ultimate PRD for a pass (1 = first Step 7 call, 2 = after a reposition). */
  readonly ultimate?: (pass: number) => string;
  /** Replaces Step 6's reply. */
  readonly lateral?: (count: number) => string;
  /** Replaces the Verdict section's text of the gate (for the unparseable-verdict tests). */
  readonly verdictSection?: (verdict: string) => string;
  /** Purposes ("spec-chain:step8") whose call fails as if the provider were down. */
  readonly fail?: ReadonlySet<string>;
  /** "spec-chain:step7@claude-code" -> failureKind: that provider's call for that step fails (e.g. "no_output" = silent past the first-output window). */
  readonly failOn?: ReadonlyMap<string, string>;
}

export const lateralReply = (count: number): string =>
  Array.from({ length: count }, (_, i) => `=== LATERAL_PRD_v${String(i + 1)} ===\n# Lateral approach ${String(i + 1)}\n\n**The Concept:** approach ${String(i + 1)} counts words ${["by streaming each file", "with a single in-memory pass", "through a worker pipeline", "via a plugin per file type"][i % 4] ?? "differently"} so the bottleneck is solved in a different shape.\n\n**The Architecture:** reader -> counter -> printer, wired as variant ${String(i + 1)}.\n\n**Phase 1 Execution Spec:** build the counter for variant ${String(i + 1)}.`).join("\n\n");

export const ultimatePrd = (marker = "FIRST-PASS"): string => `# Ultimate PRD (${marker})

## Thesis
The strongest path for a small word counter is a single-pass in-memory reader with a streaming fallback, because the locked PRD wants small files and exact counts (${marker}). This is justified by the Node.js documentation and the research report.

## System Map
reader (fs.readFile) -> tokenizer (split on whitespace) -> counter (Map) -> printer (stdout). Errors for missing files are reported per file and never stop the other files.

## State-of-the-Art Justification
Node's fs and stream modules are documented at https://example.org/docs-node-js ; the approach follows the documented streaming-fallback pattern.

## Build Context
Node.js CLI, ES modules, no dependencies. Layout: src/wordcount.js, test/wordcount.test.js, README.md. Conventions: node:test, exit code 0 on success.

## Execution Spec
Goal: a command-line word counter that prints the word count per file and a total.

## Part A (first agent)
Implement countWords(text) and the CLI entry point in src/wordcount.js that reads each file named on the command line and prints "name: count". Add the core unit tests in test/wordcount.test.js covering empty input, multiple spaces and newlines.

## Part B (second agent)
Add edge-case tests (missing file, directory, unreadable file), error handling that reports the problem and continues with the remaining files, an integration test that runs the CLI as a child process, and the README with usage examples.

## Acceptance-criteria mapping
AC1 -> Part A (CLI prints the count), AC2 -> Part B (missing file reported, run continues).

## Documentation sources
- https://example.org/docs-node-js

TOTAL_PHASES: 2
`;

export const gateReply = (verdict: string, section?: (v: string) => string): string => `# 1F Validation Gate — Word counter

## 1F.0 Implicit Assumption Extraction
Implicit Claim 1: Node's fs module can read a small text file whole.

## 1F.1 Explicit Claim Extraction
Explicit Claim 1: The Node.js documentation describes fs.readFile.

## 1F.2 Source-Ranked Verification
Implicit Claim 1: ✅ verified — https://nodejs.org/api/fs.html "fs.readFile asynchronously reads the entire contents of a file."
Explicit Claim 1: ✅ verified — https://nodejs.org/api/fs.html

## 1F.3 Five-Minute Contradiction Simulation
Premise: small files are read whole. A domain expert opens the fs docs first; no contradiction found in 2 minutes.

## Latent Bottleneck Inventory
None beyond the locked PRD.

## Spec Delta
No edits needed.

## Verdict
${section !== undefined ? section(verdict) : `${verdict}\nThe plan rests on documented behaviour, so it can be built as written.`}
`;

/** The fake model's reply to one chain call. `state` carries the per-run counters. */
export function chainReply(purpose: string, prompt: string, o: ChainFakeOptions, state: { step7: number; step8: number }): string {
  if (purpose === "spec-chain:step6") {
    const count = [...prompt.matchAll(/^=== LATERAL_PRD_v(\d+) ===$/gm)].length;
    return (o.lateral ?? lateralReply)(Math.max(1, count));
  }
  if (purpose === "spec-chain:step7") {
    state.step7 += 1;
    return (o.ultimate ?? ((p: number) => ultimatePrd(p === 1 ? "FIRST-PASS" : "REPOSITIONED")))(state.step7);
  }
  state.step8 += 1;
  const list = o.verdicts ?? ["CLEAR-TO-SHIP"];
  return gateReply(list[Math.min(state.step8 - 1, list.length - 1)] as string, o.verdictSection);
}
