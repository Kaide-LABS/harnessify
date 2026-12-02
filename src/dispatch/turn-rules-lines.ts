// The one line of the shared executor context's "Turn rules" that says how the builders of a phase are split, in its two forms. The context file is
// written once per phase for every build turn (`src/osa/step14.ts`), so it can only describe the ordinary build: two builders in sequence, Part A the
// first's and Part B the second's. A builder in a part's worktree (SW5 parts) builds ONE part in both of its turns, so the prompt swaps this line for
// the second form (`buildExecutorPrompt`, with `builder.part` set). Sequential builds never see the second form.

/** The ordinary line, byte for byte as step 14 writes it into the context file. */
export const TWO_AGENT_RULE_LINE =
  "- If you are a builder, you are one of two coding agents building this phase in sequence, followed by a review. Part A of the spec is the first agent's and Part B the second's; your turn instructions say which agent you are, and your own part is your assignment. The review judges the whole phase.";

/** The line a builder in a part's worktree reads instead: no part is tied to a turn. */
export const PART_WORKTREE_RULE_LINE =
  "- If you are a builder, this worktree builds one part of the phase, in two builder turns, while other builders build the other parts in other worktrees. Your turn instructions name your part and the files that are yours; your own part is your assignment, in both turns. The review judges the whole phase once the parts are combined.";

/** `text` with the ordinary line swapped for the part-worktree line; `text` itself when it does not hold the ordinary line. */
export function forPartWorktree(text: string): string {
  return text.includes(TWO_AGENT_RULE_LINE) ? text.replace(TWO_AGENT_RULE_LINE, () => PART_WORKTREE_RULE_LINE) : text;
}
