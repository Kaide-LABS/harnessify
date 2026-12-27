// The ledger. Before a run starts, the most it may cost is set aside; when it has ended, that is replaced by what Claude Code says it cost. What was set aside and never
// settled (the machine went off) counts as spent. The file is written before anything that costs money.
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";

/** Dollars. From the build plan: $7.70 in all, hard stop at $7.80. */
export const LIMITS = { all: 7.8, p1: 0.5, "p2-old": 0.6, "p2-new": 1.2, p3: 5.4 };
/** The most one run may cost: what is set aside for it. */
export const RUN = 0.6;
/** What Claude Code itself is told to stop at. Below RUN, because its last request may go over, and the scout's calls are not in it. */
export const CAP = 0.5;
/** One start of P1: about 20,000 tokens that nobody has stored before, at Sonnet's $2.5 a million, and one word. All eight fit even if none finds anything stored. */
export const START = 0.06;

export class Money {
  constructor(file, limits = LIMITS) {
    this.file = file;
    this.limits = limits;
    this.entries = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")).entries : [];
  }
  save() {
    writeFileSync(`${this.file}.new`, `${JSON.stringify({ limits: this.limits, spent: this.spent(), entries: this.entries }, null, 1)}\n`);
    renameSync(`${this.file}.new`, this.file);
  }
  spent(part) {
    return this.entries.reduce((n, e) => n + (part === undefined || e.part === part ? (e.usd ?? e.held) : 0), 0);
  }
  room(part) {
    return Math.min(this.limits[part] - this.spent(part), this.limits.all - this.spent());
  }
  /** Sets money aside; false if it does not fit any more. The same id again (a part that is carried on) replaces its entry. */
  hold(id, part, usd, more = {}) {
    const old = this.entries.find((e) => e.id === id);
    if (usd > this.room(part) + (old === undefined ? 0 : (old.usd ?? old.held)) + 1e-9) return false;
    if (old === undefined) this.entries.push({ id, part, held: usd, usd: null, ...more });
    else Object.assign(old, { held: usd, usd: null, ...more });
    this.save();
    return true;
  }
  /** `usd` null: nobody knows what it cost, so what was set aside counts. */
  settle(id, usd, note) {
    const e = this.entries.find((x) => x.id === id);
    e.usd = usd ?? e.held;
    if (usd === null || usd === undefined) e.note = "cost not known: what was set aside counts";
    if (note) e.note = note;
    this.save();
  }
  open() {
    return this.entries.filter((e) => e.usd === null);
  }
}
