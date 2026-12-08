// How many builder turns and parts a phase gets, and the wording every prompt that writes, rewrites or builds a phase takes from that, so the
// counts cannot drift apart. Pure.

export interface PhaseShape {
  readonly builderTurns: 1 | 2;
  readonly parts: 1 | 2;
  /** Parallel parts are enabled and the level is not light: the spec must declare each part's files, or say the parts are not independent. */
  readonly requireFiles: boolean;
}

export function phaseShape(input: { level: "light" | "full"; parallelEnabled: boolean }): PhaseShape {
  if (input.level === "light") return { builderTurns: 1, parts: 1, requireFiles: false };
  return { builderTurns: 2, parts: 2, requireFiles: input.parallelEnabled };
}

/** The shape a caller that says nothing gets: two parts and no `Files:` requirement. */
export const DEFAULT_PHASE_SHAPE: PhaseShape = phaseShape({ level: "full", parallelEnabled: false });

/** The line a spec writes, on its own, when its parts depend on each other. `planPartSplit` then builds them one after another. */
export const NOT_INDEPENDENT_LINE = "Parts are not independent.";

/** The `Files:` or not-independent requirement, for every prompt that writes or rewrites a spec whose parts may be built at once. */
export const FILES_DECLARATION_RULES: readonly string[] = [
  "- PARTS AND FILES: the two parts may be built at the same time in separate copies of the repository. Do exactly ONE of these:",
  "  (a) independent parts: neither part depends on the other, each holds its own tests and docs, and each '## Part X' section has exactly one line",
  "      'Files: <comma-separated repo-relative paths>' naming, on that one line, everything the part may create or change. No path of one part may",
  "      be the same as, contain or sit inside a path of the other part (letter case is ignored).",
  `  (b) otherwise, write this line on its own: ${NOT_INDEPENDENT_LINE}`,
  "- A 'Files:' path is refused if it is absolute, has a drive letter, a backslash, a '..' segment or a glob, or is the repository root. Naming a",
  "  manifest, a lockfile, a tsconfig*.json or any path under runs/ or .osa/ forces the parts to be built one after another, as does any refusal.",
  "- Only when the parts are not independent, or must be built one after another: put the core implementation in Part A and what depends on it in Part B.",
];

/** What the reviewer is told about the next phase's spec. */
export function nextPhasePartLines(shape: Pick<PhaseShape, "parts" | "requireFiles">): readonly string[] {
  if (shape.parts === 1) {
    return [
      "The next phase is built by ONE builder turn: write its spec as exactly one part that describes the whole phase, with its own deliverables " +
        "and tests, and with no '## Part A' or '## Part B' headings.",
    ];
  }
  return [
    "The next phase is built in two parts: split its spec into '## Part A (first agent)' and '## Part B (second agent)', each with its own " +
      "concrete deliverables and tests.",
    ...(shape.requireFiles ? FILES_DECLARATION_RULES : []),
  ];
}
