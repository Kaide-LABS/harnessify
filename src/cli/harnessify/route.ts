export type Verb = "watch" | "status" | "resume" | "cancel";

export const VERBS: readonly Verb[] = ["watch", "status", "resume", "cancel"];

const ALLOWED_FLAGS: Readonly<Record<Verb, readonly string[]>> = {
  watch: ["--json", "--notify"],
  status: ["--json"],
  resume: ["--accept-risky"],
  cancel: [],
};

const RUN_ID_RE = /^[A-Za-z0-9_-]{1,100}$/;

export function isVerb(word: string | undefined): word is Verb {
  return word !== undefined && (VERBS as readonly string[]).includes(word);
}

export function isValidRunId(id: string): boolean {
  return RUN_ID_RE.test(id);
}

/**
 * Routed when argv[0] is a verb, a run id follows that does not start with "-", and every later word starts with "-". Which flags are
 * allowed is checked by parseVerb (an unknown or repeated flag is a usage error), so a verb-shaped command never falls through to a build.
 */
export function isHarnessifyCommand(argv: readonly string[]): boolean {
  if (!isVerb(argv[0])) return false;
  if (argv.length < 2) return false;
  if ((argv[1] as string).startsWith("-")) return false;
  return argv.slice(2).every((w) => w.startsWith("-"));
}
export type ParsedVerb =
  | { readonly kind: "verb"; readonly verb: Verb; readonly runId: string; readonly json: boolean; readonly notify: boolean; readonly acceptRisky: boolean }
  | { readonly kind: "usage"; readonly message: string };

export function usageLine(verb: Verb): string {
  const flags = ALLOWED_FLAGS[verb].map((f) => ` [${f}]`).join("");
  return `usage: harnessify ${verb} <run-id>${flags}`;
}

export function parseVerb(verb: Verb, rest: readonly string[]): ParsedVerb {
  const id = rest[0];
  if (id === undefined || id.startsWith("-")) return { kind: "usage", message: usageLine(verb) };
  const seen = new Set<string>();
  for (const arg of rest.slice(1)) {
    if (!ALLOWED_FLAGS[verb].includes(arg) || seen.has(arg)) return { kind: "usage", message: usageLine(verb) };
    seen.add(arg);
  }
  return { kind: "verb", verb, runId: id, json: seen.has("--json"), notify: seen.has("--notify"), acceptRisky: seen.has("--accept-risky") };
}