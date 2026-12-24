// The Porter stemmer (M.F. Porter, "An algorithm for suffix stripping", 1980), so that "hash", "hashes" and "hashing", or "configure", "configured" and
// "configuration", are one term. Results are cached: a repository has few distinct words.

const cons = (w: string, i: number): boolean => {
  const c = w[i] as string;
  if ("aeiou".includes(c)) return false;
  return c === "y" ? i === 0 || !cons(w, i - 1) : true;
};
/** Number of vowel-consonant sequences. */
function measure(w: string): number {
  let n = 0;
  let i = 0;
  while (i < w.length && cons(w, i)) i++;
  while (i < w.length) {
    while (i < w.length && !cons(w, i)) i++;
    if (i >= w.length) break;
    n++;
    while (i < w.length && cons(w, i)) i++;
  }
  return n;
}
const hasVowel = (w: string): boolean => {
  for (let i = 0; i < w.length; i++) if (!cons(w, i)) return true;
  return false;
};
const doubled = (w: string): boolean => w.length > 1 && w[w.length - 1] === w[w.length - 2] && cons(w, w.length - 1);
const cvc = (w: string): boolean => {
  const n = w.length;
  return n > 2 && cons(w, n - 1) && !cons(w, n - 2) && cons(w, n - 3) && !"wxy".includes(w[n - 1] as string);
};

const STEP2: readonly (readonly [string, string])[] = [["ational", "ate"], ["tional", "tion"], ["enci", "ence"], ["anci", "ance"], ["izer", "ize"], ["abli", "able"], ["alli", "al"], ["entli", "ent"], ["eli", "e"], ["ousli", "ous"], ["ization", "ize"], ["ation", "ate"], ["ator", "ate"], ["alism", "al"], ["iveness", "ive"], ["fulness", "ful"], ["ousness", "ous"], ["aliti", "al"], ["iviti", "ive"], ["biliti", "ble"]];
const STEP3: readonly (readonly [string, string])[] = [["icate", "ic"], ["ative", ""], ["alize", "al"], ["iciti", "ic"], ["ical", "ic"], ["ful", ""], ["ness", ""]];
const STEP4 = ["al", "ance", "ence", "er", "ic", "able", "ible", "ant", "ement", "ment", "ent", "ion", "ou", "ism", "ate", "iti", "ous", "ive", "ize"];

function porter(word: string): string {
  let w = word;
  const cut = (s: string): string => w.slice(0, w.length - s.length);
  if (w.endsWith("sses") || w.endsWith("ies")) w = w.slice(0, -2);
  else if (w.endsWith("s") && !w.endsWith("ss")) w = w.slice(0, -1);

  let again = false;
  if (w.endsWith("eed")) {
    if (measure(cut("eed")) > 0) w = w.slice(0, -1);
  } else if (w.endsWith("ed") && hasVowel(cut("ed"))) (w = cut("ed")), (again = true);
  else if (w.endsWith("ing") && hasVowel(cut("ing"))) (w = cut("ing")), (again = true);
  if (again) {
    if (w.endsWith("at") || w.endsWith("bl") || w.endsWith("iz")) w += "e";
    else if (doubled(w) && !"lsz".includes(w[w.length - 1] as string)) w = w.slice(0, -1);
    else if (measure(w) === 1 && cvc(w)) w += "e";
  }
  if (w.endsWith("y") && hasVowel(cut("y"))) w = `${cut("y")}i`;

  for (const rules of [STEP2, STEP3]) {
    const r = rules.filter(([s]) => w.endsWith(s)).sort((a, b) => b[0].length - a[0].length)[0];
    if (r !== undefined && measure(cut(r[0])) > 0) w = cut(r[0]) + r[1];
  }
  const s4 = STEP4.filter((s) => w.endsWith(s)).sort((a, b) => b.length - a.length)[0];
  if (s4 !== undefined) {
    const base = cut(s4);
    if (measure(base) > 1 && (s4 !== "ion" || base.endsWith("s") || base.endsWith("t"))) w = base;
  }
  if (w.endsWith("e")) {
    const base = cut("e");
    if (measure(base) > 1 || (measure(base) === 1 && !cvc(base))) w = base;
  }
  if (w.endsWith("ll") && measure(w) > 1) w = w.slice(0, -1);
  return w;
}

const cache = new Map<string, string>();

/** The stem of one lowercase word. Words with anything but a-z in them, and words of up to two letters, are left alone. */
export function stem(w: string): string {
  let s = cache.get(w);
  if (s === undefined) {
    s = w.length < 3 || /[^a-z]/.test(w) ? w : porter(w);
    if (cache.size > 200_000) cache.clear();
    cache.set(w, s);
  }
  return s;
}
