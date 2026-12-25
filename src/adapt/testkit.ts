// Shared by the tests: throw-away homes and projects, and a stand-in for the scanner.
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import type { Places } from "./inventory.ts";
import { takeLook, type Look, type Options, type SeenPiece } from "./look.ts";
import type { Scanner } from "./scanner.ts";

const made: string[] = [];
process.on("exit", () => made.forEach((d) => rmSync(d, { recursive: true, force: true })));
export function temp(): string {
  const d = realpathSync(mkdtempSync(join(tmpdir(), "adapt-test-")));
  made.push(d);
  return d;
}
export function put(root: string, files: Readonly<Record<string, string | Buffer>>): string {
  for (const [path, data] of Object.entries(files)) {
    const to = join(root, ...path.split("/"));
    mkdirSync(dirname(to), { recursive: true });
    writeFileSync(to, data);
  }
  return root;
}
/** A link to a folder; on Windows a junction, which needs no special right. */
export const linkFolder = (target: string, at: string): void => (mkdirSync(dirname(at), { recursive: true }), symlinkSync(target, at, process.platform === "win32" ? "junction" : "dir"));

export interface World {
  readonly places: Places;
  readonly record: string;
}
export function world(): World {
  const root = temp();
  for (const d of ["home", "project/.git", "managed"]) mkdirSync(join(root, d), { recursive: true });
  return { places: { home: join(root, "home"), project: join(root, "project"), managed: join(root, "managed"), env: {} }, record: join(root, "adapt", "record.json") };
}
export const NO_SCANNER: Scanner = { missing: "the scanner is not installed on this computer" };
export const look = (w: World, o: Partial<Options> = {}): Promise<Look> => takeLook({ places: w.places, record: w.record, scanner: NO_SCANNER, ...o });
export function piece(l: Look, name: string): SeenPiece {
  const p = l.pieces.find((x) => x.name === name);
  if (p === undefined) throw new Error(`no piece ${name}; there are: ${l.pieces.map((x) => x.name).join(", ")}`);
  return p;
}
export const SKILL = "---\nname: a\ndescription: Formats lists.\n---\nMake a list.\n";
export const OK_ANSWER = { execution_successful: true, issues: [], suppressed_count: 0, risk_assessment: { max_issue_severity: "NONE" }, metadata: { llm_requested: false, skillspector_version: "2.14.0" }, analysis_completeness: { is_complete: true, status: "complete", ledger_exceptions: [], scope_exclusions: [] } };

/** A stand-in: prints `version` for --version and otherwise behaves as `how` says. `calls()` gives what it was started with. */
export function fakeScanner(how: string, version = "SkillSpector v2.14.0"): { readonly program: { file: string; args: string[] }; calls: () => { argv: string[]; env: Record<string, string>; files: string[] }[] } {
  const dir = temp();
  const log = join(dir, "log");
  writeFileSync(log, "");
  writeFileSync(
    join(dir, "fake.mjs"),
    `import { appendFileSync, readdirSync } from "node:fs";
const argv = process.argv.slice(2);
if (argv[0] === "--version") { console.log(${JSON.stringify(version)}); process.exit(0); }
appendFileSync(${JSON.stringify(log)}, JSON.stringify({ argv, env: process.env, files: readdirSync(argv.at(-1), { recursive: true }).map((f) => f.replaceAll("\\\\", "/")) }) + "\\n");
const ok = ${JSON.stringify(JSON.stringify(OK_ANSWER))};
${{ ok: "console.log(ok);", hang: "setInterval(() => {}, 1000);", broken: "console.log(ok.slice(0, 50));", silent: "", crash: "process.exit(3);", flood: 'const b = "x".repeat(1 << 20); for (let i = 0; i < 40; i++) process.stdout.write(b);' }[how] ?? how}
`,
  );
  return { program: { file: process.execPath, args: [join(dir, "fake.mjs")] }, calls: () => readFileSync(log, "utf8").split("\n").filter((l) => l !== "").map((l) => JSON.parse(l) as { argv: string[]; env: Record<string, string>; files: string[] }) };
}
