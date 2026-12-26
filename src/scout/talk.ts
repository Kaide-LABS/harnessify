// One start of the scout's program for all questions about one search. Claude Code takes them one after the other on its standard input; so it can be started while plain code
// still searches, and it starts once and not twice. If the installed version can not do that, or the program dies, each question gets a program of its own, as before.

import { ANSWER_BYTES, Failed, back, forTurns, isOurs, late, price, start, stop } from "./back.ts";
import type { Answer, Ask, Config, Started } from "./back.ts";
import { why } from "./why.ts";

export interface Talk {
  readonly ask: Ask;
  /** Starts the program, without a question. That costs nothing. Does nothing if this can not help. */
  begin(): void;
  /** No question will follow: the program may end while the answer is put together. */
  last(): void;
  /** Comes back when nothing of it is left. */
  close(): Promise<void>;
}

/** What this process has learned, so that a server does not try in vain at each question: how often in a row the open program was lost, and whether a request without thinking is taken. */
const learned = { lost: 0, quick: true };
const MOST_LOST = 2;

/** How long a program that was told to end may take before it is stopped. Claude Code has done what it does on the disk after some 10 ms; what it says to the net after that is not waited for. */
const LEAVE_MS = 300;

/** The program can not go on, but the question can be asked in another way. */
class Gone extends Failed {}

/** An open program. Its costs and times are sums over all questions so far. */
class Line {
  readonly started: Started;
  /** What it was sent so far; the provider counts that again with each further question, at a tenth of the price. */
  sent = 0;
  private asked = "";
  private rest = "";
  private size = 0;
  private errors = "";
  private usd = 0;
  private apiMs = 0;
  private ended = false;
  private broken = false;
  private left: () => void = () => {};
  private readonly gone = new Promise<void>((ok) => (this.left = ok));
  private turn: { heard: boolean; line(r: any): void; end(code: number | null): void } | null = null;

  constructor(c: Config, project: string) {
    this.started = start(forTurns(c.command), project, true);
    const { child } = this.started;
    child.on("error", () => this.end(null));
    child.on("exit", (code) => setTimeout(() => this.end(code), 20)); // what it wrote last may still be on its way
    child.on("close", (code) => this.end(code));
    child.stderr.setEncoding("utf8").on("data", (t: string) => {
      if (this.errors.length < 8000) this.errors += t;
    });
    child.stdout.setEncoding("utf8").on("data", (t: string) => this.read(t));
  }

  get open(): boolean {
    return !this.ended && !this.broken;
  }

  private end(code: number | null): void {
    if (this.ended) return;
    this.ended = true;
    this.left();
    this.turn?.end(code);
  }

  private read(t: string): void {
    this.size += t.length;
    const lines = (this.rest + t).split("\n");
    this.rest = lines.pop() as string;
    if (this.turn !== null) this.turn.heard = true;
    for (const l of lines) {
      if (l.trim() === "" || this.broken) continue;
      let r: any = null;
      try {
        r = JSON.parse(l);
      } catch {
        // not the language that was agreed on
      }
      if (typeof r?.type !== "string") this.broken = true;
      if (this.broken) this.turn?.end(0);
      else if (r.type === "result") this.turn?.line(r);
    }
    if (this.size > 4 * ANSWER_BYTES || this.rest.length > ANSWER_BYTES) {
      this.broken = true;
      this.turn?.end(0);
    }
  }

  readonly ask: Ask = (prompt, ms) =>
    new Promise<Answer>((resolve, reject) => {
      const { child } = this.started;
      // the same question again, with what was wrong: only that is new
      const text = this.asked !== "" && prompt.startsWith(this.asked) ? prompt.slice(this.asked.length) : prompt;
      const done = (then: () => void): void => {
        clearTimeout(timer);
        clearTimeout(silent);
        this.turn = null;
        then();
      };
      const lost = (paid: number | null): void => done(() => reject(new Gone("the scout's program ended early", paid)));
      if (!this.open) return void reject(new Gone("the scout's program ended early", 0));
      const timer = setTimeout(() => ((this.broken = true), done(() => reject(late(ms)))), ms);
      // Claude Code says a word as soon as it has read the question. A version that does not may wait for the end of its input for ever
      const silent = setTimeout(() => {
        if (this.turn?.heard !== false) return;
        this.broken = true;
        lost(null);
      }, ms / 2);
      this.turn = {
        heard: false,
        // nothing was heard: it went before it took the question, so nothing was paid
        end: () => lost(this.turn?.heard === false ? 0 : null),
        line: (r) => {
          const sum = price(r.total_cost_usd);
          const usd = sum === null ? null : Math.max(0, sum - this.usd);
          if (r.is_error === true) return void ((this.broken = true), done(() => reject(new Failed(why(0, r, "", this.errors, prompt), usd, r.api_error_status))));
          if (typeof r.result !== "string") return void ((this.broken = true), lost(usd));
          this.usd = sum ?? this.usd;
          const api = price(r.duration_api_ms);
          const out = price(r.usage?.output_tokens);
          const model = api === null || out === null ? {} : { model: { ms: Math.max(0, api - this.apiMs), out, thinking: price(r.usage?.output_tokens_details?.thinking_tokens) ?? 0 } };
          this.apiMs = api ?? this.apiMs;
          done(() => resolve({ text: r.result, usd, ...model }));
        },
      };
      this.asked = prompt;
      this.sent += Buffer.byteLength(text);
      child.stdin.write(`${JSON.stringify({ type: "user", message: { role: "user", content: text } })}\n`);
    });

  last(): void {
    this.started.child.stdin.end();
  }

  /** `now`: it is not worth waiting for. */
  async close(now: boolean): Promise<void> {
    this.last();
    let timer: NodeJS.Timeout | undefined;
    if (!now && this.open) await Promise.race([this.gone, new Promise((ok) => (timer = setTimeout(ok, LEAVE_MS)))]);
    clearTimeout(timer);
    if (!this.ended) stop(this.started.child);
    this.started.done();
  }
}

/**
 * How the scout is asked. `pay` sets money aside before each call and corrects it after; it gets the bytes that the provider will count besides the prompt. A question that has
 * to be asked again in another way is paid as two.
 */
export function talk(c: Config, project: string, pay: (ask: Ask, before: () => number) => Ask): Talk {
  const ours = c.kind === "command" && isOurs(c.command);
  const none = (): number => 0;
  const quick = pay(back(c, project), none);
  const usual = ours ? pay(back(c, project, false), none) : quick;
  let line: Line | null = null;
  let used = false;
  const begin = (): void => {
    if (!ours || learned.lost >= MOST_LOST || !learned.quick || line !== null) return;
    try {
      line = new Line(c, project);
    } catch {
      line = null; // the call that follows says why
    }
  };
  const drop = async (): Promise<void> => {
    const it = line;
    line = null;
    await it?.close(true);
  };
  const ask: Ask = async (prompt, ms) => {
    const end = performance.now() + ms;
    const left = (): number => {
      const n = Math.round(end - performance.now());
      if (n < 500) throw late(ms);
      return n;
    };
    /** A provider or a gateway that does not take a request without thinking: then as before. */
    const refused = (e: unknown): boolean => ours && learned.quick && e instanceof Failed && e.status === 400;
    begin();
    if (line !== null) {
      const it: Line = line;
      try {
        used = true;
        const a = await pay(it.ask, () => it.sent)(prompt, ms);
        learned.lost = 0;
        return a;
      } catch (e) {
        if (refused(e)) learned.quick = false;
        else if (e instanceof Gone) learned.lost++;
        else throw e;
        await drop();
      }
    }
    if (learned.quick || !ours) {
      try {
        return await quick(prompt, left());
      } catch (e) {
        if (!refused(e)) throw e;
        learned.quick = false;
      }
    }
    try {
      return await usual(prompt, left());
    } catch (e) {
      if (e instanceof Failed && e.status === 400) learned.quick = true; // it was not the thinking
      throw e;
    }
  };
  return { ask, begin, last: () => line?.last(), close: async () => (used ? line?.close(false) : drop()) };
}
