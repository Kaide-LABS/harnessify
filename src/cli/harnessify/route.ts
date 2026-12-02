export type Verb = "watch" | "status" | "resume" | "cancel";

export const VERBS: readonly Verb[] = ["watch", "status", "resume", "cancel"];

const ALLOWED_FLAGS: Readonly<Record<Verb, readonly string[]>> = {
  watch: ["--json", "--notify"],
  status: ["--json"],
  resume: [],
  cancel: [],
};

const RUN_ID_RE = /^[A-Za-z0-9_-]{1,100}$/;

export function isVerb(word: string | undefined): word is Verb {
  return word !== undefined && (VERBS as readonly string[]).includes(word);
}

export function isValidRunId(id: string): boolean {
  return RUN_ID_RE.test(id);
}

export function isHarnessifyCommand(argv: readonly string[]): boolean {
  const verb = argv[0];
  if (!isVerb(verb)) return false;
  if (argv.length < 2 || argv.length > 3) return false;
  const id = argv[1] as string;
  if (id.startsWith("-")) return false;
  const flag = argv[2];
  return flag === undefined || ALLOWED_FLAGS[verb].includes(flag);
}

export type ParsedVerb =
  | { readonly kind: "verb"; readonly verb: Verb; readonly runId: string; readonly json: boolean; readonly notify: boolean }
  | { readonly kind: "usage"; readonly message: string };

export function usageLine(verb: Verb): string {
  const flags = ALLOWED_FLAGS[verb].map((f) => ` [${f}]`).join("");
  return `usage: harnessify ${verb} <run-id>${flags}`;
}

export function parseVerb(verb: Verb, rest: readonly string[]): ParsedVerb {
  const id = rest[0];
  if (id === undefined || id.startsWith("-")) return { kind: "usage", message: usageLine(verb) };
  let json = false;
  let notify = false;
  for (const arg of rest.slice(1)) {
    if (!ALLOWED_FLAGS[verb].includes(arg)) return { kind: "usage", message: usageLine(verb) };
    if (arg === "--json") json = true;
    if (arg === "--notify") notify = true;
  }
  if (rest.length > 2) return { kind: "usage", message: usageLine(verb) };
  return { kind: "verb", verb, runId: id, json, notify };
}
