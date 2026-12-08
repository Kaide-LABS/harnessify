// The one line of the shared executor context's "Turn rules" that says how the builders of a phase are split, in its two forms. The context file is
// written once per phase for every build turn (`src/osa/step14.ts`), so it can only describe the ordinary build: two builders in sequence, Part A the
// first's and Part B the second's. A builder in a part's worktree (SW5 parts) builds ONE part, whichever turn it is, so the prompt swaps this line for
// the second form (`buildExecutorPrompt`, with `builder.part` set). Sequential builds never see the second form.

/** The ordinary line, byte for byte as step 14 writes it into the context file. */
export const TWO_AGENT_RULE_LINE =
  "- If you are a builder, you are one of two coding agents building this phase in sequence, followed by a review. Part A of the spec is the first agent's and Part B the second's; your turn instructions say which agent you are, and your own part is your assignment. The review judges the whole phase.";

/** The line a builder in a part's worktree reads instead: no part is tied to a turn. */
export const PART_WORKTREE_RULE_LINE =
  "- If you are a builder, this worktree builds one part of the phase, while other builders build the other parts in other worktrees. Your turn instructions name your part and the files that are yours; your own part is your assignment. The review judges the whole phase once the parts are combined.";

/** `text` with the ordinary line swapped for the part-worktree line; `text` itself when it does not hold the ordinary line. */
export function forPartWorktree(text: string): string {
  return text.includes(TWO_AGENT_RULE_LINE) ? text.replace(TWO_AGENT_RULE_LINE, () => PART_WORKTREE_RULE_LINE) : text;
}

/** The ordinary context's commit rule, byte for byte as step 14 writes it. It speaks of an earlier agent, so a sole builder reads another. */
export const COMMIT_RULE_LINE =
  '- Every coding agent must finish with at least one real commit. If the earlier agent seems to have finished everything, do not report "nothing to do": check the work against every acceptance criterion and your own part, then add the missing tests, edge cases or documentation and commit that. Never make an empty or cosmetic commit.';

/** The lines a light phase (one builder turn) reads instead of {@link TWO_AGENT_RULE_LINE} and {@link COMMIT_RULE_LINE}. */
export const ONE_BUILDER_RULE_LINE =
  "- If you are a builder, you are the only coding agent building this phase, followed by a review. The whole phase is your assignment, every part section of its spec included. The review judges the whole phase.";
export const ONE_BUILDER_COMMIT_RULE_LINE =
  "- The coding agent must finish with at least one real commit: check the work against every acceptance criterion before you report. Never make an empty or cosmetic commit.";

/** `text` with the two-agent lines swapped for the one-builder lines; lines `text` does not hold are left alone. */
export function forSoleBuilder(text: string): string {
  return text.replace(TWO_AGENT_RULE_LINE, () => ONE_BUILDER_RULE_LINE).replace(COMMIT_RULE_LINE, () => ONE_BUILDER_COMMIT_RULE_LINE);
}
