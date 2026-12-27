// Loose, spoken English turned into ordinary words, so that the lists in topics.ts can judge it: slang, Nigerian and British turns of phrase, missing apostrophes, stretched letters, small slips of the
// fingers. This only makes a message readable for the lists; it lets nothing through by itself. A word that is not known here stays as it is, and then the whole message is kept back.

const pairs = (text: string): Map<string, string> => new Map(text.trim().split(/\s*[|\n]\s*/).filter((p) => p !== "").map((p) => p.split(/\s*=\s*/) as [string, string]).flatMap(([from, to]) => from.split(/\s+/).map((f): [string, string] => [f, to])));

/** One word for another. What stands for a private thing ("bf", "meds", "preg") is not here on purpose: topics.ts has it. */
const WORDS = pairs(`
u ya yu yuh = you | ur yer = your | yall y'all una = you all | urself = yourself | r = are | im = i'm | ima imma = i'm going to | iam = i am | ive = i've | dem em 'em = them | dey = is | wan = want to | don = has | na = is | wetin = what | sabi = know
abeg abegg biko pls plz plss plis pleez pleas plse pliz plox kindly = please | gimme gimmie = give me | lemme lemmi = let me | gonna gon gunna = going to | wanna = want to | gotta = have to | tryna tryina trynna = trying to | finna = going to | hafta = have to | needa = need to | oughta = ought to
shoulda = should have | coulda = could have | woulda = would have | kinda = kind of | sorta = sort of | outta = out of | dunno = don't know | idk = i don't know | cba = can't | lmk = let me know | wdym wym = what do you mean | tldr = summary
dont dnt dun don't dont't = don't | cant cnt = can't | wont = won't | doesnt dsnt = doesn't | didnt didn = didn't | isnt = isn't | arent = aren't | aint = isn't | wasnt = wasn't | werent = weren't | shouldnt shudnt = shouldn't | couldnt cudnt = couldn't | wouldnt wudnt = wouldn't | havent = haven't | hasnt = hasn't | hadnt = hadn't
thats dats = that's | whats wats = what's | wheres = where's | hows = how's | theres = there's | heres = here's | youre ur're = you're | youve uve = you've | youll ull = you'll | theyre = they're | theyve = they've | itll = it'll | lets = let's | shes = she's | hes = he's | whos = who's | wouldve = would have | shouldve = should have
shud shld = should | cud cld = could | wud wld = would | wen = when | wat wot wut = what | wer = where | wich = which | y = why | dis = this | dat = that | da d = the | den = then | wit wiv w = with | tru thru = through | n nd an' = and | evry evrey = every | evrything = everything | evrytime everytime = every time | abt bout = about | alot = a lot
bc bcz bcoz bcos cos coz cus = because | tho = though | altho = although | til till = until | nxt = next | lst = last | agn agen = again | alwys alwyz allways = always | nvr neva = never | jst jus jux = just | sth smth sumthing somethin = something | nothin nuthin = nothing | anythin = anything | everythin = everything
rn = right now | asap = soon | tmr tmrw tmw = tomorrow | mins = minutes | secs = seconds | wk = week | b4 bfor befor = before | b = be | l8r = later | gr8 = great | ez = easy | smol lil = small | v = very | rly rlly = really | def defo deffo = definitely | prob probs prolly probly = probably | obv obvs = obviously
thx thnx tnx thks tks thanx thankz ty tysm cheerz ta = thanks | sry soz sori = sorry | nvm nevermind = never mind | yh yeh yea ye yass yup = yes | nah naw nahh = no | k kk aight ight alright oki okey = ok | wagwan wassup sup yo ay ayo oi hiya heya oy howdy = hello | lit = great
msg msgs = message | pic pics img imgs = image | ans = answer | qs = questions | func funcs fn fns = function | var vars = variable | dep deps = dependency | env envs = environment | param params arg args = parameter | btn btns = button | db dbs = database | cmd cmds = command | dir dirs = folder | config configs cfg = config | repo repos = repository | auth = login | info = information | specs spec = specification | lib libs = library | ver = version
sayin = saying | yapping yappin yap waffling waffle waffling = long text | wordy = verbose | comot = remove | wey = that | dey's = is
teh hte = the | adn nad = and | taht tht = that | waht hwat = what | wiht wtih = with | jsut juts = just | fiel flie = file | tets tset = test | yuo yoi = you | mkae amke = make | nto = not | ot = to | si = is | ti = it | hwo = how | wirte wrtie = write | rnu = run | aks axe = ask
`);
const APOSTROPHES = new Map([...WORDS].filter(([from, to]) => to.replace("'", "") === from));
/** Only the missing apostrophes; every word stays. */
export const apostrophes = (text: string): string => text.replace(/(?<![\p{L}\d'])[a-z]+(?![\p{L}\d'])/gu, (w) => APOSTROPHES.get(w) ?? w);
/** Phrases, asked before the single words. */
const PHRASES: readonly (readonly [RegExp, string])[] = ([
  ["(?:make|mk) (?:u|una|you) no", "don't"], ["(?:make|mk) (?:u|una|you)(?= [a-z])", "please"], ["(?:abeg |pls |please )?no dey", "don't"], ["no wahala|no wahalla|no yawa", "ok"], ["no vex", "sorry"], ["small small", "slowly"], ["sharp sharp", "quickly"], ["talk say|say e don", "say it has"], ["e don", "it has"], ["how far", "hello"],
  ["cba (?:to |with |2 )?", "don't want to "], ["not gonna lie", ""], ["no cap|real talk|on god|on gawd|say less|for real(?: for real)?|you get me|u get me|ya get me|know what i mean|you know what i mean|if you know what i mean", ""], ["my (?:bad|b)(?![a-z])", "sorry"], ["my g(?![a-z])", ""], ["god'?s sake|heaven'?s sake", ""],
] as const).map(([from, to]) => [new RegExp(`(?<![a-z0-9'])(?:${from})(?![a-z0-9'])`, "g"), to]);
/** Says nothing at all. */
const EMPTY = new Set(`lol lool lmao lmfao rofl haha hahaha hehe heh tbh ngl smh ffs omg omds omfg wtf wth istg fr frfr icl ikr btw fyi imo imho afaik iirc innit init bruh jare jor sef sha shey abi ehn o oo oya eh ey mm hmm hm um uh erm er tsk ugh argh aargh pfft meh yikes damn dammit damnit dang darn bloody blimey
 crikey fucking fuckin fkn fckin fking freaking frickin friggin effing shit shitty crap crappy bollocks jeez jeeze gosh yknow yk  literally lowkey highkey deadass basically whatevs xoxo xx xxx x pmsl jk  aii mehn mhen chai chale ehen nawa omo`.split(/\s+/));
/** How somebody is spoken to. Only so: "my oga", "tell bro", "boss wants" speak of a person, and stay. */
const CALLED = new Set("fam bro bruv bruh bruvva bruva broski mate mates m8 dude dudes man oga boss bossman chief guy guys g geezer pal buddy homie king legend blud cuh cuz habibi folks sir ma'am claudie".split(" "));
const OF_A_PERSON = new Set("my ma me our your ur his her their the a an this that some with and n or other another tell told ask asked new old young little lil big of from for to by about meet met saw like as call called text texted is was be black white brown fat gay straight tall short single cute hot nice bad good married rich poor sick".split(" "));
const DOES = /^(?:is|was|has|had|got|gets|said|says|wants|want|keeps|needs|are|were|don|dey|came|did|does|will|died|told|left|went|who|in|at|on|from|and|n|broke|made|wrote|gave|took|thinks|thinking|been|hates|likes|loves|lost)$/;

const TOKEN = /['\p{L}\d][\p{L}\d'-]*/gu;
/** Letters that are held down: "sooooo", "plsss". Both ways of writing it that can be meant. */
const once = (w: string): string => w.replace(/(\p{L})\1{2,}/gu, "$1");
const doubled = (w: string): string => w.replace(/(\p{L})\1{2,}/gu, "$1$1");
/** Figures in place of letters: "s3x", "h1v". Read as letters, so that the lists see them. */
const LEET: Readonly<Record<string, string>> = { 0: "o", 1: "i", 3: "e", 4: "a", 5: "s", 7: "t" };
export const unleet = (text: string): string => text.replace(/(?<![\p{L}\d])(?=[a-z]*\d)(?=\d*[a-z])[a-z\d]{3,}(?![\p{L}\d])/gu, (w) => w.replace(/[013457]/g, (c) => LEET[c] as string));

/** Is it at most one slip away: one letter too few, too many or another, or two in the wrong order? For the private lists, which would rather see one too many. */
export function slip(a: string, b: string): boolean {
  if (a === b) return true;
  const d = a.length - b.length;
  if (d > 1 || d < -1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (d === 0) return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
  return d === 1 ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
}
/** Is `typed` a slip of the fingers for `word`? Fewer ways than above, as many real words are one letter apart: a letter left out, two in the wrong order, one typed twice; another letter only in a long word. */
export function slipOf(typed: string, word: string): boolean {
  if (typed[0] !== word[0] || word.length < 5 || !slip(typed, word)) return false;
  if (typed.length < word.length) return true;
  let i = 0;
  while (typed[i] === word[i]) i++;
  if (typed.length > word.length) return typed[i] === typed[i - 1];
  return word.length >= 9 || typed.slice(i + 1) !== word.slice(i + 1);
}
/** Real words and first names that look like a slip for a word of ours, from an English dictionary and lists of names. They say what they say, and are not mended. */
export const NO_SLIP = new Set(`aide algin aloe alon alow anther apologias apologist apologues avid axis baldy bellow blow brach brie brig brok brooke browse carouse catalo cerate cerated cerates certainty chap charactery chat cheer clan clea clint codding cods coeds cold
 compete complicate complicates complied complies confiture confuting constanta constrictor contusing covert crate crated crates crating daft dawn deign dependence deploring describer descries director directors dong drat droops earl earlie
 ensue escapee essa essy eternal ether evey exhorting extorting fags fallowing filer filers fina finis fist flak flay flies fore forge forgo forme forth froward fullbacks genera greta groped guss handed heder help hins hods hols ides
 immutably imparting imputable incudes inert initialism inset instillation instilling interlace interrace inverting investing laded lading lads lager laterally latter laving lest liberally liens liker liner liter lowe macs manly matte mattes
 miler minima minium minuet minuets nealy nether nigh noes norma noting objet optimiser organiser organizer pace paced paces pared parer pase pate patination patten pattens patter patters pervious perviously petty phots piker pleas precesses
 preciously prefect prese prof professes promisee pubic publisher puling quite rally rathe reactor reactors reade recognizee redactors reefer reest regaining relate resole retaining reverence revet roadability rout routs rues ruse sake sale
 sate scree screes scrip scrips serer shel shred sift sine singe sipped sippet sipping slide slier snogs sometime sore spae spilt steeps stoops stor stout stricture strolling stroy summarizer supporter sven tace tacked tale targe tats tels
 tens tess tided ties timeous tire tires tittle tittles toady tracee tread treads trick tris trow tuned unrefined vale vales waring warps wast wether whee woks wold wore wort writ writs`.split(/\s+/));

export interface Lists { /** Is it a plain English word? */ readonly plain: (word: string) => boolean; /** All of these. */ readonly all: ReadonlySet<string>; /** Is it, or is it nearly, a word of the private lists? */ readonly near: (word: string) => boolean }
/** The plain words by their first letter. Made when the first slip is met: most messages have none. */
let byLetter: Map<string, string[]> | null = null;
export function mended(word: string, lists: Lists): string | null {
  if (word.length < 4 || !/^[a-z]+$/.test(word) || NO_SLIP.has(word) || lists.near(word)) return null;
  if (byLetter === null) {
    byLetter = new Map();
    for (const w of lists.all) if (w.length >= 5 && /^[a-z]+$/.test(w)) byLetter.set(w[0] as string, [...(byLetter.get(w[0] as string) ?? []), w]);
  }
  return byLetter.get(word[0] as string)?.find((w) => slipOf(word, w)) ?? null;
}

/**
 * The message in ordinary words. `text` has small letters and no accents by now; `capital` says whether a word of it had a capital in the middle of a sentence, as a name has. More than two slips, or more than one in
 * four words, is no slip of the fingers any more: then none is mended.
 */
export function ordinary(text: string, lists: Lists, capital: (word: string) => boolean): string {
  let t = text;
  for (const [re, to] of PHRASES) t = t.replace(re, to);
  const found = [...t.matchAll(TOKEN)];
  const words = found.map((m) => m[0]);
  /** Does a part of the sentence begin before this word, or end after it? */
  const edge = (i: number, side: -1 | 1): boolean => {
    const [a, b] = side === -1 ? [found[i - 1], found[i]] : [found[i], found[i + 1]];
    return a === undefined || b === undefined || /[^\s]/.test(t.slice(a.index + a[0].length, b.index));
  };
  const light = (w: string): boolean => EMPTY.has(w) || CALLED.has(w) || /^(?:please|pls|plz|abeg|yes|yeah|yh|no|nah|ok|k|thanks|thx|hi|hello|hey|yo|oi|sorry|stop|so|and|but|well|listen|look|come on)$/.test(w);
  const known = lists.plain;
  let slips = 0;
  let at = -1;
  const read = (mend: boolean): string => {
    slips = 0;
    at = -1;
    return t.replace(TOKEN, (whole) => {
      at++;
      let w = whole;
      if (/(\p{L})\1\1/u.test(w)) w = [doubled(w), once(w)].find((x) => known(x) || WORDS.has(x) || EMPTY.has(x) || CALLED.has(x)) ?? doubled(w);
      const [before, after] = [words[at - 1] ?? "", words[at + 1] ?? ""];
      if (CALLED.has(w)) return OF_A_PERSON.has(before) || DOES.test(after) || !(edge(at, -1) || edge(at, 1) || light(before)) ? w : ""; // on no list, so it keeps the message back
      if (EMPTY.has(w)) return "";
      // the language R and the letter y of a drawing keep their names
      if ((w === "r" || w === "y" || w === "v" || w === "d" || w === "b") && /^(?:in|use|using|an?|the|x|and|with|for|of)$/.test(before)) return w;
      const said = WORDS.get(w);
      if (said !== undefined) return said;
      if (known(w)) return w;
      if (w.endsWith("in") && known(`${w}g`)) return `${w}g`;
      if (w.endsWith("in'") && known(`${w.slice(0, -1)}g`)) return `${w.slice(0, -1)}g`;
      const better = mend && !capital(w) ? mended(w, lists) : null;
      if (better === null) return w;
      slips++;
      return better;
    });
  };
  const all = read(true);
  return (slips > 2 || (slips > 1 && slips * 4 > words.length) ? read(false) : all).replace(/[^\S\n]+/g, " ").trim();
}
