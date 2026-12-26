// The text for one job, and the count of what the job used. This file reads and writes nothing.
export const TEXT = `Use as few output tokens as you can for this whole job, thinking and tool calls included, and still finish all of it.
Write the least code that does the job well.
- Think briefly: decide once and go on.
- Read only what the job needs, but never guess what a file holds.
- Write each file once, then change it with small edits. One short test for each behaviour asked for.
- No plans, no explanations, no summary.
Everything asked for comes before saving: never leave out a part, an error case or a test to save tokens.
Where the request above asks for something else than these lines, such as a long answer, an explanation or no tests, the request counts: do it in full.
When the tests pass, go through the request once, point by point, and stop. Last message: what is not done and why, at most 3 lines, or "All done."`;
/** The request as text, without its byte order mark; null if it is not UTF-8 or, as Windows PowerShell writes it, UTF-16. Such a job would be paid for and read as nonsense. */
export function requestOf(bytes: Uint8Array): string | null {
  const [a, b] = bytes;
  try {
    const text = new TextDecoder(a === 0xff && b === 0xfe ? "utf-16le" : a === 0xfe && b === 0xff ? "utf-16be" : "utf-8", { fatal: true }).decode(bytes);
    return text.includes("\0") ? null : text;
  } catch {
    return null;
  }
}
/** The command of Claude Code that a request begins with, or null. It would run in place of the request, some without asking the model at all, and end as done well (tried with 2.1.358).
 * What is no command there arrives as text, but which names are one depends on the version, the skills and the plug-ins: so every `/name` counts, and a path does not. */
export const commandIn = (request: string): string | null => /^\/[^\s/*][^\s/]*(?=\s|$)/u.exec(request.trimStart())?.[0] ?? null;
export const withText = (request: string): string => `${request.trimEnd()}\n\n${TEXT}`;

/** null: not known. It is never written as 0. */
type Known<T> = T | null;
export interface Count {
  model: Known<string>; effort: Known<string>; version: Known<string>;
  output: Known<number>; thinking: Known<number>; cache_write: Known<number>; cache_read: Known<number>; input: Known<number>;
  requests: Known<number>; start: Known<number>; dollars: Known<number>; ok: boolean;
}

const lines = (text: string): any[] =>
  text.split("\n").flatMap((l) => {
    try {
      const v = JSON.parse(l);
      return v !== null && typeof v === "object" ? [v] : [];
    } catch {
      return []; // a last line that was cut off
    }
  });

/** The result in what Claude Code printed: one object, or a list with it at the end if the person has `verbose` on. */
export function resultOf(printed: string): any {
  try {
    const all = [JSON.parse(printed)].flat();
    return all.findLast((e) => e?.type === "result") ?? null;
  } catch {
    return null;
  }
}

/** `record` is the text of the session record, `helpers` those of its helpers; null if there is none. */
export function count(result: any, record: string | null, helpers: string[]): Count {
  const answers = (text: string): any[] => lines(text).filter((l) => l.type === "assistant" && l.message?.id && l.message.model !== "<synthetic>");
  const own = answers(record ?? "");
  const ids = new Set([...own, ...helpers.flatMap(answers)].map((l) => l.message.id));
  const models = Object.values<any>(result?.modelUsage ?? {});
  const add = (values: unknown[]): Known<number> => (values.length > 0 && values.every((v) => typeof v === "number") ? (values as number[]).reduce((a, b) => a + b, 0) : null);
  const over = (key: string) => add(models.map((m) => m?.[key]));
  const efforts = new Set(own.map((l) => l.effort).filter((e) => typeof e === "string"));
  const first = own[0]?.message.usage;
  return {
    model: own[0]?.message.model ?? null,
    effort: efforts.size > 1 ? "mixed" : ([...efforts][0] ?? null),
    version: own[0]?.version ?? null,
    output: over("outputTokens"), thinking: over("thinkingTokens"), cache_write: over("cacheCreationInputTokens"), cache_read: over("cacheReadInputTokens"), input: over("inputTokens"),
    requests: own.length > 0 ? ids.size : null,
    start: add([first?.input_tokens, first?.cache_creation_input_tokens, first?.cache_read_input_tokens]),
    dollars: add([result?.total_cost_usd]),
    ok: result?.subtype === "success" && result.is_error === false,
  };
}

const say = (n: Known<number>, what: string): string => (n === null ? `${what}: not known` : `${n.toLocaleString("en-US")} ${what}`);
export function lineOf(c: Count): string {
  const thinking = c.thinking === null ? "thinking: not known" : `thinking ${c.thinking.toLocaleString("en-US")}`;
  const money = c.dollars === null ? "Dollars at list price: not known." : `${c.dollars > 0 && c.dollars < 0.005 ? "less than 0.01" : c.dollars.toFixed(2)} dollars at list price.`;
  return `hfy-job: ${say(c.output, "output tokens")} (${thinking}), ${say(c.cache_write, "written to the cache")}, ${say(c.requests, c.requests === 1 ? "request" : "requests")}, effort ${c.effort ?? "not known"}. ${money}`;
}
