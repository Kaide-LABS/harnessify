// The one shape of every signal (docs/adapt/USE.md lists each stored field), and what a source has to bring. A new source is one file in sources/; nothing else changes.

export type Author = "person" | "host" | "agent" | "automation" | "third_party" | "adapt";
export type Basis = "stated" | "observed" | "inferred";
export type Sensitivity = "low" | "medium" | "high";
export type Value = string | number | boolean | null;

/** What a source hands over. The envelope is put around it by seal.ts, by the rules of the source's manifest. */
export interface Draft {
  readonly kind: string;
  /** When it happened, ISO. */
  readonly at: string;
  /** From WHERE the text came, never from what it says. Has to be one that the manifest allows for this kind. */
  readonly author: Author;
  /** The source's own name for the place it was read from. */
  readonly origin: string;
  /** Two drafts with the same key are the same event, whoever delivers it. */
  readonly key: string;
  readonly ref?: string;
  readonly session?: string;
  readonly confidence?: number;
  readonly body: Readonly<Record<string, Value>>;
  readonly text?: string | null;
}

export interface Emits {
  readonly kind: string;
  /** Version of the body. */
  readonly version: number;
  readonly basis: Basis;
  readonly authors: readonly Author[];
  /** Every field of the body, with its type. A draft with any other field is refused. */
  readonly fields: Readonly<Record<string, "string" | "number" | "boolean">>;
  /** May a record hold free text? */
  readonly text: boolean;
  readonly sensitivity: Sensitivity;
  readonly days: number;
  readonly may_leave: "never" | "model_provider" | "aggregate";
}

export interface Manifest {
  readonly name: string;
  readonly version: string;
  readonly host: string;
  /** Shown to the person before they switch it on: what it collects, and which decision that could change. */
  readonly collects: string;
  readonly used_for: string;
  readonly emits: readonly Emits[];
}

export interface Envelope {
  readonly v: 1;
  readonly id: string;
  readonly kind: string;
  readonly schema: string;
  readonly at: string;
  readonly span: null;
  readonly recorded_at: string;
  readonly subject: { readonly person: string; readonly project: string; readonly session?: string; readonly host: string };
  readonly source: { readonly adapter: string; readonly adapter_version: string; readonly origin: string; readonly ref: string | null };
  readonly basis: Basis;
  readonly author: Author;
  readonly confidence: number;
  readonly body: Readonly<Record<string, Value>>;
  readonly text: string | null;
  readonly redactions: number;
  readonly sensitivity: Sensitivity;
  readonly consent: { readonly grant: string; readonly may_leave: string };
  readonly expires_at: string;
  readonly derived_from: readonly string[];
  readonly exposure: readonly string[];
}

/** What Claude Code tells a hook. Only the fields that are used. */
export interface HookEvent {
  readonly hook_event_name: string;
  readonly session_id: string;
  readonly cwd: string;
  readonly transcript_path?: string;
  readonly prompt_id?: string;
  readonly source?: string;
  readonly reason?: string;
}

/** What the core lends to a source, for one project. */
export interface Desk {
  readonly project: string;
  /** Claude Code's own folder. */
  readonly claude: string;
  /** Full path of git, or null if none was found outside the project. */
  readonly git: string | null;
  /** When this source was switched on here. */
  readonly since: string;
  isOn(source: string): boolean;
  /** Does this folder belong to this project, and not to another one that lies inside it? Only what was typed in such a folder may be kept. */
  owns(folder: string): boolean;
  /** May the work go on? No, when the time of a hook is up: what is left comes the next time. Whoever reads for long has to ask now and then. */
  go(): boolean;
  /** The text as the filter leaves it, for a file of the source's own; null if the filter can not vouch for it. */
  clean(text: string): string | null;
  /** A secret of this computer, for fingerprints that mean nothing elsewhere. */
  readonly key: string;
  /** A file of this source's own, gone with `forget`. */
  file(name: string): string;
  /** What the source remembers from one time to the next. It is saved only after the records are, so that a kill in between loses nothing. */
  load<T>(name: string, empty: T): T;
  save(name: string, value: unknown): void;
  /** Something the person has to be told, such as "3 lines could not be read". */
  note(text: string): void;
}

export interface Source {
  readonly manifest: Manifest;
  /** Moments of a session at which `onHook` is wanted. */
  readonly hooks?: readonly string[];
  onHook?(event: HookEvent, desk: Desk): Iterable<Draft>;
  /** Reads what is there, at `adapt on`, `ask` and `count`. What was read before may come again: the key tells. */
  read?(desk: Desk): Iterable<Draft>;
  /** A record of this source is being forgotten: take it out of the source's own files as well. */
  forget?(desk: Desk, gone: (key: string) => boolean): void;
}
