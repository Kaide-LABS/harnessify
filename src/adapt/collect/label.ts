// What a message is about, as labels from the closed lists in form.ts. Plain rules for English, made to be read and argued with; no model. They look at how a sentence begins and at a few words that
// hardly mean anything else. Where they are not sure there is no label. A message that is private, or may be, gets none at all, and looks in the record like any other that was not understood.

import { NAMES } from "./form.ts";
import type { REACTIONS, REASONS, SIZES, STAGES, TASKS, Value } from "./form.ts";
import { judge } from "./judge.ts";
import { inPlainWords, mayBePrivate } from "./topics.ts";

type Task = (typeof TASKS)[number];
type Stage = (typeof STAGES)[number];

const ALSO: Readonly<Record<string, string>> = {
  python: "python3?|py", javascript: "javascript|js", typescript: "typescript|ts|tsx", go: "golang|go (?:code|module|modules|server|service|program|test|routine)", rust: "rust|cargo\\.toml", "c++": "c\\+\\+|cpp", "c#": "c#|csharp|\\.net", swift: "swift(?:ui)? (?:view|code|app|class|file|package)|swiftui",
  sql: "sql", css: "s?css", bash: "bash|shell script", markdown: "markdown|md", json: "json", yaml: "ya?ml", regex: "regex(?:es)?|regular expressions?", latex: "latex", svg: "svgs?", html: "html5?",
  git: "git", github: "github(?! actions)", "github actions": "github actions?", docker: "docker(?:file)?", kubernetes: "kubernetes|k8s", aws: "aws", azure: "azure", "google cloud": "google cloud|gcp", windows: "windows (?:pc|computer|\\d+|machine)|(?:on|for|under) windows", linux: "linux|ubuntu|debian", macos: "macos|mac os",
  react: "react(?:js)?(?! to\\b)", vue: "vue(?:js)?", angular: "angular", "next.js": "next\\.?js", node: "node(?:\\.?js)?(?= (?:script|server|version|module|app|process|project)|\\.?js|$)", express: "express(?:\\.?js)? (?:server|app|route|api)|expressjs", rails: "(?:ruby on )?rails", spring: "spring boot|spring (?:app|service)", bun: "bun (?:run|install|test|add)",
  electron: "electron app|electron", make: "makefile", black: "black (?:formatter|formatting)|(?:run|with|use) black", uv: "uv (?:run|pip|sync|add)|(?:with|use) uv", pip: "pip3?", poetry: "poetry (?:install|run|add|lock)|(?:with|use) poetry", cargo: "cargo", vite: "vite", vercel: "vercel",
  postgres: "postgres(?:ql)?|psql", mongodb: "mongo(?:db)?", sqlite: "sqlite3?", excel: "excel|xlsx", word: "word (?:document|file|doc)|(?:in|from|to) word(?= (?:document|file)|$)|docx", powerpoint: "powerpoint|pptx", vscode: "vs ?code|visual studio code",
};
const FIND: readonly (readonly [string, RegExp])[] = NAMES.map((n) => [n, new RegExp(`(?<![a-z0-9_-])(?:${ALSO[n] ?? n.replace(/[.+#]/g, "\\$&")})(?![a-z0-9_+#-])`, "i")]);
export const namesIn = (text: string): string[] => FIND.filter(([, re]) => re.test(text)).map(([n]) => n).slice(0, 8);

const TEST = "(?:tests?|pytest|jest|vitest|cypress|playwright|test suite|specs?)";
const DOCS = "(?:read ?me|docs?|documentation|docstrings?|change ?log|comments?|guide|manual|wiki)";
const PROSE = "(?:e-?mails?|mails?|letter|post|blog|article|text|paragraph|introduction|story|description|sentence|essay|notes|poem|message|speech|abstract|caption|newsletter|bullet points|words|tweet|chapter)";
const LOOKS = "(?:css|colou?rs?|fonts?|layout|responsive|logo|icons?|padding|margins?|align(?:ed|ment)?|cent(?:er|re)|blue|red|green|grey|gray|dark|bigger|smaller screens?|small screens?|overlaps?|figma|tailwind|draw|space|spacing|pretty|prettier|nicer|ugly)";
const DATA = "(?:csv|excel|spreadsheet|sql query|database|mysql|postgres(?:ql)?|mongodb|sqlite|table|rows|data|sheet|averages?|per (?:month|week|day|year|city))";
/** Asked of each part of a message, from its beginning; the first that fits says it. */
const RULES: readonly (readonly [Task, RegExp])[] = [
  ["plan", /^(?:plan|outline|brainstorm|propose|suggest)\b(?! (?:the|a) (?:route|trip|day|week))|^(?:make|write|give me|show me|draft) (?:me )?(?:a |the |your )?(?:short |rough |detailed )?plan\b|^let(?:'s|s| us) (?:think|plan|discuss|talk)|^give me (?:\w+ )?(?:options|ideas|suggestions|proposals)|^how (?:should|could|would) (?:we|i|you) (?:approach|structure|organi[sz]e|split|design)|^what (?:would be|is|'s) the best (?:way|approach)|^before you (?:start|begin|write|code)|^(?:just|only) a (?:plan|proposal)/],
  ["setup", /^(?:install|configure|set ?up)\b|^(?:how do i|help me) (?:install|configure|set ?up)\b|^add (?:eslint|prettier|ruff|black|mypy|husky|webpack|vite|tailwind)\b|^(?:create|make) (?:a |an |the )?(?:\w+ )?virtual environment/],
  ["release", /^(?:deploy|release|publish|ship|roll out|bump)\b|^(?:put|bring|get|take) (?:it|this|that|the \w+) (?:online|live|into production)|^prepare (?:the |a )?release|^(?:build|push) .{0,40}\b(?:and )?deploy\b/],
  ["git", /^(?:commit|push|merge|rebase|squash|cherry-?pick|stash|amend)\b|^(?:open|create|make|start|switch to|delete) (?:me )?(?:a |an |the )?(?:new |draft |git )*(?:branch|pull request|pr|merge request)\b|^(?:resolve|fix|solve) .{0,20}\bconflicts?\b|^revert .{0,20}\bcommits?\b|^what (?:has )?changed .{0,20}\bgit\b|^don't commit\b|^do not commit\b/],
  ["test", new RegExp(`^(?:test|retest)\\b(?! (?:user|data|page)\\b)|^(?:run|re-?run|execute|write|add|create|extend) (?:me )?(?:a |an |the |all |some |more |unit |new |\\w+ )*${TEST}\\b|^make sure .{0,60}\\b(?:works?|passes|pass)\\b`)],
  ["document", new RegExp(`^document\\b|^(?:write|add|update|improve|extend|create|explain) .{0,50}\\b${DOCS}\\b|^convert .{0,30}\\bmarkdown\\b`)],
  ["review", /^(?:review|check|double[- ]?check|proofread|look over|go over|inspect|audit|critique)\b|^is (?:this|that|it) (?:safe|ok|okay|correct|right|good enough|secure|ready)\b|^are there (?:any )?(?:mistakes|errors|problems|bugs|issues|typos)|^see if there (?:are|is)|^give me (?:some )?feedback|^what could go wrong/],
  ["explain", /^(?:explain|describe) (?:me |to me )?|^(?:can|could) you explain\b|^(?:tell me|show me) (?:how|why|what)\b|^(?:what|which) (?:is|are|does|do) (?:the )?(?:difference|this|that|these|a |an |it|\w+ \w+ (?:mean|do|show|actually))|^what (?:does|do|happens|happened)\b(?! you (?:think|want))|^how (?:does|do|is|are)\b(?! i (?:install|set))|^why\b(?! (?:did|don't|do|are|have) you)|^what's the (?:difference|point)/],
  ["search", /^(?:find|search|look up|locate|grep)\b(?! (?:out|a (?:way|solution|better)))|^where(?:'s| is| are| do| does)\b|^which (?:file|files|function|module|library|package|page)\b|^list (?:all|every|the) (?:places|files|usages|callers|functions)|^show me (?:every|all|the) (?:files?|places|usages)|^do we (?:already )?have\b|^is there (?:a|an|any) (?:newer|existing|function|library|package|way|version)/],
  ["fix", /^(?:fix|repair|mend|debug|solve|correct)\b|\b(?:doesn't|does not|don't|do not|didn't|did not|isn't|is not) (?:work|working|compile|build|load|start|open|run)\b|\bdoes nothing\b|\bstill (?:broken|failing|fails)\b|\b(?:crash(?:es|ed)|exception|segfault|traceback|stack trace)\b|\b(?:returns?|throws?|gives?|shows?) (?:me )?(?:an? )?(?:error|404|500|502|503)\b|^(?:there is|there's|i get|i'm getting) an? .{0,30}\b(?:error|bug)\b|^the .{0,40}\b(?:breaks|is broken|fails)\b/],
  ["data", new RegExp(`^(?:plot|calculate|compute|aggregate|visuali[sz]e|chart)\\b|^(?:write|create|make|build) .{0,20}\\bsql quer|^(?:import|export|migrate|group|clean|turn|convert|sort|sum|filter|merge|load|analy[sz]e|deduplicate) .{0,60}\\b${DATA}\\b`)],
  ["write", new RegExp(`^(?:translate|shorten|summari[sz]e|rephrase|reword|paraphrase)\\b|^(?:write|draft|rewrite|compose|polish) (?:me )?(?:.{0,40} )?${PROSE}\\b|^(?:make|turn) .{0,40}\\b${PROSE}\\b`)],
  ["design", new RegExp(`^(?:make|change|style|restyle|give|center|centre|align|pick|use|draw|move|put|design|redesign)\\b.{0,80}\\b${LOOKS}\\b|^(?:center|centre|align|style|restyle|redesign|design|draw)\\b|^the (?:button|font|menu|text|header|footer|page|image|icon|logo|title|sidebar|box|table|form)s? .{0,50}\\b(?:too (?:close|big|small|dark|light|wide|narrow)|ugly|overlaps?|not aligned|cut off)\\b`)],
  ["change", /^(?:refactor|rename|move|remove|delete|replace|convert|simplify|extract|split|clean up|inline|restructure|change|switch|modify|use) (?!case)|^make (?:it|this|that|the \w+) (?:async|generic|reusable|optional|private|public|configurable|a function|a class|static|recursive)\b/],
  ["build", /^(?:build|create|implement|develop|code|program|scaffold|generate)\b(?! (?:fails|breaks|is|was))|^(?:add|make|write) (?:me )?(?:a|an|another|new|some|support)\b|^i (?:need|want) (?:a|an) /],
];
const STAGE_OF: Readonly<Record<Task, Stage>> = { plan: "plan", search: "plan", explain: "plan", review: "check", test: "check", git: "finish", release: "finish", fix: "make", build: "make", change: "make", document: "make", write: "make", data: "make", design: "make", setup: "make" };
/** What may stand before the wish itself. */
const POLITE = /^(?:(?:ok(?:ay)?|yes|yep|great|good|perfect|nice|thanks|thank you|cool|well|so|now|next|then|and|also|first|no|please|pls|hey|hi|claude|just|again|actually|finally|can you|could you|would you|will you|can we|could we|i want you to|i'd like you to|you should|go ahead and|let's|try to|help me(?: to)?)[ ,.!:]+)+(?=\S)/;
const NO_CODE = /\b(?:do not|don't|dont|no|without) (?:write|change|touch|any|edit|make)?\s?(?:any )?(?:code|changes?|anything)(?: yet)?\b|\bno changes\b/;

export function taskOf(text: string): { task: Task | null; stage: Stage | null } {
  const plain = text.toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/\s+/g, " ").trim();
  // more than a few sentences rarely ask for one thing only
  const parts = plain.split(/(?<=[a-z0-9)"'])[.!?;:,]+\s+|\n/).map((p) => p.trim()).filter((p) => p !== "").slice(0, 6);
  for (const part of parts) {
    // the opening words go, unless they are the wish themselves ("let's think about it")
    for (const p of new Set([part, part.replace(POLITE, "")])) {
      const found = RULES.find(([, re]) => re.test(p))?.[0];
      if (found !== undefined) return { task: found, stage: NO_CODE.test(plain) ? "plan" : STAGE_OF[found] };
    }
  }
  return { task: null, stage: NO_CODE.test(plain) ? "plan" : null };
}

const AGREES = /^(?:(?:ok(?:ay)?|yes|yep|yeah|and|so|wow|ah)[ ,.!]+)*(?:thanks|thank you|thx|great|perfect|nice|good|excellent|awesome|lovely|wonderful|exactly|looks (?:good|great|fine)|that(?:'s| is| looks| works)(?: \w+)? (?:perfect|great|good|right|fine|it|well)|well done|works (?:now|great|well))\b(?! (?:question|morning|evening|afternoon|idea but))|^(?:yes|yep|yeah)(?: please| exactly)?[ .!]*$/i;
const ENGLISH = /\b(?:the|a|an|and|is|it|in|of|for|that|this|with|on|you|please|can|now|what|how|all|to|my|me)\b/i;
export const sizeOf = (chars: number): (typeof SIZES)[number] => (chars <= 60 ? "short" : chars <= 300 ? "medium" : "long");

/** What is kept of a message that nobody was sure about. */
export const UNLABELLED = { labelled: false, reaction: null, why: null, task: null, stage: null, names: null, size: null, pasted: null, quoted: null, command: null } as const satisfies Record<string, Value>;
export interface Said { readonly text: string | null; readonly chars: number; readonly pasted: number; readonly quoted: number; /** From our list. */ readonly command: string | null; /** The typed message before it. */ readonly before: string | null; readonly hidden: (text: string) => boolean }
/** The labels of one message. Its text is read here and goes no further. */
export function labels(m: Said): Record<string, Value> {
  const all = m.text ?? "";
  if (all !== "" && (m.hidden(all) || mayBePrivate(all))) return { ...UNLABELLED };
  // slang and slips in ordinary words, which is what the rules know
  const said = m.text === null ? null : inPlainWords(m.text);
  const j = judge(said, m.command, m.before === null ? null : inPlainWords(m.before));
  const english = ENGLISH.test(said ?? "") || j.why !== "not recognised as English";
  const { task, stage } = english && said !== null ? taskOf(said) : { task: null, stage: null };
  const names = m.text === null ? [] : namesIn(all);
  // one look for everything that says little: a private message must not be the only one that is empty
  if (j.verdict === "unclear" && task === null && names.length === 0) return { ...UNLABELLED };
  const reaction: (typeof REACTIONS)[number] = j.verdict === "yes" ? "corrected" : j.verdict === "unclear" ? "unclear" : AGREES.test((said ?? "").trim()) ? "agreed" : "none";
  return { labelled: true, reaction, why: j.why as (typeof REASONS)[number], task, stage, names: names.length === 0 ? null : names, size: sizeOf(m.chars), pasted: m.pasted > 0, quoted: m.quoted > 0, command: m.command };
}
