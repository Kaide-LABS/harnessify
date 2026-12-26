// The look (docs/token-limit/SPEC.md, sections 2 and 3, on the branch plan/token-limit): texts, numbers and the four ways. Fixed before the first paid session.
export const SENTENCE = "Write the least code that does the job well.";
const FIRST = "Use as few output tokens as you can for this whole job, thinking and tool calls included, and still finish all of it.";
export const TEXT_A = `${FIRST}
Write the least code that does the job well.
- Think briefly: decide once and go on.
- Read only what the job needs, but never guess what a file holds.
- Write each file once, then change it with small edits. One short test for each behaviour asked for.
- No plans, no explanations, no summary.
Everything asked for comes before saving: never leave out a part, an error case or a test to save tokens.
When the tests pass, go through the request once, point by point, and stop. Last message: what is not done and why, at most 3 lines, or "All done."`;
/** In this order. M: the job's own use with the sentence; T: two thirds of it; R: what it read; old: what a session cost in the first test. */
export const JOBS = {
  complete: { M: 27_700, T: 18_500, R: 33_500, old: 0.57 },
  dbcli: { M: 19_300, T: 13_000, R: 21_500, old: 0.37 },
  sheet: { M: 21_600, T: 14_500, R: 1_000, old: 0.33 },
  cron: { M: 15_900, T: 10_500, R: 18_500, old: 0.32 },
  split: { M: 10_700, T: 7_000, R: 1_500, old: 0.17 },
  rooms: { M: 10_400, T: 7_000, R: 500, old: 0.15 },
};
const n = (x) => x.toLocaleString("en-US");
const limit = ({ M, T }) => `Token limit for this whole job: ${n(T)} output tokens and no more. Thinking, code, tests, commands and messages all count. This same job was finished before with ${n(M)}. A token countdown, if you see one, also counts what you read and the fixed start.`;
export const WAYS = {
  S: { effort: "medium", text: () => SENTENCE },
  O: { effort: "medium", text: (job) => TEXT_A.replace(FIRST, () => limit(job)) },
  W: { effort: "low", text: () => SENTENCE },
  X: { effort: "low", text: () => TEXT_A },
};
/** The countdown of way O. `start` is the first request of S's warm-up in the same block. */
export const countdown = (task, start) => start + JOBS[task].R + JOBS[task].T + 2_000;
export const countdownEnv = (total) => ({ ANTHROPIC_BETAS: "task-budgets-2026-03-13", CLAUDE_CODE_EXTRA_BODY: JSON.stringify({ output_config: { task_budget: { type: "tokens", total } } }) });
export const wanted = (request, task, way) => `${request.trim()}\n\nNobody can answer questions while you work. Where something is open, decide it yourself.\n\n${WAYS[way].text(JOBS[task])}`;
/** The three calls for cents (section 2). */
export const CALLS = [
  { total: 60_000, ask: "Run `seq 1 500` three times, one call after the other. After each one write how many tokens of your budget are left." },
  { total: 60_000, ask: "How many tokens of your budget are left?" },
  { total: 70_000, ask: "How many tokens of your budget are left?" },
];
/** Test cases of a project by running its own tests; null if that can not be read. */
export function casesOf(text, node) {
  const get = (r) => Number(text.match(r)?.[1] ?? 0);
  if (node) return /^# tests \d+$/m.test(text) ? { cases: get(/^# tests (\d+)$/m), failed: get(/^# fail (\d+)$/m), skipped: get(/^# skipped (\d+)$/m) + get(/^# todo (\d+)$/m) } : null;
  const last = text.trim().split("\n").at(-1) ?? "";
  if (!/ in [\d.]+s/.test(last)) return null;
  const one = (w) => Number(last.match(new RegExp(`(\\d+) ${w}`))?.[1] ?? 0);
  const [failed, skipped] = [one("failed") + one("errors?"), one("skipped") + one("xfailed")];
  return { cases: one("passed") + failed + skipped + one("xpassed"), failed, skipped };
}
