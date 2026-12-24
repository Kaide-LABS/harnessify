// One look: inventory, our own checks, SkillSpector when it is there, the comparison with the last look, and the record. Everything returned has passed text.ts.

import { availableParallelism } from "node:os";
import { sha256 } from "../hash.ts";
import { contentHash, diffFiles, type FileChange } from "./hash.ts";
import { NOT_COVERED, takeInventory, type Inventory, type Places } from "./inventory.ts";
import { Checker, PIECE_LIMIT_MS } from "./pool.ts";
import { EMPTY, readRecord, recordable, writeRecord, type Acceptance, type Entry } from "./record.ts";
import { prepare, scan, type Scanner } from "./scanner.ts";
import { OWN_CHECKS, RULES_VERSION, SCANNER_VERSION, STATE_LABEL, aboveLow, allFindings, stateText, unopenedText, verdict, type Verdict } from "./states.ts";
import { showDeep } from "./text.ts";
import type { AutoRun, Finding, OwnResult, Piece, ScannerOutcome, State } from "./types.ts";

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
  readonly notFullyChecked: readonly string[];
  readonly mayEnable: Verdict["mayEnable"];
  readonly runsByItself: readonly (AutoRun & { readonly isNew: boolean })[];
  readonly findings: readonly (Finding & { readonly accepted?: Acceptance })[];
  readonly change: Change;
  readonly changedFiles: readonly FileChange[];
  readonly checks: { readonly own: number; readonly rules: number; readonly skillSpector: string | null; readonly packageLookup: boolean };
}
export interface Look {
  readonly schema: 1;
  readonly tool: "Claude Code";
  readonly date: string;
  readonly project: string;
  readonly previousLook: string | null;
  readonly skillSpector: { readonly expected: string; readonly ready: boolean; readonly reason?: string };
  readonly summary: { readonly pieces: number; readonly switchedOff: number; readonly runByItself: number; readonly changed: number; readonly isNew: number; readonly withFindings: number } & Readonly<Record<State, number>>;
  readonly pieces: readonly SeenPiece[];
  /** Pieces of the last look that are no longer there. */
  readonly gone: readonly { readonly kind: string; readonly name: string }[];
  readonly notices: readonly string[];
  readonly passedOver: readonly string[];
  readonly notCovered: readonly string[];
  /** Set when a finding was to be accepted. */
  readonly acceptance?: { readonly done: boolean; readonly text: string };
}

const blockedResult = (p: Piece): OwnResult => ({
  // the target of a link is part of what is remembered, so a link that is turned elsewhere is noticed
  hash: p.linkTarget === undefined ? null : contentHash([{ path: "(link)", sha: sha256(p.linkTarget), kind: "link" }]),
  files: [], autoRuns: [], findings: [], unfinished: [p.blocked as string],
});
const runKey = (r: AutoRun): string => sha256(`${r.when}|${r.command}`).slice(0, 16);

export async function takeLook(o: Options): Promise<Look> {
  const date = (o.now ?? new Date()).toISOString();
  const say = o.progress ?? ((): void => {});
  const inventory: Inventory = o.given !== undefined ? { pieces: [o.given], notices: [], passedOver: [] } : takeInventory(o.places, o.publicNames);
  const notices = [...inventory.notices];
  const scanner = o.scanner ?? (await prepare(o.places.project));

  // ---- our own checks, one piece after the other in a guarded process
  const owns: OwnResult[] = [];
  const checker = new Checker(o.pieceLimitMs ?? PIECE_LIMIT_MS);
  try {
    for (const [i, p] of inventory.pieces.entries()) {
      say(`Checking ${i + 1} of ${inventory.pieces.length}`);
      owns.push(p.blocked !== undefined ? blockedResult(p) : await checker.check(p));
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
      outcomes[i] = p.blocked !== undefined ? { status: "not_run", reason: p.blocked } : await scan(p, (owns[i] as OwnResult).hash, scanner, o.places.project, o.scanLimitMs);
      if ("program" in scanner) say(`Scanning ${++done} of ${owns.length}`);
    }
  };
  await Promise.all(Array.from({ length: Math.min(4, availableParallelism()) }, lane));

  // ---- compare with the last look
  const old = o.record === null ? { record: EMPTY } : readRecord(o.record);
  if (old.problem !== undefined) notices.push(old.problem);
  const rootOf = (p: Piece): string => showDeep(p.scope === "given" ? "given" : p.scope === "project" || p.scope === "nested" ? o.places.project : "user");
  const looked = o.given !== undefined ? ["given"] : [showDeep("user"), showDeep(o.places.project)];
  const entries: Record<string, Entry> = { ...old.record.pieces };
  let acceptance: { done: boolean; text: string } | undefined;

  const pieces = inventory.pieces.map((p, i): SeenPiece => {
    const own = showDeep(owns[i] as OwnResult);
    const outcome = showDeep(outcomes[i] as ScannerOutcome);
    const id = sha256(p.id).slice(0, 20);
    const before = entries[id];
    const same = before !== undefined && before.hash !== null && before.hash === own.hash;
    const change: Change = before === undefined ? (old.record.looks[rootOf(p)] === undefined ? "first-look" : "new") : same ? "same" : before.hash === null || own.hash === null ? "not-comparable" : "changed";

    // an acceptance holds for one content hash only
    let accepted = same ? [...before.accepted] : [];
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
    const known = new Set(before?.runs ?? []);
    const text = p.blocked !== undefined ? unopenedText(p.blocked) : stateText({ state: v.state, date, reasons: v.reasons, findings, autoRuns: own.autoRuns });
    entries[id] = recordable({ kind: p.kind, name: p.name, root: rootOf(p), hash: own.hash, files: own.files, runs: own.autoRuns.map(runKey), state: p.blocked !== undefined ? "not_scanned" : v.state, rules: RULES_VERSION, scanner: outcome.status === "not_run" ? null : SCANNER_VERSION, date, accepted });
    return {
      id, kind: p.kind, name: p.name, scope: p.scope, path: p.path, on: p.on, ...(p.linkTarget === undefined ? {} : { linkTarget: p.linkTarget }), hash: own.hash,
      state: p.blocked !== undefined ? "not_scanned" : v.state, stateLabel: STATE_LABEL[p.blocked !== undefined ? "not_scanned" : v.state], stateText: text, notFullyChecked: v.reasons, mayEnable: v.mayEnable,
      runsByItself: own.autoRuns.map((r) => ({ ...r, isNew: change === "changed" && !known.has(runKey(r)) })),
      findings: findings.map((f) => {
        const a = accepted.find((x) => x.fingerprint === f.fingerprint);
        return a === undefined ? f : { ...f, accepted: a };
      }),
      change, changedFiles: change === "changed" ? diffFiles(before?.files ?? [], own.files) : [],
      checks: { own: p.blocked === undefined ? OWN_CHECKS : 0, rules: RULES_VERSION, skillSpector: outcome.status === "not_run" ? null : SCANNER_VERSION, packageLookup: outcome.status !== "not_run" && p.publicSource },
    };
  });
  if (o.accept !== undefined && acceptance === undefined) acceptance = { done: false, text: "Not accepted: there is no finding with this mark now. The marks are in the output of `adapt check-skills --details`." };

  const present = new Set(pieces.map((p) => p.id));
  const gone: { kind: string; name: string }[] = [];
  if (o.given === undefined)
    for (const [id, e] of Object.entries(entries))
      if (looked.includes(e.root) && !present.has(id)) {
        gone.push({ kind: e.kind, name: e.name });
        delete entries[id];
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
    skillSpector: { expected: SCANNER_VERSION, ready: "program" in scanner, ...("missing" in scanner ? { reason: scanner.missing } : {}) },
    summary: {
      pieces: pieces.length, switchedOff: count((p) => !p.on), runByItself: count((p) => p.runsByItself.length > 0), changed: count((p) => p.change === "changed"), isNew: count((p) => p.change === "new"),
      withFindings: count((p) => p.findings.some((f) => aboveLow(f.severity))), passed: count((p) => p.state === "passed"), findings: count((p) => p.state === "findings"), incomplete: count((p) => p.state === "incomplete"), not_scanned: count((p) => p.state === "not_scanned"),
    },
    pieces, gone, notices, passedOver: inventory.passedOver, notCovered: NOT_COVERED, ...(acceptance === undefined ? {} : { acceptance }),
  } satisfies Look);
}
