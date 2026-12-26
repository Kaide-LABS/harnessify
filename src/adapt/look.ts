// One look: inventory, our own checks, SkillSpector when it is there, the comparison with the last look, and the record. Everything returned has passed text.ts.

import { availableParallelism } from "node:os";
import { sha256 } from "../hash.ts";
import { basename, dirname, resolve } from "node:path";
import { contentHash, diffFiles, type FileChange } from "./hash.ts";
import { NOT_COVERED, parents, realProject, takeInventory, type Inventory, type Places } from "./inventory.ts";
import { Checker, PIECE_LIMIT_MS } from "./pool.ts";
import { EMPTY, readRecord, recordable, writeRecord, type Acceptance, type Entry } from "./record.ts";
import { prepare, scan, type Scanner } from "./scanner.ts";
import { OWN_CHECKS, RULES_VERSION, SCANNER_VERSION, STATE_LABEL, aboveLow, allFindings, lyingText, stateText, unopenedText, unseen, verdict, type Verdict } from "./states.ts";
import { show, showDeep } from "./text.ts";
import type { AutoRun, FileHash, Finding, OwnResult, Piece, ScannerOutcome, State } from "./types.ts";

export interface Options {
  readonly places: Places;
  readonly record: string | null;
  /** Examine only this piece instead of taking an inventory. */
  readonly given?: Piece;
  readonly publicNames?: ReadonlySet<string>;
  readonly now?: Date;
  readonly scanner?: Scanner;
  readonly pieceLimitMs?: number;
  readonly scanLimitMs?: number;
  /** After this long the pieces that are left are named as not checked. */
  readonly totalLimitMs?: number;
  readonly accept?: { readonly finding: string; readonly reason: string };
  readonly progress?: (text: string) => void;
}

export type Change = "first-look" | "new" | "same" | "changed" | "not-comparable";
export interface SeenPiece {
  readonly id: string;
  readonly kind: Piece["kind"];
  readonly name: string;
  readonly scope: Piece["scope"];
  readonly path: string;
  readonly on: boolean;
  readonly linkTarget?: string;
  readonly hash: string | null;
  readonly state: State;
  readonly stateLabel: string;
  readonly stateText: string;
  /** The same for the short screen: of the files that are only named and not there, how many. */
  readonly stateBrief: string;
  readonly notFullyChecked: readonly string[];
  /** Files it names that are not in its folder. */
  readonly unseen: readonly string[];
  /** Something in it was not read, or nobody opened it: it may run a command that is not listed. */
  readonly cut: boolean;
  /** false: its files were not looked at at all, because they are not here, or it is a link. */
  readonly opened: boolean;
  /** Where its files may be fetched from, or where they were looked for. */
  readonly away?: string;
  readonly mayEnable: Verdict["mayEnable"];
  readonly runsByItself: readonly (AutoRun & { readonly isNew: boolean })[];
  readonly findings: readonly (Finding & { readonly accepted?: Acceptance })[];
  readonly change: Change;
  readonly changedFiles: readonly FileChange[];
  /** The date of the look that could last read it in full, when this one could not. */
  readonly comparedWith?: string;
  readonly checks: { readonly own: number; readonly rules: number; readonly skillSpector: string | null; readonly packageLookup: boolean };
}
export interface Look {
  readonly schema: 1;
  readonly tool: "Claude Code";
  readonly date: string;
  readonly project: string;
  readonly previousLook: string | null;
  readonly skillSpector: { readonly expected: string; readonly ready: boolean; readonly program?: string; readonly reason?: string };
  readonly summary: { readonly pieces: number; readonly switchedOff: number; readonly runByItself: number; readonly changed: number; readonly notComparable: number; readonly cut: number; readonly isNew: number; readonly withFindings: number } & Readonly<Record<State, number>>;
  readonly pieces: readonly SeenPiece[];
  /** Pieces of the last look that are no longer there. */
  readonly gone: readonly { readonly kind: string; readonly name: string }[];
  readonly notices: readonly string[];
  readonly passedOver: readonly string[];
  readonly notCovered: readonly string[];
  /** Set when a finding was to be accepted. */
  readonly acceptance?: { readonly done: boolean; readonly text: string };
}

/** Which files differ. When the piece could not be read in full, a missing file may only be unread, so only what is surely different is named. */
function changesOf(before: Entry | undefined, own: OwnResult): FileChange[] {
  const mark = (fs: readonly FileHash[]): FileHash[] => fs.map((f) => ({ ...f, path: f.path + STARTED }));
  const all = diffFiles([...(before?.files ?? []), ...mark(before?.started ?? [])], [...own.files, ...mark(own.started)]);
  return own.hash === null ? all.filter((c) => c.what !== "removed") : all;
}

const blockedResult = (p: Piece): OwnResult => ({
  // the target of a link is part of what is remembered, so a link that is turned elsewhere is noticed
  hash: p.linkTarget === undefined ? null : contentHash([{ path: "(link)", sha: sha256(p.linkTarget), kind: "link" }]),
  files: [], started: [], mentions: [], autoRuns: [], findings: [], unfinished: [p.blocked as string],
});
const TOTAL_LIMIT_MS = 20 * 60_000;
const NOT_REACHED: OwnResult = { hash: null, files: [], started: [], mentions: [], autoRuns: [], findings: [], unfinished: ["the time for the whole look was used up before its turn came"], cut: true };
/** A script that a command starts counts like a file of the piece. */
const whole = (hash: string | null, started: readonly { path: string; sha: string }[]): string | null => (hash === null || started.length === 0 ? hash : sha256(`${hash}|${contentHash(started.map((f) => ({ ...f, kind: "file" as const })))}`));
const STARTED = " (started by a command)";
const runKey = (r: AutoRun): string => r.key ?? sha256(`${r.when}|${r.command}`).slice(0, 16);

/** Every place that is being looked at. No program from any of these may be started. */
function lookedAt(o: Options, pieces: readonly Piece[], roots: readonly string[]): string[] {
  const out = new Set<string>([o.places.project, ...roots]);
  for (const p of pieces) {
    // a settings file or a connector speaks for the folder it lies in, unless that is the person's home
    const at = p.shape === "folder" ? p.path : basename(dirname(p.path)).toLowerCase() === ".claude" ? dirname(p.path) : p.path;
    out.add(at);
    if (p.linkTarget !== undefined) out.add(resolve(dirname(p.path), p.linkTarget));
  }
  return [...out];
}

export async function takeLook(options: Options): Promise<Look> {
  // the same project under two names (a link to it) is one project
  const o: Options = { ...options, places: { ...options.places, project: realProject(options.places.project, options.places.home), typed: options.places.typed ?? options.places.project } };
  const date = (o.now ?? new Date()).toISOString();
  const say = o.progress ?? ((): void => {});
  const everything = o.given === undefined || o.scanner === undefined ? takeInventory(o.places, o.publicNames) : null;
  const inventory: Inventory = o.given === undefined ? (everything as Inventory) : { pieces: [o.given], notices: [], passedOver: [], main: null, roots: parents(o.given.shape === "folder" ? o.given.path : dirname(o.given.path)) };
  const notices = [...inventory.notices];
  // also when one folder is named: a program of that name in an installed plug-in is not to be started
  const scannedPlaces = lookedAt(o, [...inventory.pieces, ...(everything?.pieces ?? [])], [...inventory.roots, ...(everything?.roots ?? [])]);
  const scanner = o.scanner ?? (await prepare(scannedPlaces));

  // ---- our own checks, one piece after the other in a guarded process
  const owns: OwnResult[] = [];
  const end = Date.now() + (o.totalLimitMs ?? TOTAL_LIMIT_MS);
  const checker = new Checker(o.pieceLimitMs ?? PIECE_LIMIT_MS);
  try {
    for (const [i, p] of inventory.pieces.entries()) {
      say(`Checking ${i + 1} of ${inventory.pieces.length}`);
      owns.push(p.blocked !== undefined ? blockedResult(p) : Date.now() > end ? NOT_REACHED : await checker.check(p));
    }
  } finally {
    checker.close();
  }

  // ---- SkillSpector, a few at a time
  const outcomes: ScannerOutcome[] = new Array<ScannerOutcome>(owns.length);
  let next = 0;
  let done = 0;
  const lane = async (): Promise<void> => {
    for (let i = next++; i < owns.length; i = next++) {
      const p = inventory.pieces[i] as Piece;
      outcomes[i] = p.blocked !== undefined ? { status: "not_run", reason: p.blocked } : Date.now() > end ? { status: "not_run", reason: "the time for the whole look was used up before SkillSpector came to it" } : await scan(p, (owns[i] as OwnResult).hash, scanner, scannedPlaces, o.scanLimitMs);
      if ("program" in scanner) say(`Scanning ${++done} of ${owns.length}`);
    }
  };
  await Promise.all(Array.from({ length: Math.min(4, availableParallelism()) }, lane));

  // ---- compare with the last look
  const old = o.record === null ? { record: EMPTY } : readRecord(o.record);
  if (old.problem !== undefined) notices.push(old.problem);
  const here = show(o.places.project, undefined, "again");
  const rootOf = (p: Piece): string => p.scope === "given" ? "given" : p.scope === "project" || p.scope === "nested" || p.scope === "extra" || p.scope === "main" ? here : "user";
  const looked = o.given !== undefined ? ["given"] : ["user", here];
  const entries: Record<string, Entry> = { ...old.record.pieces };
  let acceptance: { done: boolean; text: string } | undefined;

  const pieces = inventory.pieces.map((p, i): SeenPiece => {
    const own = showDeep(owns[i] as OwnResult);
    const outcome = showDeep(outcomes[i] as ScannerOutcome);
    const id = sha256(p.id).slice(0, 20);
    const before = entries[id];
    const now = whole(own.hash, own.started);
    const then = before === undefined ? null : whole(before.hash, before.started ?? []);
    const equal = before !== undefined && then !== null && then === now;
    const same = equal && before.gone !== true;
    // one that was gone and is back: "new", but "changed" when it came back as something else
    const change: Change = before === undefined ? (old.record.looks[rootOf(p)] === undefined ? "first-look" : "new") : same ? "same" : then === null || now === null ? "not-comparable" : equal ? "new" : "changed";

    // an acceptance holds for one content hash only
    let accepted = equal ? [...before.accepted] : [];
    const findings = allFindings(own, outcome);
    if (o.accept !== undefined) {
      const wanted = o.accept.finding;
      const hit = findings.find((f) => f.fingerprint === wanted);
      if (hit !== undefined) {
        const refuse = own.hash === null ? "no fingerprint of its files could be made, so the acceptance could not be tied to them" : hit.severity !== "LOW" && hit.severity !== "MEDIUM" ? "findings of the two highest grades cannot be accepted" : undefined;
        if (refuse === undefined) accepted = [...accepted.filter((a) => a.fingerprint !== wanted), { fingerprint: wanted, reason: showDeep(o.accept.reason), date }];
        acceptance = refuse === undefined ? { done: true, text: `Noted as read and accepted for this exact content of ${JSON.stringify(p.name)}. If one byte changes, it has to be accepted again.` } : { done: false, text: `Not accepted: ${refuse}.` };
      }
    }
    const v = verdict(own, outcome, new Set(accepted.map((a) => a.fingerprint)));
    const names = p.blocked !== undefined ? [] : unseen(own, outcome);
    const known = new Set(before?.runs ?? []);
    const text = (brief: boolean): string => p.blocked !== undefined ? unopenedText(p.blocked) : stateText({ brief, state: v.state, date, reasons: v.reasons, findings, autoRuns: own.autoRuns, unseen: names, lying: lyingText(own.mentions), guessed: outcome.status === "complete" ? (outcome.guessed ?? []) : [] });
    // a look that could not read the piece must not wipe out what an earlier one knew: the change would never be noticed
    const kept = own.hash === null && before !== undefined && before.hash !== null ? before : null;
    entries[id] = recordable({ kind: p.kind, name: p.name, root: rootOf(p), hash: kept === null ? own.hash : kept.hash, files: kept?.files ?? own.files, started: kept === null ? own.started : (kept.started ?? []), ...(own.hash === null ? { unread: true } : {}), runs: kept?.runs ?? own.autoRuns.map(runKey), state: p.blocked !== undefined ? "not_scanned" : v.state, rules: RULES_VERSION, scanner: outcome.status === "not_run" ? null : SCANNER_VERSION, date: kept?.date ?? date, accepted: kept?.accepted ?? accepted });
    return {
      id, kind: p.kind, name: p.name, scope: p.scope, path: p.path, on: p.on, ...(p.linkTarget === undefined ? {} : { linkTarget: p.linkTarget }), hash: own.hash,
      state: p.blocked !== undefined ? "not_scanned" : v.state, stateLabel: STATE_LABEL[p.blocked !== undefined ? "not_scanned" : v.state], stateText: text(false), stateBrief: text(true), notFullyChecked: v.reasons, unseen: names, cut: own.cut === true || p.blocked !== undefined, opened: p.blocked === undefined && p.away === undefined, ...(p.away === undefined ? {} : { away: p.away }), mayEnable: v.mayEnable,
      runsByItself: own.autoRuns.map((r) => ({ ...r, isNew: (change === "changed" || (change === "not-comparable" && before?.hash != null)) && !known.has(runKey(r)) })),
      findings: findings.map((f) => {
        const a = accepted.find((x) => x.fingerprint === f.fingerprint);
        return a === undefined ? f : { ...f, accepted: a };
      }),
      change, changedFiles: change === "changed" || (change === "not-comparable" && before?.hash != null) ? changesOf(before, own) : [], ...(change === "not-comparable" && kept !== null ? { comparedWith: kept.date } : {}),
      checks: { own: p.blocked === undefined ? OWN_CHECKS : 0, rules: RULES_VERSION, skillSpector: outcome.status === "not_run" ? null : SCANNER_VERSION, packageLookup: outcome.status !== "not_run" && p.publicSource },
    };
  });
  if (o.accept !== undefined && acceptance === undefined) acceptance = { done: false, text: "Not accepted: there is no finding with this mark now. The marks are in the output with --details." };

  const present = new Set(pieces.map((p) => p.id));
  const gone: { kind: string; name: string }[] = [];
  if (o.given === undefined)
    for (const [id, e] of Object.entries(entries))
      if (looked.includes(e.root) && !present.has(id)) {
        // said once; the fingerprint stays
        if (e.gone !== true) gone.push({ kind: e.kind, name: e.name });
        entries[id] = { ...e, gone: true };
      }
  const lastLooks = looked.map((r) => old.record.looks[r]).filter((d) => d !== undefined).sort();
  if (o.record !== null) {
    const looks = { ...old.record.looks, ...Object.fromEntries(looked.map((r) => [r, date])) };
    if (!writeRecord(o.record, { version: 1, looks, pieces: entries }, old.problem !== undefined)) {
      notices.push("The record of this look could not be written, so the next look will not know what changed.");
      if (acceptance?.done === true) acceptance = { done: false, text: "Not accepted: the record could not be written." };
    }
  }
  const count = (f: (p: SeenPiece) => boolean): number => pieces.filter(f).length;
  return showDeep({
    schema: 1, tool: "Claude Code", date, project: o.places.project, previousLook: lastLooks.at(-1) ?? null,
    skillSpector: { expected: SCANNER_VERSION, ready: "program" in scanner, ...("program" in scanner && scanner.shown !== undefined ? { program: scanner.shown } : {}), ...("missing" in scanner ? { reason: scanner.missing } : {}) },
    summary: {
      pieces: pieces.length, switchedOff: count((p) => !p.on), runByItself: count((p) => p.runsByItself.length > 0), changed: count((p) => p.change === "changed"), notComparable: count((p) => p.change === "not-comparable"), isNew: count((p) => p.change === "new"), cut: count((p) => p.cut),
      withFindings: count((p) => p.findings.some((f) => aboveLow(f.severity))), passed: count((p) => p.state === "passed"), findings: count((p) => p.state === "findings"), incomplete: count((p) => p.state === "incomplete"), not_scanned: count((p) => p.state === "not_scanned"),
    },
    pieces, gone, notices, passedOver: inventory.passedOver, notCovered: NOT_COVERED, ...(acceptance === undefined ? {} : { acceptance }),
  } satisfies Look);
}
