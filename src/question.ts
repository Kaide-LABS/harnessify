// What a question asks for, judged by its wording alone.
import { extensionOf } from "./chunker.ts";
import { EXTENSIONS } from "./files.ts";

/** A name that stands where a caller question puts the function it asks about. */
export interface Target {
  /** As written, without "()" or back quotes. */
  readonly text: string;
  /** Written like code: camelCase, snake_case, a.b, "()" or back quotes. A plain word ("what calls render?") counts only if it is a symbol of the repository. */
  readonly coded: boolean;
}

/** Method names that are also file extensions: "res.json" is a call unless there is such a file. */
const ALSO_METHODS = new Set(["json", "html", "xml", "css", "sql", "txt", "go", "mod", "sh"]);
/** "server.ts" and "lib/app.js" name files, not the symbol "ts". `certain` is false for "res.json", which can be either. */
export function fileNameIn(text: string): { certain: boolean } | null {
  const ext = extensionOf(text);
  if (ext === "" || !EXTENSIONS.has(ext) || !/[\w-]\.\w+$/.test(text)) return null;
  return { certain: text.includes("/") || !ALSO_METHODS.has(ext) };
}

const compound = (s: string): boolean => /[^_]_+[^_]|^__?\w|[a-z][A-Z]|[A-Z]{2}[a-z]|\d[A-Za-z]*$/.test(s) || /[.:#>]/.test(s);

// The wording is matched strictly and from the start of a clause to its end. A question that only resembles one of these goes to the ordinary search, which
// also favours the callers of a name; a caller list given for another question is simply wrong.
const FILL = "(?:(?:the|our|this|that|a|an|any|its|your|my)\\s+)?(?:(?:private|public|static|internal|shared|exported|async|abstract)\\s+)?(?:(?:function|method|class|helper|hook|component|decorator|constant|type|struct|interface|macro|constructor|setting|variable)\\s+(?:called\\s+|named\\s+)?)?";
const NAME = "(`?(?:[\\p{L}_$][\\p{L}\\p{N}_$]*(?:\\.|::|#|->))*[\\p{L}_$][\\p{L}\\p{N}_$]*(?:[?!](?=\\(|`|\\s+[a-z]))?(?:\\([^()]*\\))?`?)"; // "valid?" and "save!" are names in Ruby and Elixir, if the question goes on behind them
const KIND = "(?:\\s+(?:function|method|class|helper|hook|component|decorator|constant|struct|interface|macro|constructor|setting))?";
const PLACE = "(?:in|within|inside|across|throughout|from)\\s+(?:[\\w./-]+\\s*){1,6}";
const TAIL = `${KIND}(?=\\s*(?:(?:directly|anywhere|at\\s+all|now|today|currently|itself|from)\\s*)*,?\\s*(?:$|[?.!;]|(?:outside|except|excluding|not|without|ignoring)\\b|${PLACE}(?:$|[?.!;,])|(?:and|or)\\s+\`?[\\w$.]+(?:\\(\\))?\`?\\s*(?:$|[?.!;])|and\\s+(?:what|how|why|when|where)\\s+(?:do|does|is|are)\\s+(?:they|it|each|those|these|the\\s+callers?)\\b))`;
const ASK = "(?:what|who|which|where)";
const LIST = "(?:find|list|show|every(?:thing|one|body|where)?|all|any(?:thing|one|body)?|places?|code|callers?)";
const STOP = "when|if|while|after|before|once|until|unless|happens?|because|does|did|do|is|are|was|were|be|been|has|have|how|why|to|then|and|or|but|not|should|can|could|would|will|must|makes?|lets?|stops?|prevents?|causes?|keeps?";
const mid = (more: string): string => `(?:\\s+(?:(?!(?:${STOP}${more})\\b)[\\w'-]+|do(?:es)?\\s+(?:we|you|i|they|people|anything|anyone|anybody|the\\s+code)))`;
/** "what ... calls X" or "list every ... that calls X". Not "what stops a plugin that calls X". */
const SUBJECT = `(?:${ASK}${mid("|that|who|which")}{0,6}|${LIST}${mid("")}{0,6})`;
const STRONG = "call|calls|called|calling|invoke|invokes|invoked|invoking";
const WEAK = "use|uses|used|using|run|runs|trigger|triggers|triggered|instantiate|instantiates|instantiated|instantiating|reference|references|referenced|(?:relies|rely)\\s+on|depends?\\s+on|go(?:es)?\\s+through|going\\s+through";
/** What may stand before the question itself in the same clause. */
const BEFORE = "(?:^|[.?!;,:]|\\b(?:know|see|show|show\\s+me|tell\\s+me|check|please|and|so|also|exactly|(?:within|in|inside|outside|under)\\s+[\\w./-]+(?:\\s+[\\w./-]+)?))\\s*";
const re = (s: string): RegExp => new RegExp(s, "dgiu");
const ACTIVE = re(`${BEFORE}(?:from\\s+)?${SUBJECT}\\s+(${STRONG}|${WEAK})\\s+${FILL}${NAME}${TAIL}`);
const PASSIVE = re(`${BEFORE}(?:from\\s+where|where(?:\\s+in\\s+(?:the\\s+|this\\s+)?(?:code|codebase|repo|repository|project))?|when|by\\s+(?:what|whom)|how\\s+often)(?:\\s+(?:exactly|else))?\\s+(?:is|are|was|gets?|does)\\s+${FILL}${NAME}${KIND}\\s+(?:(?:being|get|ever|actually|currently|directly)\\s+)*(${STRONG}|${WEAK})${TAIL}`);
const PASSIVE_BY = re(`${BEFORE}(?:what|who|which\\s+\\w+)\\s+(?:is|are)\\s+${FILL}${NAME}${KIND}\\s+(${STRONG}|${WEAK})\\s+by${TAIL}`);
const ANYWHERE = re(`${BEFORE}(?:is|are)\\s+${FILL}${NAME}${KIND}\\s+(?:ever\\s+|actually\\s+|still\\s+)?(${STRONG}|${WEAK})(?:\\s+(?:anywhere|at\\s+all|by\\s+any\\w*))${TAIL}`);
const NOUN = re(`\\b(callers?|call[- ]?sites?|invocations?|usages?|uses|users|consumers?|references|calls)\\s+(?:of|to|for)\\s+${FILL}${NAME}${TAIL}`);
const SECOND = /^\s*(?:and|or)\s+(`?[\p{L}_$][\p{L}\p{N}_$.]*(?:\(\))?`?)/iu;

const ARTICLE = /\b(?:the|our|this|that|a|an|any|its|your|my)\s+$/i;
const KIND_AFTER = new RegExp(`^${KIND.replace(/\?$/, "")}\\b`, "iu");

/** The functions whose callers a question asks for ("what calls X?", "where is X used?", "callers of X"). Empty if it does not clearly ask that. */
export function callerTargets(q: string): Target[] {
  const out: Target[] = [];
  const add = (raw: string, verb: string, at: number): boolean => {
    const text = raw.replace(/^`|`$/g, "").replace(/\([^()]*\)$/, "").replace(/[?!]$/, "");
    if (!raw.includes("(") && fileNameIn(text)?.certain === true) return false;
    const coded = /[(`]/.test(raw) || compound(text);
    if (!coded && !/^(?:call|invo)/i.test(verb)) return false; // "who uses storage": a plain word after a vague verb is not a clear case
    // "calls the view" speaks of a thing; "calls view" and "calls the view function" name one
    if (!coded && ARTICLE.test(q.slice(Math.max(0, at - 20), at)) && !KIND_AFTER.test(q.slice(at + raw.length, at + raw.length + 30))) return false;
    if (!out.some((t) => t.text === text)) out.push({ text, coded });
    return true;
  };
  /** `needs`: words that every match holds. Asked first, because the first use of one of the large patterns takes milliseconds. */
  const scan = (r: RegExp, verb: number, name: number, needs = /\s/): void => {
    if (!needs.test(q)) return;
    for (const m of q.matchAll(r)) {
      if (!add(m[name] as string, m[verb] as string, (m.indices?.[name] as [number, number])[0])) continue;
      const more = SECOND.exec(q.slice(m.index + m[0].length));
      if (more !== null) add(more[1] as string, "use", 0);
    }
  };
  scan(ACTIVE, 1, 2);
  scan(PASSIVE, 2, 1, /\s(?:is|are|was|gets?|does)\s/iu);
  scan(PASSIVE_BY, 2, 1, /\sby/iu);
  scan(ANYWHERE, 2, 1, /\s(?:anywhere|at\s+all|by\s+any)/iu);
  scan(NOUN, 1, 2, /\s(?:of|to|for)\s/iu);
  return out;
}

/** Does the question ask for rationale or rules (where the answer is probably prose)? Reused from KStack fusion.ts. */
export const isSpecQuestion = (q: string): boolean => /\b(?:why|reason|rationale|decision|decided|requirement|requirements|rule|rules|policy|spec|specification|prd|contract|documented|criteria|invariant|convention)\b/i.test(q);
export const wantsTests = (q: string): boolean => !/\b(?:outside|except|excluding|not|without|ignoring)\b[^.?!]{0,20}\btests?\b/i.test(q) && /\b(?:tests?|testing|spec files?|fixtures?|assertions?|coverage)\b/i.test(q);
/** Does the question ask what a name is ("what does X do", "where is X defined", or just "X")? */
export const asksDefinition = (q: string): boolean => /\b(?:what|how|where|explain|describe|show|find|define[ds]?|definition|purpose|meaning)\b/i.test(q) || !/\s/.test(q.trim());
