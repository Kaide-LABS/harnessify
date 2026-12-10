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

/** The one-line reason an author gives under {@link NOT_INDEPENDENT_LINE}. A statement with this line is respected as it is; one without it is asked about once. */
export const NOT_INDEPENDENT_REASON_LABEL = "Reason:";

/** The heading of the section where a spec with two parts that are built at once lists what the parts share. */
export const CONTRACT_HEADING = "## Contract between parts";

/** The `Files:` or not-independent requirement, for every prompt that writes or rewrites a spec whose parts may be built at once. */
export const FILES_DECLARATION_RULES: readonly string[] = [
  "- PARTS AND FILES: the two parts may be built at the same time in separate copies of the repository. Do exactly ONE of these:",
  "  (a) independent parts: each part can be built and tested without the other's code (names and shapes they share go in the contract below), each holds its own tests and docs, and each '## Part X' section has exactly one line",
  "      'Files: <comma-separated repo-relative paths>' naming, on that one line, ONLY the files the part will create or change. No path of one part",
  "      may be the same as, contain or sit inside a path of the other part (letter case is ignored). Two modules that call nothing of each other are independent.",
  `  (b) otherwise, write this line on its own: ${NOT_INDEPENDENT_LINE}  and, on the next line, '${NOT_INDEPENDENT_REASON_LABEL} <one line saying why>'.`,
  "      Use (b) ONLY when one part truly needs the other's code or both must change the same file. Never use it just because the parts belong to one feature.",
  "      A shared setup change is NOT a reason for (b). Keep the module style, test runner and settings the repository already has, so neither part has to edit a manifest",
  "      or config: for example, when package.json has no 'type' of 'module' and the new files need ES modules, name them .mjs instead of changing package.json.",
  "- SHARED FILES: never name package.json (or any manifest or lockfile), a tsconfig*.json, or anything under runs/ or .osa/ in either 'Files:' line. A file that",
  "  already exists in the repository and needs no change must simply not be listed (do not list a file only because the part reads or imports it).",
  "- A 'Files:' path is refused if it is absolute, has a drive letter, a backslash, a '..' segment or a glob, or is the repository root. Naming a",
  "  manifest, a lockfile, a tsconfig*.json or any path under runs/ or .osa/ forces the parts to be built one after another, as does any refusal.",
  "- Only when the parts are not independent, or must be built one after another: put the core implementation in Part A and what depends on it in Part B.",
  `- CONTRACT: when the parts are independent (a), the spec MUST also have a '${CONTRACT_HEADING}' section of its own (not inside a part). It lists EVERY name,`,
  "  function or class signature, module export, file format, CLI flag or data shape that one part provides and the other part uses, and says which part",
  "  owns each one. Each builder works alone in its own copy of the repository and builds against this section exactly, so a name or shape that is not in it will not match.",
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
