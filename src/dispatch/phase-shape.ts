// How many builder turns and parts a phase gets, and the wording every prompt that writes, rewrites or builds a phase takes from that, so the
// counts cannot drift apart. Pure.

import { MAX_PARTS } from "../domain/part-limits.ts";

export interface PhaseShape {
  readonly builderTurns: 1 | 2;
  readonly parts: 1 | 2;
  /**
   * The most parts the spec may have, set only when it is above 2 (`build.parallel.enabled` with `build.parallel.maxParts` 3 to 5, full level). The spec then
   * has 2 to `maxParts` parts, and the author is told to use the fewest that fit. Absent = exactly the `parts` above, as before.
   */
  readonly maxParts?: number;
  /** Parallel parts are enabled and the level is not light: the spec must declare each part's files, or say the parts are not independent. */
  readonly requireFiles: boolean;
  /**
   * `build.parallel.similarSizedParts` (on unless set false), only with `requireFiles`: the author is told to make the parts about the same size and how to
   * judge that (see {@link balanceLines}). Absent = the rules are exactly what they were.
   */
  readonly balanced?: boolean;
  /**
   * `build.parallel.interfaceSplit` (off unless set true), only with `requireFiles`: the author may split dependent parts when the contract writes the interface
   * down (see {@link interfaceLines}). Absent = the rules are exactly what they were.
   */
  readonly interfaces?: boolean;
}

export function phaseShape(input: { level: "light" | "full"; parallelEnabled: boolean; maxParts?: number; balanced?: boolean; interfaceSplit?: boolean }): PhaseShape {
  if (input.level === "light") return { builderTurns: 1, parts: 1, requireFiles: false };
  const many = input.parallelEnabled && input.maxParts !== undefined && input.maxParts > 2 ? Math.min(input.maxParts, MAX_PARTS) : null;
  return {
    builderTurns: 2,
    parts: 2,
    requireFiles: input.parallelEnabled,
    ...(many !== null ? { maxParts: many } : {}),
    ...(input.parallelEnabled && input.balanced === true ? { balanced: true } : {}),
    ...(input.parallelEnabled && input.interfaceSplit === true ? { interfaces: true } : {}),
  };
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

/** The letters of the parts a spec of up to `maxParts` parts may use, as a phrase: "Part A, Part B and Part C". */
function partsPhrase(maxParts: number): string {
  const names = ["A", "B", "C", "D", "E"].slice(0, maxParts).map((l) => `Part ${l}`);
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1] ?? ""}`;
}

/**
 * The part-count rule for a spec that may have 3 to 5 parts: the fewest that fit, and a part only for work that stands on its own. Empty when the shape
 * allows no more than two parts.
 */
export function manyPartsLines(shape: Pick<PhaseShape, "maxParts">): readonly string[] {
  const max = shape.maxParts;
  if (max === undefined || max <= 2) return [];
  return [
    `- NUMBER OF PARTS: write 2 parts, or up to ${String(max)} (${partsPhrase(max)}, in order from A with no gaps; a part after B is headed '## Part C (third agent)', '## Part D (fourth agent)', and so on).`,
    "  Use the FEWEST parts the work needs. Two is the normal answer. Add another part only when ALL of these hold: it has its own files and its own tests; it can be built",
    "  without the other parts' code (only names in the contract are shared); and it is about as large as the others, because the build takes as long as the largest part.",
    `  Never split work just to reach ${String(max)} parts or to keep more builders busy: every extra part is another builder that must read the whole spec, another reviewer and another seam in the`,
    "  contract (every pair of parts that share a name needs it in the contract), so work that belongs together stays in one part. When in doubt, use fewer parts.",
  ];
}

/**
 * The size rule for the parts of a spec (`build.parallel.similarSizedParts`). The build takes as long as its slowest part, so unequal parts waste the time of
 * the others; the rule says how to judge size, what to move, and when to stop, so that it never makes the author invent work or break independence.
 */
export function balanceLines(): readonly string[] {
  return [
    "- PART SIZE: the build takes as long as its slowest part, so make the parts about the same size. Judge a part's size as the number of files it creates or changes plus the lines of code and",
    "  tests it needs (a rough count is enough). When the largest part is more than about 1.3 times the smallest, move a whole file, function or group of tests from the larger part to the smaller",
    "  one, but ONLY if that keeps every part's own 'Files:' and own tests, adds nothing to the contract, and needs no file that both parts change. If it cannot be done that way, keep the uneven split:",
    "  never add a part, split one file in two, or invent work just to even the parts out, and never turn independent parts into 'Parts are not independent.' for this reason.",
  ];
}

/**
 * The rule that lets the author split dependent parts (`build.parallel.interfaceSplit`): rule (c), the exact format of an interface block, and what is refused.
 * It is added after the other rules, and {@link INTERFACE_REWORDS} change the two lines of (b) that would contradict it.
 */
export function interfaceLines(): readonly string[] {
  return [
    "- INTERFACES (c): parts may also depend on each other, but ONLY when the spec writes the dependency down completely, so that the consuming part can be built and tested while the",
    "  providing part is still being built, without its code. Put one block per providing part and file inside the '## Contract between parts' section (not inside a part), exactly like this:",
    "      ### Interface: Part A provides to Part B",
    "      Provider: Part A",
    "      Consumer: Part B          (or 'Part B, Part C')",
    "      File: src/store.js        (one file of the provider's own 'Files:' line)",
    "      Relies on: signature only",
    "      Exports:",
    "      - `export function load(filePath: string): Promise<{ nextId: number, notes: Note[] }>` throws: rejects with CorruptNotesError when the file is not valid notes JSON; rejects with the file system error otherwise",
    "  Every export is ONE backticked declaration that starts with 'export' and function, class, const, let, var, interface, type or enum, with the name; every parameter has a type, every function a return type, every",
    "  const a type, every class or interface its members with the same kind of types (an error class may be 'export class X extends Error {}'), then 'throws:' and what it throws or rejects with ('throws: none' when nothing).",
    "  The file must be a JavaScript or TypeScript file (.js .mjs .cjs .jsx .ts .mts .cts .tsx). Define any type you name (for example Note) in a line under the block.",
    "  'Relies on: signature only' means the consuming part's code and its tests pass against a fake of the provider that does anything the signatures allow. If the consuming part's tests must assert what the providing",
    "  part DOES (its behaviour, not its signature), the interface is not enough: use (b). Also use (b) when the parts depend on each other both ways (A uses B and B uses A: move the shared piece into one part), or",
    "  when both parts must change one file. A chain is fine (B uses A, C uses B) and so is one provider with several consumers. Design the consumer's tests so that they use a stub or fake of the provider that lives in the",
    "  consumer's own files, and say so in the consumer's section.",
    "  An interface is REFUSED, and the parts are then built one after another, when a block lacks Provider, Consumer, File, 'Relies on: signature only' or exports; when a parameter, return value or constant has no type or the",
    "  type is any, unknown, object, Function or {}; when an export has no 'throws:'; when the text says 'etc', 'and so on', 'as needed', 'TBD', 'see Part A', 'as described' or '...'; when the file is not the provider's own;",
    "  or when the dependencies form a cycle. Nothing else is shared between parts than what these blocks list.",
  ];
}

/** The lines of {@link FILES_DECLARATION_RULES} that contradict rule (c), and what they say instead when a spec may use interfaces. */
const INTERFACE_REWORDS: readonly (readonly [string, string])[] = [
  [
    "  (b) otherwise, write this line on its own:",
    "  (b) otherwise (also when no interface can be written down for what the parts share), write this line on its own:",
  ],
  [
    "      Use (b) ONLY when one part truly needs the other's code or both must change the same file. Never use it just because the parts belong to one feature.",
    "      Use (b) ONLY when one part truly needs the other's code beyond its signature, or both must change the same file, or the parts depend on each other both ways. Never use it just because the parts belong to one feature, and never when a complete interface (c) would let both be built at once.",
  ],
];

/**
 * {@link FILES_DECLARATION_RULES} for a shape: the same rules, worded for "the parts" instead of "the two parts" when the spec may have more than two,
 * followed by {@link manyPartsLines}. For any other shape it is the constant itself. Empty when the shape needs no `Files:` declaration.
 */
export function declarationRules(shape: Pick<PhaseShape, "requireFiles" | "maxParts" | "balanced" | "interfaces">): readonly string[] {
  if (!shape.requireFiles) return [];
  const many = manyPartsLines(shape);
  const balance = shape.balanced === true ? balanceLines() : [];
  const interfaces = shape.interfaces === true;
  if (many.length === 0 && !interfaces) return balance.length === 0 ? FILES_DECLARATION_RULES : [...FILES_DECLARATION_RULES, ...balance];
  const reword = (line: string): string =>
    line
      .replace("the two parts may be built", "the parts may be built")
      .replace("path of the other part (letter case", "path of any other part (letter case")
      .replace("that one part provides and the other part uses", "that one part provides and another part uses");
  const withInterfaces = (line: string): string => INTERFACE_REWORDS.reduce((text, [from, to]) => (text.startsWith(from) ? to + text.slice(from.length) : text), line);
  const base = many.length === 0 ? FILES_DECLARATION_RULES : FILES_DECLARATION_RULES.map(reword);
  return [...(interfaces ? base.map(withInterfaces) : base), ...many, ...(interfaces ? interfaceLines() : []), ...balance];
}

/** What the reviewer is told about the next phase's spec. */
export function nextPhasePartLines(shape: Pick<PhaseShape, "parts" | "requireFiles" | "maxParts" | "balanced" | "interfaces">): readonly string[] {
  if (shape.parts === 1) {
    return [
      "The next phase is built by ONE builder turn: write its spec as exactly one part that describes the whole phase, with its own deliverables " +
        "and tests, and with no '## Part A' or '## Part B' headings.",
    ];
  }
  return [
    shape.maxParts !== undefined && shape.maxParts > 2
      ? "The next phase is built in 2 to " + String(shape.maxParts) + " parts: split its spec into '## Part A (first agent)' and '## Part B (second agent)' and, only where the rules below allow it, further parts, each with its own " +
        "concrete deliverables and tests."
      : "The next phase is built in two parts: split its spec into '## Part A (first agent)' and '## Part B (second agent)', each with its own " +
        "concrete deliverables and tests.",
    ...declarationRules(shape),
  ];
}
