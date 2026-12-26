// Does a prompt correct what the assistant just did? Plain rules for English, made to be read and argued with. "yes" only for words that hardly mean anything else; whatever could
// be either is "unclear" and counts as neither. How far the rules agree with the person is measured with `adapt count --label`.

export type Verdict = "yes" | "no" | "unclear";
export interface Judged { readonly verdict: Verdict; readonly why: string }

const S = String.raw`(?:^|[.!?\n]\s*)(?:(?:oh|ok|okay|hm+|well|wait|sorry|but|ah|um|hey|please|claude)[,.!:]*\s+){0,3}`;
const start = (words: string): RegExp => new RegExp(`${S}(?:${words})`, "i");
const CLEAR: readonly [RegExp, string][] = [
  [/^\s*(?:no|nope|nah)(?:[\s]*[,.!;:\u2014-]|\s*$|\s+(?=i\b|not\b|don't\b|you\b|that\b|this\b|it\b|the\b|we\b|use\b))/i, "begins with no"],
  [start(String.raw`(?:that|this|it)(?:'s| is| was)(?: still| just| simply| completely| totally)? (?:not (?:what|right|correct|it\b|how|working|the)|wrong|incorrect|broken)`), "says it is wrong"],
  [start(String.raw`(?:that|this|it) (?:still )?(?:doesn't|does not|didn't|did not|isn't|is not) (?:work|compile|build|run|help|fix|right|correct|what)`), "says it does not work"],
  [start(String.raw`still (?:not|broken|wrong|fail\w*|the same|doesn't|does not|getting|no\b)`), "says it is still wrong"],
  [/\bnot what i (?:asked|meant|wanted|said)\b|\bi (?:said|meant|asked for|already (?:said|told|asked))\b|\bi (?:didn't|did not|never) (?:ask|want|say|mean)\b|\blike i said\b/i, "refers to what was asked before"],
  [start(String.raw`(?:undo|revert|roll back|put (?:it|that|this) back|take (?:it|that|this) (?:back|out))\b`), "asks to undo"],
  [start(String.raw`(?:stop|don't do (?:that|this)|do not do (?:that|this))\b(?! (?:the|at|when|if)\b)`), "asks to stop"],
  [/\byou (?:forgot|missed|broke|deleted|removed|ignored|misunderstood|misread|were supposed|weren't supposed|should have|shouldn't have|didn't|did not|haven't|have not)\b/i, "names a mistake"],
  [start(String.raw`(?:wrong|incorrect|not like (?:that|this)|not (?:that|this) (?:one|file|way)|try again|do it again|redo)\b`), "rejects the result"],
];
const MAYBE = /\b(?:actually|instead|rather|should(?:n't| not)? (?:be|have)|not (?:quite|really|yet|good|enough)|too (?:long|much|many|short|complicated|verbose|big|slow)|shorter|simpler|why (?:did|do|are|is|does|didn't) (?:you|it|this|that)|are you sure|again|error|fails?|failed|failing|wrong|broken|bug|doesn't|does not|don't|do not|isn't|is not|not|no|without|unnecessary|undo|revert|fix (?:it|that|this)|change (?:it|that|this) (?:back|to)|only|just|but|however|still|wait|stop|never|always|hmm+)\b/i;
/** After a blunt "no", these may as well agree: "no, that is fine". */
const AGREES = /\b(?:fine|great|good|perfect|thanks|thank you|keep (?:it|that|this|them)|leave (?:it|that|this|them)|as (?:it )?is|continue|carry on|go ahead)\b/i;
/** A few of these stand in nearly every English sentence. */
const ENGLISH = /\b(?:the|a|an|to|and|is|it|in|of|for|that|this|with|on|you|please|can|now|what|how|all|yes|ok|okay|go|run|add|make|use|commit|continue|thanks|thank|great|good|done|next|do|try|fix|show|test|tests|write|create|update|remove|push|looks|sure|perfect|explain|check|look|also|proceed|yep|yeah|nice|cool)\b/i;

const words = (t: string): Set<string> => new Set(t.toLowerCase().match(/[\p{L}\p{N}_]+/gu) ?? []);
/** How much two prompts share, 0 to 1. */
export function alike(a: string, b: string): number {
  const [x, y] = [words(a), words(b)];
  const both = [...x].filter((w) => y.has(w)).length;
  return both === 0 ? 0 : both / (x.size + y.size - both);
}

export function judge(text: string | null, command: string | null, before: string | null): Judged {
  if (command !== null) return { verdict: "no", why: "a command" };
  if (text === null) return { verdict: "unclear", why: "its text was not kept" };
  const plain = text.replace(/[\u2018\u2019]/g, "'");
  if (/^\s*no (?:problem|worries|need|thanks|thank you|rush|more|issues?|errors?)\b/i.test(plain)) return { verdict: /need/i.test(plain) ? "unclear" : "no", why: "a friendly no" };
  const agrees = AGREES.test(plain);
  let doubt = false;
  for (const [re, why] of CLEAR) if (re.test(plain)) {
    if (!(agrees && why === "begins with no")) return { verdict: "yes", why };
    doubt = true;
  }
  if (doubt) return { verdict: "unclear", why: "begins with no, but agrees" };
  if (before !== null && words(before).size >= 5) {
    const same = alike(before, plain);
    if (same >= 0.8) return { verdict: "yes", why: "asks the same again" };
    if (same >= 0.5) return { verdict: "unclear", why: "much like the prompt before" };
  }
  if (MAYBE.test(plain)) return { verdict: "unclear", why: "could be a correction or a new wish" };
  if (!ENGLISH.test(plain)) return { verdict: "unclear", why: "not recognised as English" };
  return { verdict: "no", why: "no sign of a correction" };
}
