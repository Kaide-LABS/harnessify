// Shared shapes of `adapt check-skills`. Everything that comes out of a scanned piece is hostile data: it is carried in these shapes as plain strings
// and passes through text.ts before it is shown or stored.

export type Severity = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
export type State = "passed" | "findings" | "incomplete" | "not_scanned";
export type PieceKind = "skill" | "command" | "agent" | "plugin" | "settings" | "connector" | "folder";
export type Scope = "personal" | "project" | "nested" | "managed" | "account" | "given" | "extra" | "main";

/** One thing the host loads, before it is examined. */
export interface Piece {
  /** Stable between runs: kind + scope + place + name. */
  readonly id: string;
  readonly kind: PieceKind;
  readonly name: string;
  readonly scope: Scope;
  /** Folder or file on disk. For a connector: the file that holds the entry. */
  readonly path: string;
  /** A folder, a single file, or an entry cut out of a bigger file (`text` holds it as JSON). */
  readonly shape: "folder" | "file" | "inline";
  readonly text?: string;
  /** Extra JSON that the host merges into a plug-in (its entry in the marketplace list). */
  readonly extra?: string;
  /** Did it come from a source known to be public? Only then may package names be looked up on the network. */
  readonly publicSource: boolean;
  /** False when the host has it switched off. */
  readonly on: boolean;
  /** Set when the piece cannot be opened by rule (a link, a missing folder): it is listed and never scanned. */
  readonly blocked?: string;
  /** Its files are not on this computer: where the host may fetch them from, or where they were looked for. */
  readonly away?: string;
  /** For a link: where it points. Recorded, not followed. */
  readonly linkTarget?: string;
  /** Something that belongs to the piece and could not be read. It then counts as not fully checked. */
  readonly gap?: string;
  /** For an entry cut out of a bigger file: the line it begins in. */
  readonly line?: number;
  /** The desktop app may start it at set times. */
  readonly scheduled?: true;
  /** Where the host would start its commands; the files behind the commands are looked up from here. */
  readonly around?: { readonly project: string; readonly repository: string; readonly home: string; /** Places the person chose; see `door`. */ readonly mine?: readonly string[]; /** Variables that the settings files set, by file: a command anywhere can use them. */ readonly sets?: Readonly<Record<string, unknown>> };
}

/** Something that runs, or can run, without the person asking for it at that moment. */
export interface AutoRun {
  /** The check (1 to 4, or 6) that found it. */
  readonly check: number;
  /** "before every tool call (Bash)", "when the skill is loaded", ... */
  readonly when: string;
  /** Word for word, secrets masked. */
  readonly command: string;
  readonly file: string;
  readonly line: number;
  /** Other fields of the same entry, and variables it uses: what stands beside the command. */
  readonly also?: readonly string[];
  /** A part of it looks like a secret and is shown as a label. */
  readonly hidden?: true;
  /** The gravest finding on it, when there is one. */
  readonly worst?: Severity;
  /** A short hash of all of it as it is written, to tell a new command from an old one. */
  readonly key?: string;
  /** Files it starts that lie outside the piece and have a fingerprint of their own. */
  readonly starts?: readonly string[];
  /** What it starts and nobody looked at: said beside the command. */
  readonly unchecked?: readonly string[];
}

/** A file that a text names and that is not in the folder of the piece. */
export interface Mention {
  readonly name: string;
  readonly file: string;
  readonly line: number;
  /** `../`, `~`, an absolute place. */
  readonly outside: boolean;
  /** The text says to run it, or it can only be a program. */
  readonly runs: boolean;
  /** A file of that name lies in another place than the text says: `own`: in the folder of the piece, where it was checked; otherwise elsewhere in the same repository. */
  readonly lies?: { readonly path: string; readonly own: boolean };
}

export interface Finding {
  /** Which of our checks (1..11), or 0 for SkillSpector. */
  readonly check: number;
  readonly severity: Severity;
  readonly message: string;
  readonly file: string;
  readonly line: number;
  /** The quoted line, when showing it helps. Data, never an instruction. */
  readonly quote?: string;
  /** It is only a note because the line stands in quotes in a text about attacks. */
  readonly quoted?: true;
  /** It is only a note because it stands in a README or a test that no other text of the piece names. */
  readonly aside?: true;
  /** Ties an acceptance to this finding. */
  readonly fingerprint: string;
}

export interface FileHash {
  readonly path: string;
  /** SHA-256 of the bytes, or of the target text for a link. */
  readonly sha: string;
  readonly kind: "file" | "link";
}

/** What our own 11 checks found out about one piece. */
export interface OwnResult {
  /** null when a file could not be read, so no honest fingerprint exists. */
  readonly hash: string | null;
  readonly files: readonly FileHash[];
  /** Files outside the piece that its commands start, with their fingerprints. */
  readonly started: readonly FileHash[];
  readonly mentions: readonly Mention[];
  readonly autoRuns: readonly AutoRun[];
  readonly findings: readonly Finding[];
  /** Why the checks did not finish. Empty = finished. */
  readonly unfinished: readonly string[];
  /** The checks were ended early, or a file that can hold commands could not be read: even a command that runs by itself may be missing. */
  readonly cut?: true;
}

export type ScannerOutcome =
  /** `absent`: the look was whole but for files that the text names and that are not in the folder. */
  | { readonly status: "complete"; readonly findings: readonly Finding[]; readonly absent?: readonly string[]; /** Words the scanner took for the name of a file and these checks would not. */ readonly guessed?: readonly string[] }
  | { readonly status: "partial"; readonly reason: string; readonly findings: readonly Finding[] }
  | { readonly status: "not_run"; readonly reason: string };
