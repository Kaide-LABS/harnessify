// The summary in plain English. It holds numbers, random labels and public model names only.
import { CASES, HELPER, TYPIST, KEEP } from "./owner.js";
import { unpricedPart, UNPRICED_LIMIT } from "./report.js";
import { UNKNOWN_PICTURE, PAGE } from "./blocks.js";

const money = (v) => `${v <= -0.005 ? "-" : ""}$${Math.abs(v).toFixed(2)}`;
const part = (v, of) => (of > 0 ? (100 * v / of) : 0);
const pct = (v, of) => `${(Math.abs(part(v, of)) < 0.05 ? 0 : part(v, of)).toFixed(1)}%`;
const whole = (n) => Math.round(n).toLocaleString("en-US");
const yes = (ok) => (ok === null ? "cannot be judged" : ok ? "met" : "not met");
const range = (a, b) => `${money(Math.min(a, b))} to ${money(Math.max(a, b))}`;

const KINDS = [["look", "looking: search, read, list"], ["run", "running tests and commands"], ["edit", "writing and changing code"],
  ["talk", "talking and thinking"], ["other", "other tools"], ["start", "the fixed opening text"], ["person", "your own messages"]];
const PARTS = [
  ["saving new text so it can be read again", (s) => s.share.storeNew],
  ["saving old text AGAIN after switching model", (s) => s.share.storeAgainModel],
  ["saving old text AGAIN after a break", (s) => s.share.storeAgainPause1h + s.share.storeAgainPause5m],
  ["saving old text AGAIN for other reasons", (s) => s.share.storeAgainOther],
  ["reading the saved conversation again", (s) => s.share.read],
  ["writing answers, code and thinking", (s) => s.share.output],
  ["text sent without saving it", (s) => s.share.input],
];
const kindTotal = (s, k) => (s.kind[k].doing ?? 0) + s.kind[k].storing + s.kind[k].carrying;

/** `section` is restart, easy, explore or all: which of the replays R1 to R3 to print. */
export function summary(r, section = "all") {
  const { all: a, withoutLargest: w } = r;
  const out = [];
  const line = (t = "") => out.push(t);
  // with much on unpriced models, a share of the priced rest says nothing about the work
  const blind = unpricedPart(a) > UNPRICED_LIMIT;
  const share = (v, of) => (blind ? "n/a" : pct(v, of));
  const cell = (v, of) => `${money(v).padStart(10)} ${share(v, of).padStart(6)}`;
  const head = (title) => line(`\n${title.padEnd(48)}${"all work".padStart(17)}   ${"without largest".padStart(17)}`);
  const both = (label, pick) => line(`  ${label.padEnd(46)}${cell(pick(a), a.cost)}   ${cell(pick(w), w.cost)}`);
  const cases = (pick) => CASES.forEach((c) => both(`saved, ${c} case`, (s) => pick(s)[c]));

  line(`WHERE THE MONEY GOES, at list prices of ${r.priceDate} (a monthly subscription bills differently)`);
  line(`${whole(r.records.sessions)} sessions (conversations with the AI), in which the model was called ${whole(a.requests)} times, cost ${money(a.cost)}.`);
  if (a.unpriced.requests > 0) line(`NOT counted: ${whole(a.unpriced.requests)} of those, because no price is known for ${r.modelsWithoutPrice.join(", ")}.`);
  if (r.records.brokenLines > 0 || r.records.filesNotRead > 0) line(`Could not read ${whole(r.records.brokenLines)} lines and ${whole(r.records.filesNotRead)} files.`);
  const top = [...PARTS].sort((x, y) => y[1](a) - x[1](a)).slice(0, 3);
  line("\nIN SHORT");
  if (blind) {
    line(`  ${pct(unpricedPart(a), 1)} of all tokens are on models without a price. Every figure below is for the rest only, and says`);
    line("  nothing about the work as a whole: no shares are printed and no target is judged. Add the prices with --prices.");
  } else {
    for (const [name, pick] of top) line(`  ${pct(pick(a), a.cost).padStart(6)} of the money went on ${name}.`);
    line(`  The three changes below together might save ${pct(a.combined.likely, a.cost)} (bad case ${pct(a.combined.bad, a.cost)}, good case ${pct(a.combined.good, a.cost)}).`);
  }
  line("  These are sums on paper. Nothing was tried, so whether the work would stay as good is not known.");

  head("WHAT WAS PAID FOR");
  for (const [name, pick] of PARTS) both(name, pick);
  both("(reading text beyond the first 100,000 tokens)", (s) => s.share.readBeyond100k);

  line(`\nBY KIND OF STEP (all work)${"".padEnd(14)}the step   saving it   re-reading it   together   without largest`);
  for (const [k, name] of KINDS) {
    const v = a.kind[k];
    line(`  ${name.padEnd(36)}${money(v.doing ?? 0).padStart(10)}${money(v.storing).padStart(12)}${money(v.carrying).padStart(16)}${money(kindTotal(a, k)).padStart(11)}${money(kindTotal(w, k)).padStart(18)}`);
  }

  head("1. A CHEAP HELPER DOES THE LOOKING AND RUNNING");
  line(`  ${whole(a.helper.steps)} such steps came in ${whole(a.helper.rows)} rows of two or more.`);
  cases((s) => s.helper);
  for (const c of CASES) line(`  (${c}: the helper opens with ${whole(HELPER[c].start)} tokens, takes ${HELPER[c].more} times the steps, reports in 150 words; done again ${HELPER[c].redo * 100}% of the time)`);
  line("  (charged: storing the main conversation again if the helper takes longer than it stays saved, and the helper's own breaks)");

  head("2. A CHEAP MODEL TYPES THE CODE FROM SHORT NOTES");
  const o = a.output.code + a.output.notes + a.output.thinking;
  line(`  Of what the AI wrote: code ${pct(a.output.code, o)}, notes ${pct(a.output.notes, o)}, thinking and unseen ${pct(a.output.thinking, o)}.`);
  cases((s) => s.typist);
  for (const c of CASES) line(`  (${c}: notes ${TYPIST[c].notes * 100}% as long as the code; ${TYPIST[c].fails * 100}% fail, cost their notes and one more request, and are typed as before; ${TYPIST[c].readBack * 100}% is read back)`);

  head("3. KEEP IT SAVED OVER BREAKS: A READ EACH 55 MIN");
  const minutes = r.pauses.map((p) => p.minutes);
  line(`  ${whole(a.pauses.count)} breaks led to saving it again, which cost ${money(a.pauses.cost)}. Their length:`);
  line(`  ${[[0, 60, "under 1 hour"], [60, 180, "1-3 hours"], [180, 720, "3-12 hours"], [720, Infinity, "longer"]]
    .map(([from, to, name]) => `${name}: ${minutes.filter((m) => m >= from && m < to).length}`).join(", ")}. (--json lists each one.)`);
  cases((s) => s.keep);
  line(`  (likely: at most ${KEEP.likely.pays} reads a break, also after your last message; bad: up to ${KEEP.bad.pays}, but breaks of more than ${KEEP.bad.saves} are lost; good: only where it pays.`);
  line("   The reads are also paid in breaks after which nothing was saved again. Below zero means it costs more than it saves.");
  line("   The dearer one-hour saving is counted where needed.)");

  head("ALL THREE TOGETHER (nothing counted twice)");
  cases((s) => s.combined);

  if (section === "all" || section === "restart") {
    head("R1. START AFRESH WITH A SHORT NOTE WHEN CHEAPER");
    line("  Who writes the short note decides much of this, so each figure is printed twice.");
    for (const [title, pick] of [["the model writes the note", (s) => s.noted], ["the note costs nothing (no model)", (s) => s]]) {
      line(`  IF ${title.toUpperCase()}`);
      both("saved, 10,000 tokens brought back", (s) => pick(s.r1.small).saving);
      both("  of that, between jobs (you could do it by hand)", (s) => pick(s.r1.small).atBoundary);
      both("  of that, in the middle of a job", (s) => pick(s.r1.small).inside);
      both("saved, 22,000 tokens brought back", (s) => pick(s.r1.large).saving);
      both("restarts would still save, with no model switch", (s) => pick(s.r1.sameModel).saving);
    }
    line(`  Long breaks with a big conversation: ${whole(a.r1.pauses)}; already shortened by the agent itself: ${whole(a.r1.alreadyShortened)}.`);
    line("  (assumes a 30,000-token opening, 2 extra questions to find things again, every advice followed, equal quality)");
    line(`  Target 15% without the largest session: ${yes(r.passMarks.R1)}; 5% in the middle of jobs: ${yes(r.passMarks.R1insideJobs)}.`);
    line("  (the targets are judged with the note paid for)");
    line("  This is another way to deal with the breaks of point 3, so it is not in the figure for all three.");
  }
  if (section === "all" || section === "explore") {
    head("R2. ROWS OF 3 OR MORE PURE SEARCH-AND-READ STEPS");
    both("cost of rows that bring in 4,000 tokens or more", (s) => s.r2.runCost);
    line(`  The same search or lines asked again in one project: ${whole(a.r2.repeats)} of ${whole(a.r2.lookCalls)}. Target 8%: ${yes(r.passMarks.R2)}.`);
    line("  (this is what those rows cost, not what would be saved)");
  }
  if (section === "all" || section === "easy") {
    head("R3. JOBS THAT LOOK EASY ENOUGH FOR A CHEAP MODEL");
    both("cost of those jobs", (s) => s.r3.easyCost);
    line("  (a guess: a short request naming at most 3 things, no risky words, in a project that has run tests;");
    line("   only your words are judged, not what was then changed. It is what those jobs cost, not a saving.)");
    line(`  Target 15%: ${yes(r.passMarks.R3)}.`);
  }

  head("THREE SETTINGS FOR TODAY (do not add them up)");
  line("  1. let the agent's explorer use the cheap model");
  for (const c of CASES) both(`     saved, ${c} case`, (s) => s.advice.explorer[c]);
  both("2. shorten long conversations at 150,000 tokens", (s) => s.advice.shorten);
  line("  3. new conversation per job, by hand");
  both("     saved, if the model writes a note first", (s) => s.advice.freshPerJobNoted);
  both("     saved, if the note costs nothing", (s) => s.advice.freshPerJob);
  line("  and do not switch model in a long one. What staying would have saved is not known better than this:");
  line(`     all work ${range(a.noSwitch.reread, a.noSwitch.repriced)}, without largest ${range(w.noSwitch.reread, w.noSwitch.repriced)}`);
  line("     (one end: old text read instead of saved again; other end: also every later request at the first model's prices)");

  line("\nBY MODEL (all work, likely case)       cost   look+run   helper   typing   breaks   together");
  for (const [name, m] of Object.entries(r.byModel)) {
    const s = m.all;
    line(`  ${name.padEnd(30)}${[s.cost, kindTotal(s, "look") + kindTotal(s, "run"), s.helper.likely, s.typist.likely, s.keep.likely, s.combined.likely]
      .map((v, i) => money(v).padStart(i === 0 ? 9 : i === 1 ? 11 : 9)).join("")}`);
  }
  line("\nBY PROJECT (names replaced by random labels)");
  for (const p of r.byProject.slice(0, 10)) line(`  ${p.project}  ${money(p.cost).padStart(10)}`);
  if (r.byProject.length > 10) line(`  and ${r.byProject.length - 10} more (--json lists all, and each session)`);
  line(`\nPictures are counted by their size in pixels (${whole(UNKNOWN_PICTURE)} tokens if it cannot be read), PDF files at ${whole(PAGE)} tokens a page (at least that; maybe more).`);
  line("\nNo AI was asked, nothing was sent anywhere, and nothing was changed on this computer.");
  return `${out.join("\n")}\n`;
}
