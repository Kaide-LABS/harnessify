// What a source has to bring. A new source is one file in sources/, its name and its kinds of events in form.ts, and nothing else.

import type { Envelope, Value } from "./form.ts";
export type { Envelope, Value } from "./form.ts";

/** What a source hands over. seal.ts makes a record of it, by the form. */
export interface Draft {
  readonly kind: string;
  /** When it happened, ISO. */
  readonly at: string;
  /** From WHERE it came, never from what it says. */
  readonly author: Envelope["author"];
  /** Two drafts with the same key are the same event, whoever delivers it. Only a fingerprint of it is stored. */
  readonly key: string;
  /** Claude Code's random numbers; only fingerprints of them are stored. */
  readonly turn?: string;
  readonly session?: string;
  readonly body: Readonly<Record<string, Value>>;
}

export interface Manifest {
  readonly name: string;
  /** Shown to the person before they switch it on: what it collects, and which decision that could change. */
  readonly collects: string;
  readonly used_for: string;
  /** Kinds of events, each of them in form.ts. */
  readonly emits: readonly string[];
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
  /** Does this folder belong to this project, and not to another one that lies inside it? Only what was typed in such a folder may be looked at. */
  owns(folder: string): boolean;
  /** May the work go on? No, when the time of a hook is up: what is left comes the next time. Whoever reads for long has to ask now and then. */
  go(): boolean;
  /** The person's own list of words: a message that holds one of them gets no label. */
  readonly names: readonly string[];
  /** A secret of this computer, for fingerprints that mean nothing elsewhere. */
  readonly key: string;
  /** What the source remembers from one time to the next: numbers and labels, no text (`memo` in form.ts). It is saved only after the records are, so that a kill in between loses nothing. */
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
  /** A record of this source is being forgotten: take it out of what the source remembers as well. */
  forget?(desk: Desk, gone: (key: string) => boolean): void;
}
