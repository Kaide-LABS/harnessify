// Prompt fragments shared by every OSA stage. After the single Lock confirmation nobody is available to answer anything, so every
// model prompt says so (OSA_DIRECTIVE.md: no questions mid-run).

/** One line, prepended to every post-lock prompt. */
export const NO_QUESTIONS = "Nobody is available to answer questions: do not ask any. If something is unclear, take the most reasonable reading and say what you assumed.";

/**
 * What a TEXT call can and cannot do, stated in the prompt. A provider CLI in headless mode that decides to use a tool it was never given (a shell
 * command to read a long input, a file read, a fetch) gets the request auto-denied and produces no output at all -- found by the first live run
 * of the spec chain, where Antigravity returned nothing for Step 7 ("a tool required the \"command\" permission that headless mode cannot prompt
 * for"). OSA never widens the permission; the prompt says the call is text-in, text-out.
 */
export function toolsRule(webSearch: boolean): string {
  return webSearch
    ? "Tools: you may use web search and web fetch to check claims, and nothing else. Do not run commands and do not read or write files; everything else you need is in the inputs above. Reply with the document as text."
    : "Tools: this is a plain text call. You have NO tools: do not run commands, read or write files, browse or search. Everything you need is in the inputs above. Reply with the document as text.";
}
