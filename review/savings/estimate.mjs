// Savings estimate for Harnessify, from the Phase 0b figures of 24 December 2026.
// Arithmetic only. No model is called, no file outside this folder is read.
// Run:  node review/savings/estimate.mjs > review/savings/raw/numbers.txt
//
// Every parameter marked GUESS is a guess. The measured inputs are the table DATA
// and the search figures in SEARCH. Everything else is a model.

const out = [];
const p = (s = '') => out.push(s);
const f = (x, d = 3) => Number(x).toFixed(d);
const pct = (x, d = 1) => (100 * x).toFixed(d);
const pad = (s, n) => String(s).padStart(n);
const padr = (s, n) => String(s).padEnd(n);
const median = (a) => { const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const quant = (a, q) => { const s = [...a].sort((x, y) => x - y); const i = (s.length - 1) * q; const lo = Math.floor(i); const hi = Math.ceil(i); return s[lo] + (s[hi] - s[lo]) * (i - lo); };
const sum = (a) => a.reduce((x, y) => x + y, 0);

// ---------------------------------------------------------------------------
// Measured input: Phase 0b, eight sessions on mizan, Claude Code, claude-opus-5-5.
// ---------------------------------------------------------------------------
const DATA = [
  // id, kind, requests, cost, fixed, retrieval, generation, other, cacheWrite, cacheRead, output
  ['t1', 'inv', 12, 0.871, 0.333, 0.573, 0.093, 0.000, 74421, 657602, 7207],
  ['t2', 'inv', 10, 0.658, 0.278, 0.533, 0.171, 0.018, 50827, 454062, 8018],
  ['t3', 'inv', 10, 0.783, 0.237, 0.698, 0.063, 0.000, 67909, 548185, 6506],
  ['t4', 'inv', 11, 0.845, 0.238, 0.651, 0.111, 0.000, 71907, 572442, 7743],
  ['t5', 'chg', 17, 0.845, 0.293, 0.404, 0.280, 0.022, 56086, 861826, 11170],
  ['t6', 'chg', 12, 0.627, 0.312, 0.494, 0.179, 0.013, 49037, 562859, 6086],
  ['t7', 'chg', 5, 0.403, 0.332, 0.586, 0.073, 0.007, 40532, 179034, 2161],
  ['t8', 'chg', 11, 0.507, 0.374, 0.272, 0.175, 0.178, 40749, 442412, 4612],
].map(([id, kind, n, cost, fixed, retr, gen, other, cw, cr, o]) => ({ id, kind, n, cost, fixed, retr, gen, other, cw, cr, o }));

// List prices per million tokens for claude-opus-5-5, as written in docs/REDESIGN_PLAN.md 1.9
// (read there from the provider's list on 2026-12-10; not re-read from the price page today).
// The 1-hour cache write is 2 x input by the provider's published rule.
const PRICE = { input: 4, out: 20, write5m: 5, write1h: 8, read: 0.2 };
const FIXED_TOKENS = [23600, 32400]; // first-request fixed tokens, as reported

// Search as measured (sealed questions) and its marks.
const SEARCH = { packToday: 1900, recallAll: 0.40, recallName: 0.88, recallPlain: 0.24, precision: 0.18 };

// ---------------------------------------------------------------------------
// 1. Do the figures agree with each other?
// ---------------------------------------------------------------------------
p('=== 1. CHECK OF THE FIGURES ===');
p();
p('1a. Which price makes cost = cache write + cache read + output?');
// least squares, three unknown prices, no intercept
function solve3(A, b) { // normal equations, Gaussian elimination
  const M = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]];
  for (let r = 0; r < A.length; r++) for (let i = 0; i < 3; i++) { for (let j = 0; j < 3; j++) M[i][j] += A[r][i] * A[r][j]; M[i][3] += A[r][i] * b[r]; }
  for (let i = 0; i < 3; i++) { let piv = i; for (let k = i + 1; k < 3; k++) if (Math.abs(M[k][i]) > Math.abs(M[piv][i])) piv = k; [M[i], M[piv]] = [M[piv], M[i]]; for (let k = i + 1; k < 3; k++) { const m = M[k][i] / M[i][i]; for (let j = i; j < 4; j++) M[k][j] -= m * M[i][j]; } }
  const x = [0, 0, 0]; for (let i = 2; i >= 0; i--) { let s = M[i][3]; for (let j = i + 1; j < 3; j++) s -= M[i][j] * x[j]; x[i] = s / M[i][i]; } return x;
}
const fit = solve3(DATA.map((t) => [t.cw / 1e6, t.cr / 1e6, t.o / 1e6]), DATA.map((t) => t.cost));
p(`   free fit over the 8 rows: write ${f(fit[0], 2)}, read ${f(fit[1], 3)}, output ${f(fit[2], 2)} dollars per million`);
p('   (8 rows, 3 unknowns, costs rounded to 3 places: the fit is loose, it is here only to pick between the two list prices)');
const costAt = (t, w) => (t.cw * w + t.cr * PRICE.read + t.o * PRICE.out) / 1e6;
p('   task  reported   at 5-min write $5   at 1-hour write $8');
for (const t of DATA) p(`   ${t.id}    ${f(t.cost)}      ${f(costAt(t, 5))} (${pad(pct(costAt(t, 5) / t.cost - 1), 6)}%)    ${f(costAt(t, 8))} (${pad(pct(costAt(t, 8) / t.cost - 1), 5)}%)`);
const tot = sum(DATA.map((t) => t.cost)); const tot5 = sum(DATA.map((t) => costAt(t, 5))); const tot8 = sum(DATA.map((t) => costAt(t, 8)));
p(`   total ${f(tot)}      ${f(tot5)}                  ${f(tot8)}`);
p('   => the costs were priced with the 1-HOUR cache write ($8), not the 5-minute one ($5) that the earlier plan used.');
p(`   => no room is left for uncached input: it was under ${f(Math.max(...DATA.map((t) => Math.abs(t.cost - costAt(t, 8)))) / 4 * 1e6, 0)} tokens per session.`);
p();
p('1b. Where the money went, by billing line (at $8 / $0.20 / $20):');
const wSh = sum(DATA.map((t) => t.cw * 8 / 1e6)) / tot8, rSh = sum(DATA.map((t) => t.cr * 0.2 / 1e6)) / tot8, oSh = sum(DATA.map((t) => t.o * 20 / 1e6)) / tot8;
p(`   cache writes ${pct(wSh)}%   cache reads ${pct(rSh)}%   output ${pct(oSh)}%`);
p();
p('1c. Simple sums:');
p(`   total cost ${f(tot)} (stated 5.54)   median retrieval share ${pct(median(DATA.map((t) => t.retr)))}% (stated 55.3)`);
p('   shares add to: ' + DATA.map((t) => `${t.id} ${f(t.fixed + t.retr + t.gen + t.other)}`).join('  '));
p('   (there is no class for the user prompt; it is small and must sit inside one of the four)');
p();
p('1d. Generation share against the floor that billed output sets (output tokens x $20 / cost):');
p('   task  reported generation   floor from billed output   short by');
for (const t of DATA) { t.genFloor = t.o * PRICE.out / 1e6 / t.cost; p(`   ${t.id}    ${pad(pct(t.gen), 5)}%               ${pad(pct(t.genFloor), 5)}%                    ${pad(pct(Math.max(0, t.genFloor - t.gen)), 5)} points`); }
p(`   median floor ${pct(median(DATA.map((t) => t.genFloor)))}%, median reported ${pct(median(DATA.map((t) => t.gen)))}%.`);
p('   => in 7 of 8 sessions the generation share is BELOW what the output tokens alone cost. The split under-counts output');
p('      (thinking is billed but is mostly not in the transcript text), so fixed and retrieval are over-stated.');
p();
p('1e. Cold-start bound: if request 1 read nothing from cache, cache reads cannot exceed (requests - 1) x cache writes.');
p('   task  cache read   (n-1) x write   ratio');
for (const t of DATA) { t.coldRatio = t.cr / ((t.n - 1) * t.cw); p(`   ${t.id}    ${pad(t.cr, 7)}      ${pad((t.n - 1) * t.cw, 7)}       ${f(t.coldRatio, 2)}${t.coldRatio > 1 ? '  <-- impossible for a cold start' : t.coldRatio > 0.9 ? '  <-- only if nearly all was written at request 1' : ''}`); }
p('   => 3 sessions break the bound and 3 more only just keep it. Either request 1 read part of the fixed prompt from a');
p('      warm cache left by an earlier job in the same folder, or some requests are missing from the "requests" column.');
p();
p('1f. Fixed tokens implied by the fixed share, if all of it had been written cold at request 1:');
p('   task  fixed $   implied tokens   (stated range 23,600 to 32,400)');
for (const t of DATA) { t.fixImplied = t.fixed * t.cost / ((PRICE.write1h + PRICE.read * (t.n - 1)) / 1e6); p(`   ${t.id}    ${f(t.fixed * t.cost)}     ${pad(Math.round(t.fixImplied), 6)}`); }
p(`   => median ${Math.round(median(DATA.map((t) => t.fixImplied)))} tokens: 6 of 8 are under the stated range. Consistent with 1e: a warm start of part of the prefix,`);
p('      or the even scaling moved cost from fixed to the other classes. A cold start would have cost more than was billed.');
p();

// corrected shares -----------------------------------------------------------
// S1: raise generation to the billed floor; shrink the other classes pro rata.
// S2: also count the visible part of output re-entering the context as input (GUESS: 60% re-enters).
const REENTRY = 0.6; // GUESS: share of output tokens that stay in the context (text and tool calls; thinking partly)
for (const t of DATA) {
  const g1 = Math.max(t.gen, t.genFloor);
  t.retrS1 = t.retr * (1 - g1) / (1 - t.gen);
  const reentryCost = t.o * REENTRY * (PRICE.write1h + PRICE.read * (t.n - 1) / 2) / 1e6 / t.cost;
  const g2 = Math.max(t.gen, t.genFloor + reentryCost);
  t.genS2 = g2;
  t.retrS2 = t.retr * (1 - g2) / (1 - t.gen);
  t.fixedS2 = t.fixed * (1 - g2) / (1 - t.gen);
}
// skew: the true tokens-per-character of retrieval text is k times that of the other input classes
const skew = (r, g, k) => { const rest = 1 - r - g; return (r * k) / (r * k + rest) * (1 - g); };
p('1g. Retrieval share under corrections (median, and range over the 8):');
const rows = [
  ['as reported', DATA.map((t) => t.retr)],
  ['S1 generation raised to the billed floor', DATA.map((t) => t.retrS1)],
  ['S2 = S1 + output re-entering as input (GUESS 60%)', DATA.map((t) => t.retrS2)],
  ['S2, retrieval text scaled 0.75 x the rest (GUESS)', DATA.map((t) => skew(t.retrS2, t.genS2, 0.75))],
  ['S2, retrieval text scaled 1.33 x the rest (GUESS)', DATA.map((t) => skew(t.retrS2, t.genS2, 1.33))],
  ['S1, retrieval text scaled 1.33 x the rest (GUESS)', DATA.map((t) => skew(t.retrS1, Math.max(t.gen, t.genFloor), 1.33))],
];
for (const [name, v] of rows) p(`   ${padr(name, 52)} median ${pad(pct(median(v)), 5)}%   range ${pct(Math.min(...v), 0)} to ${pct(Math.max(...v), 0)}   inv ${pct(median(v.slice(0, 4)), 0)}  chg ${pct(median(v.slice(4)), 0)}`);
p('   How far could uneven scaling move it? The scale was 1.9 to 3.6, so one class could in principle be off by 1.9x against');
p('   another. At 1.9x either way the reported 55.3 would become ' + pct(skew(0.553, 0.141, 1 / 1.9), 0) + ' or ' + pct(skew(0.553, 0.141, 1.9), 0) + '. That is the outer limit, not a likely value.');
p();

// ---------------------------------------------------------------------------
// 2. Cost model of a session
// ---------------------------------------------------------------------------
// A session is N requests. Request j re-reads the context so far from cache, then writes what is new.
//   fixed:      F tokens, written once (a share `warm` of it is read from a cache left by an earlier session)
//   reading:    a retrieval request adds tr tokens of tool result
//   other:      a non-retrieval request adds to tokens (edit echoes, test output)
//   writing:    every request emits output (billed at the output price); REENTRY of it stays in the context
//   compaction: when the context passes `cap`, one extra request reads it, writes a summary, and the context restarts
// With the search, per question (kb baseline retrieval requests, kb*tr tokens):
//   tokens   become  pack + (1 - c*d) * kb*tr          c = coverage, d = share of covered reading the agent really skips
//   requests become  1    + (1 - c*d) * kb
// so a miss (1 - c) and distrust (1 - d) both make the agent read anyway, and the pack is paid on top.
function session(o) {
  const { N, rho, tr, to, gr, go, F, warm, pw, cap, taper } = o;
  const s = o.search; // null or {c, d, pack, kb, scout, toolTokens}
  const Fx = F + (s ? s.toolTokens : 0);
  let ctx = Fx, write = Fx * (1 - warm), read = Fx * warm, output = 0, reqs = 0, extra = 0;
  let cFixed = (Fx * (1 - warm) * pw + Fx * warm * PRICE.read) / 1e6, cRetr = 0, cGen = 0, cOther = 0;
  let live = { retr: 0, gen: 0, other: 0 }; // tokens of each class now in the context
  for (let j = 1; j <= N; j++) {
    const r = taper && j > 12 ? rho * taper : rho; // share of baseline requests at step j that are retrieval
    let wReq = 1, addR = r * tr, addO = (1 - r) * to, outTok = r * gr + (1 - r) * go;
    if (s) {
      const keep = 1 - s.c * s.d;
      wReq = (1 - r) + r * (1 / s.kb + keep);
      addR = r * (s.pack / s.kb + keep * tr);
      outTok = (1 - r) * go + r * (1 / s.kb + keep) * gr;
      extra += r / s.kb * s.scout;
    }
    if (j > 1 || true) { // each request re-reads the context so far (request 1's prefix is handled above)
      const w = j === 1 ? Math.max(0, wReq - 1) : wReq; // first request already counted for the fixed prefix
      read += w * ctx;
      cFixed += w * Fx * PRICE.read / 1e6; cRetr += w * live.retr * PRICE.read / 1e6; cGen += w * live.gen * PRICE.read / 1e6; cOther += w * live.other * PRICE.read / 1e6;
    }
    reqs += wReq;
    output += outTok; cGen += outTok * PRICE.out / 1e6;
    const addG = outTok * REENTRY;
    write += addR + addO + addG; ctx += addR + addO + addG;
    cRetr += addR * pw / 1e6; cOther += addO * pw / 1e6; cGen += addG * pw / 1e6;
    live.retr += addR; live.other += addO; live.gen += addG;
    if (cap && ctx > cap) { // compaction: read all, write a summary (GUESS 4,000 out), restart with fixed + 6,000
      const sumOut = 4000, keepTok = 6000;
      read += ctx; reqs += 1; output += sumOut;
      const shareR = live.retr / (ctx - Fx || 1), shareG = live.gen / (ctx - Fx || 1), shareO = live.other / (ctx - Fx || 1);
      const cc = (ctx * PRICE.read + sumOut * PRICE.out + keepTok * pw) / 1e6;
      cFixed += Fx * PRICE.read / 1e6; const rest = cc - Fx * PRICE.read / 1e6;
      cRetr += rest * shareR; cGen += rest * shareG; cOther += rest * shareO;
      write += keepTok; ctx = Fx + keepTok;
      live = { retr: keepTok * shareR, gen: keepTok * shareG, other: keepTok * shareO };
    }
  }
  const cost = (write * pw + read * PRICE.read + output * PRICE.out) / 1e6 + extra;
  return { cost, reqs, write, read, output, shares: { fixed: cFixed / cost, retr: cRetr / cost, gen: cGen / cost, other: cOther / cost }, retrCost: cRetr };
}

// Two profiles, calibrated to the eight sessions (targets from S2 above).
const BASE = { F: 28000, warm: 0.3, pw: PRICE.write1h, cap: 170000, taper: 0 }; // warm 0.3 and cap 170k are GUESSES (see 1e, 1f)
const PROFILE = {
  inv: { rho: 0.82, to: 600, gr: 300, go: 2350 },   // investigation: 9 of 11 requests read; the last writes the report
  chg: { rho: 0.50, to: 400, gr: 300, go: 670 },    // change: half the requests read
};
function calibrate(kind, targetShare, N) { // find tr so that the baseline retrieval share at N requests = target
  let lo = 200, hi = 20000;
  for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; const s = session({ ...BASE, ...PROFILE[kind], N, tr: mid, search: null }); if (s.shares.retr < targetShare) lo = mid; else hi = mid; }
  return (lo + hi) / 2;
}
const tgt = { inv: median(DATA.slice(0, 4).map((t) => t.retrS2)), chg: median(DATA.slice(4).map((t) => t.retrS2)) };
const SHARE_SHIFT = { low: -0.08, mid: 0, high: +0.06 }; // GUESS: room left by 1g around the S2 value
const TR = {}; for (const k of ['inv', 'chg']) { TR[k] = {}; for (const [name, sh] of Object.entries(SHARE_SHIFT)) TR[k][name] = calibrate(k, tgt[k] + sh, 11); }

p('=== 2. COST MODEL ===');
p();
p('2a. Calibration: the model at 11 requests against the eight sessions.');
p('   profile         cost $    fixed  retrieval  generation  other   write tok  read tok  output tok   tokens per reading request');
for (const k of ['inv', 'chg']) {
  const s = session({ ...BASE, ...PROFILE[k], N: 11, tr: TR[k].mid, search: null });
  const act = DATA.filter((t) => t.kind === k);
  p(`   model ${k}        ${f(s.cost)}    ${pct(s.shares.fixed, 0)}%    ${pct(s.shares.retr, 0)}%       ${pct(s.shares.gen, 0)}%        ${pct(s.shares.other, 0)}%     ${pad(Math.round(s.write), 6)}    ${pad(Math.round(s.read), 6)}    ${pad(Math.round(s.output), 5)}       ${Math.round(TR[k].mid)}`);
  p(`   actual ${k} median ${f(median(act.map((t) => t.cost)))}    ${pct(median(act.map((t) => t.fixedS2)), 0)}%    ${pct(median(act.map((t) => t.retrS2)), 0)}%       ${pct(median(act.map((t) => t.genS2)), 0)}%               ${pad(Math.round(median(act.map((t) => t.cw))), 6)}    ${pad(Math.round(median(act.map((t) => t.cr))), 6)}    ${pad(Math.round(median(act.map((t) => t.o))), 5)}   (shares as corrected in S2)`);
}
p();
p('2b. What single events cost in such a session (1-hour write price):');
const ctxTyp = 60000;
p(`   one more request at ${ctxTyp} tokens of context, 300 tokens out:        $${f(ctxTyp * 0.2 / 1e6 + 300 * 20 / 1e6, 4)}`);
p(`   1,000 tokens read once (write) + re-read on 6 later requests:      $${f(1000 * (8 + 0.2 * 6) / 1e6, 4)}`);
p(`   1,000 tokens read once + re-read on 50 later requests:             $${f(1000 * (8 + 0.2 * 50) / 1e6, 4)}`);
p(`   a pack of ${SEARCH.packToday} tokens + 6 re-reads:                              $${f(SEARCH.packToday * (8 + 1.2) / 1e6, 4)}`);
p(`   the fixed prompt, 28,000 tokens written cold:                      $${f(28000 * 8 / 1e6, 4)}   (warm: $${f(28000 * 0.2 / 1e6, 4)})`);
p('   => in short sessions a token of reading costs almost only its first write. Re-reading matters after about 40 requests.');
p();

// Search cases. c = coverage, d = displacement (GUESS), pack tokens per question, kb = baseline requests per question (GUESS).
const D = { low: 0.3, mid: 0.6, high: 0.85 };       // GUESS. The pilot ("the strong model re-read everything") says low is real.
const KB = { low: 3, mid: 4, high: 6 };             // GUESS: grep/read steps an agent needs per question
const CASES = {
  today: { c: { low: SEARCH.recallPlain, mid: SEARCH.recallAll, high: 0.60 }, d: D, pack: { low: 1900, mid: 1900, high: 1900 }, scout: 0 },
  marks: { c: { low: 0.55, mid: 0.65, high: 0.78 }, d: D, pack: { low: 4000, mid: 3200, high: 2500 }, scout: 0.0004 },
  perfect: { c: { low: 1, mid: 1, high: 1 }, d: { low: 0.7, mid: 0.9, high: 1.0 }, pack: null, need: { low: 0.45, mid: 0.30, high: 0.20 }, scout: 0.0004 },
};
// perfect: the pack is exactly the needed lines = `need` x what the agent would have read itself (GUESS 20 to 45%).
const TOOL = { low: 1500, mid: 300, high: 0 };      // tokens of tool description added to every request (300 = the plan's cap; 0 = CLI through the shell)

function saving(caseName, kind, N, lv, opt = {}) {
  const C = CASES[caseName];
  const tr = TR[kind][lv.share];
  const kb = KB[lv.kb];
  const pack = C.pack ? C.pack[lv.pack] : C.need[lv.pack] * kb * tr;
  const base = { ...BASE, ...PROFILE[kind], N, tr, ...opt };
  const a = session({ ...base, search: null });
  const b = session({ ...base, search: { c: C.c[lv.c], d: C.d[lv.d], pack, kb, scout: C.scout, toolTokens: TOOL[lv.tool] } });
  return { save: 1 - b.cost / a.cost, reqSave: 1 - b.reqs / a.reqs, a, b };
}
const MID = { share: 'mid', c: 'mid', d: 'mid', pack: 'mid', kb: 'mid', tool: 'mid' };
const KEYS = Object.keys(MID);
function grid(caseName, kind, N, opt) { // every combination of low/mid/high
  const res = []; const lv = { ...MID };
  const rec = (i) => { if (i === KEYS.length) { res.push(saving(caseName, kind, N, lv, opt).save); return; } for (const v of ['low', 'mid', 'high']) { lv[KEYS[i]] = v; rec(i + 1); } };
  rec(0); return res;
}
const mix = (fn) => (fn('inv') + fn('chg')) / 2;

p('2c. Saving on total session cost, percent. Mixed work = half investigation, half change, as in the eight.');
p('    "central" = every guess at its middle value. "likely range" = 10th to 90th percentile over all 729 combinations');
p('    of low / middle / high for the six uncertain inputs. "all" = the worst and best combination.');
p('    Long sessions: context compacts at 170,000 tokens (GUESS); the share of requests that read stays as in the eight.');
p();
p('   search          requests   central   likely range     all combinations     requests saved (central)');
const HEAD = {};
for (const cn of ['today', 'marks', 'perfect']) {
  for (const N of [11, 30, 60, 100]) {
    const cen = mix((k) => saving(cn, k, N, MID).save);
    const rq = mix((k) => saving(cn, k, N, MID).reqSave);
    const gi = grid(cn, 'inv', N), gc = grid(cn, 'chg', N); const g = gi.map((x, i) => (x + gc[i]) / 2);
    HEAD[cn + N] = { cen, lo: quant(g, 0.1), hi: quant(g, 0.9), min: Math.min(...g), max: Math.max(...g) };
    p(`   ${padr(cn, 14)}  ${pad(N, 5)}     ${pad(pct(cen), 6)}    ${pad(pct(quant(g, 0.1)), 5)} to ${pad(pct(quant(g, 0.9)), 5)}    ${pad(pct(Math.min(...g)), 6)} to ${pad(pct(Math.max(...g)), 5)}       ${pad(pct(rq), 5)}`);
  }
}
p();
p('2d. By kind of work, central values:');
p('   search          requests   investigation   change');
for (const cn of ['today', 'marks', 'perfect']) for (const N of [11, 30, 60, 100]) p(`   ${padr(cn, 14)}  ${pad(N, 5)}       ${pad(pct(saving(cn, 'inv', N, MID).save), 6)}        ${pad(pct(saving(cn, 'chg', N, MID).save), 6)}`);
p();
p('2e. Long sessions under other shapes (central values, mixed work):');
p('   shape                                               search    30      60     100');
const SHAPES = [
  ['as 2c: compaction at 170k, reading rate constant', {}],
  ['no compaction (1M window), reading rate constant', { cap: 0 }],
  ['compaction at 170k, reading halves after request 12', { taper: 0.5 }],
  ['no compaction, reading halves after request 12', { cap: 0, taper: 0.5 }],
  ['5-minute cache write ($5), otherwise as 2c', { pw: PRICE.write5m }],
  ['cold start of the fixed prompt, otherwise as 2c', { warm: 0 }],
];
for (const [name, opt] of SHAPES) for (const cn of ['today', 'marks', 'perfect']) p(`   ${padr(name, 52)}${padr(cn, 8)} ${[30, 60, 100].map((N) => pad(pct(mix((k) => saving(cn, k, N, MID, opt).save)), 5)).join('  ')}`);
p();
p('   baseline cost and shares of the long sessions (mixed work, as 2c):');
for (const N of [11, 30, 60, 100]) { const a = ['inv', 'chg'].map((k) => session({ ...BASE, ...PROFILE[k], N, tr: TR[k].mid, search: null })); p(`   ${pad(N, 4)} requests: cost $${f((a[0].cost + a[1].cost) / 2, 2)}   fixed ${pct((a[0].shares.fixed + a[1].shares.fixed) / 2, 0)}%  retrieval ${pct((a[0].shares.retr + a[1].shares.retr) / 2, 0)}%  generation ${pct((a[0].shares.gen + a[1].shares.gen) / 2, 0)}%  other ${pct((a[0].shares.other + a[1].shares.other) / 2, 0)}%`); }
p();
p('2f. Which assumption moves the result most? One input at a time from low to high, the rest at middle. Points of saving.');
p('   input                                   today (11 req)      marks (11 req)      marks (60 req)      perfect (11 req)');
const LABEL = { share: 'true reading share (-8 / +6 points)', c: 'coverage c (how much it finds)', d: 'displacement d (does the agent skip its own reading)', pack: 'pack size / needed share', kb: 'requests per question in the baseline', tool: 'tool description tokens (1,500 / 300 / 0)' };
const swing = {};
for (const key of KEYS) {
  const cells = [];
  for (const [cn, N] of [['today', 11], ['marks', 11], ['marks', 60], ['perfect', 11]]) {
    const lo = mix((k) => saving(cn, k, N, { ...MID, [key]: 'low' }).save), hi = mix((k) => saving(cn, k, N, { ...MID, [key]: 'high' }).save);
    cells.push(`${pad(pct(lo), 5)} to ${pad(pct(hi), 5)}`); if (cn === 'marks' && N === 11) swing[key] = hi - lo;
  }
  p(`   ${padr(LABEL[key], 52).slice(0, 52)} ${cells.join('    ')}`);
}
p('   order by swing at marks, 11 requests: ' + Object.entries(swing).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).map(([k, v]) => `${k} ${pct(v)}`).join(', '));
p();
p('2g. Break-even: the value of c x d below which the search costs more than it saves (mixed work, middle values otherwise):');
for (const [cn, N] of [['today', 11], ['marks', 11], ['marks', 60]]) {
  let lo = 0, hi = 1;
  for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; const C = CASES[cn]; const s = mix((k) => { const tr = TR[k].mid; const base = { ...BASE, ...PROFILE[k], N, tr }; const a = session({ ...base, search: null }); const b = session({ ...base, search: { c: m, d: 1, pack: C.pack.mid, kb: 4, scout: C.scout, toolTokens: 300 } }); return 1 - b.cost / a.cost; }); if (s < 0) lo = m; else hi = m; }
  p(`   ${padr(cn, 7)} ${pad(N, 3)} requests: c x d must exceed ${f(hi, 2)}   (this case at its middle values: ${f(CASES[cn].c.mid * 0.6, 2)})`);
}
p();

// ---------------------------------------------------------------------------
// 3. The most any reading aid can save
// ---------------------------------------------------------------------------
p('=== 3. CEILING FOR ANY READING AID ===');
p();
p('3a. Absolute bound: all reading tokens AND all reading requests vanish (impossible; the agent must see the code):');
for (const lvl of ['low', 'mid', 'high']) {
  const v = [11, 30, 60, 100].map((N) => mix((k) => { const tr = TR[k][lvl]; const base = { ...BASE, ...PROFILE[k], N, tr }; const a = session({ ...base, search: null }); const b = session({ ...base, search: { c: 1, d: 1, pack: 0, kb: 1e9, scout: 0, toolTokens: 0 } }); return 1 - b.cost / a.cost; }));
  p(`   reading share ${padr(lvl, 5)}: ${v.map((x, i) => `${[11, 30, 60, 100][i]} req ${pct(x)}%`).join('   ')}`);
}
p('3b. Practical bound: a perfect search, fully trusted, one call per question, hands over only the needed lines:');
for (const need of [0.2, 0.3, 0.45]) {
  const v = [11, 30, 60, 100].map((N) => mix((k) => { const tr = TR[k].mid; const base = { ...BASE, ...PROFILE[k], N, tr }; const a = session({ ...base, search: null }); const b = session({ ...base, search: { c: 1, d: 1, pack: need * 4 * tr, kb: 4, scout: 0.0004, toolTokens: 300 } }); return 1 - b.cost / a.cost; }));
  p(`   needed lines = ${pct(need, 0)}% of what the agent reads itself: ${v.map((x, i) => `${[11, 30, 60, 100][i]} req ${pct(x)}%`).join('   ')}`);
}
p('3c. The original goal is cost at most 60% of baseline, a saving of 40%. Combinations in the "perfect" grid that reach it:');
for (const N of [11, 30, 60, 100]) { const gi = grid('perfect', 'inv', N), gc = grid('perfect', 'chg', N); const g = gi.map((x, i) => (x + gc[i]) / 2); p(`   ${pad(N, 4)} requests: mixed ${g.filter((x) => x >= 0.4).length} of ${g.length}   investigation only ${gi.filter((x) => x >= 0.4).length} of ${gi.length}   change only ${gc.filter((x) => x >= 0.4).length} of ${gc.length}`); }
p('    and in the "marks" grid:');
for (const N of [11, 60]) { const gi = grid('marks', 'inv', N), gc = grid('marks', 'chg', N); const g = gi.map((x, i) => (x + gc[i]) / 2); p(`   ${pad(N, 4)} requests: mixed ${g.filter((x) => x >= 0.4).length} of ${g.length}   investigation only ${gi.filter((x) => x >= 0.4).length} of ${gi.length};  reaching a 20% saving: mixed ${g.filter((x) => x >= 0.2).length}, investigation ${gi.filter((x) => x >= 0.2).length};  reaching 10%: mixed ${g.filter((x) => x >= 0.1).length}, investigation ${gi.filter((x) => x >= 0.1).length}`); }
p();
p('3d. Time. Requests saved, as a share of all requests (a request is one wait for the model):');
for (const cn of ['today', 'marks', 'perfect']) p(`   ${padr(cn, 8)} investigation ${pct(saving(cn, 'inv', 11, { ...MID, d: 'low' }).reqSave, 0)} to ${pct(saving(cn, 'inv', 11, { ...MID, d: 'high' }).reqSave, 0)}%, central ${pct(saving(cn, 'inv', 11, MID).reqSave, 0)}%;   change ${pct(saving(cn, 'chg', 11, { ...MID, d: 'low' }).reqSave, 0)} to ${pct(saving(cn, 'chg', 11, { ...MID, d: 'high' }).reqSave, 0)}%, central ${pct(saving(cn, 'chg', 11, MID).reqSave, 0)}%`);
p();

// ---------------------------------------------------------------------------
// 4. Writing less
// ---------------------------------------------------------------------------
p('=== 4. WRITING LESS ===');
p();
p('4a. Output (thinking included) as a share of cost, from billed tokens:');
const outInv = DATA.slice(0, 4).map((t) => t.genFloor), outChg = DATA.slice(4).map((t) => t.genFloor);
p(`   investigations: ${outInv.map((x) => pct(x, 0)).join(', ')}  median ${pct(median(outInv))}%     changes: ${outChg.map((x) => pct(x, 0)).join(', ')}  median ${pct(median(outChg))}%     all: median ${pct(median(DATA.map((t) => t.genFloor)))}%`);
p(`   with its re-entry into the context (S2): median ${pct(median(DATA.map((t) => t.genS2)))}%`);
p('4b. Code as a share of output tokens is NOT measured. GUESS: 0 to 5% on investigations, 15 to 40% on changes');
p('    (the rest is thinking, prose, and tool calls that are not code).');
p('    A code token costs $20 as output, then $8 to enter the context, then $0.20 per later request: x1.4 + 0.01 per later request.');
p('   case                              code share of cost      saved by halving the code');
for (const [name, share, lo, hi, later] of [
  ['investigation, 11 requests', median(outInv), 0, 0.05, 5],
  ['change, 11 requests', median(outChg), 0.15, 0.40, 5],
  ['change, 60 requests', median(outChg), 0.15, 0.40, 30],
  ['the eight as a mix', median(DATA.map((t) => t.genFloor)), 0.075, 0.225, 5],
]) {
  const mult = 1 + (8 + 0.2 * later) / 20; // the code itself re-enters the context in full
  p(`   ${padr(name, 32)}  ${pad(pct(share * lo * mult), 4)} to ${pad(pct(share * hi * mult), 4)}%           ${pad(pct(share * lo * mult / 2), 4)} to ${pad(pct(share * hi * mult / 2), 4)}%`);
}
p('4c. Later reading. A line that was never written is never read again. 1,000 tokens of code not written save');
p(`    $${f(1000 * 20 / 1e6, 3)} once at writing, and $${f(1000 * 9.2 / 1e6, 4)} each time a later session would have read them in full.`);
p('    So after about 2 full later reads the reading side is the larger half. But a limit on one change does not halve the');
p('    code base: it only slows its growth. 100 changes of 150 lines, halved, leave 7,500 lines unwritten. Whether that is');
p('    a large or a small part of what later sessions read depends on the size of the repository, which is not measured here.');
p();

// ---------------------------------------------------------------------------
// 5. The fixed part
// ---------------------------------------------------------------------------
p('=== 5. THE FIXED PART ===');
p();
p('5a. The 1-hour cache write. The same eight sessions priced with the 5-minute write ($5):');
p(`   total $${f(tot8)} -> $${f(tot5)}: ${pct(1 - tot5 / tot8)}% less. Per session: ${DATA.map((t) => pct(1 - costAt(t, 5) / costAt(t, 8), 0)).join(', ')}%.`);
p('   Holds only if no pause inside a session is longer than 5 minutes. One expiry at 60,000 tokens of context costs');
p(`   $${f(60000 * (5 - 0.2) / 1e6, 3)} to rebuild; the 1-hour price costs $3 per million more on every write (about $${f(median(DATA.map((t) => t.cw)) * 3 / 1e6, 3)} per session here).`);
p('5b. Cold against warm start of the fixed prompt (28,000 tokens):');
p(`   cold $${f(28000 * 8 / 1e6, 3)}, warm $${f(28000 * 0.2 / 1e6, 4)}. As a share of the median session ($${f(median(DATA.map((t) => t.cost)))}): ${pct(28000 * 7.8 / 1e6 / median(DATA.map((t) => t.cost)), 0)}%.`);
p('   The eight sessions already look partly warm (1e, 1f), so less than this is left to gain; how much is not known.');
p('5c. A shorter tool list. Each 1,000 tokens of fixed prompt:');
for (const N of [11, 30, 100]) p(`   ${pad(N, 3)} requests: $${f(1000 * (8 + 0.2 * (N - 1)) / 1e6, 4)} cold, $${f(1000 * 0.2 * N / 1e6, 4)} warm`);
p(`   Cutting 8,000 tokens (GUESS at what could go) from a cold 11-request session: $${f(8000 * 10 / 1e6, 3)} = ${pct(8000 * 10 / 1e6 / median(DATA.map((t) => t.cost)), 0)}% of the median session.`);
p(`   The other way round: a helper that ADDS 1,500 tokens of tool descriptions costs $${f(1500 * 10 / 1e6, 3)} = ${pct(1500 * 10 / 1e6 / median(DATA.map((t) => t.cost)), 1)}% of the median session.`);
p('5d. Fewer requests. One request less at 60,000 tokens of context saves $' + f(60000 * 0.2 / 1e6 + 300 * 20 / 1e6, 3) + ` = ${pct((60000 * 0.2 / 1e6 + 300 * 20 / 1e6) / median(DATA.map((t) => t.cost)), 1)}% of the median session.`);
p('5e. Many short sessions against one long one, same work (8 x 11 requests against 1 x 88, mixed, model of section 2):');
{
  const short = mix((k) => session({ ...BASE, ...PROFILE[k], N: 11, tr: TR[k].mid, search: null, warm: 0 }).cost) * 8;
  const shortWarm = mix((k) => session({ ...BASE, ...PROFILE[k], N: 11, tr: TR[k].mid, search: null, warm: 1 }).cost) * 8;
  const long = mix((k) => session({ ...BASE, ...PROFILE[k], N: 88, tr: TR[k].mid, search: null, warm: 0 }).cost);
  const longNo = mix((k) => session({ ...BASE, ...PROFILE[k], N: 88, tr: TR[k].mid, search: null, warm: 0, cap: 0 }).cost);
  p(`   8 short, each cold: $${f(short, 2)}    8 short, fixed prompt warm: $${f(shortWarm, 2)}    1 long with compaction: $${f(long, 2)}    1 long, no compaction: $${f(longNo, 2)}`);
  p('   => short fresh sessions are the cheaper shape, as long as the fixed prompt starts warm. Long sessions pay for re-reading.');
}
p();
p('=== 6. THE EARLIER ESTIMATE, SIDE BY SIDE ===');
p();
p('   earlier plan: saving = reading share (10 to 25%) x 0.7 x share of searches where the pack is enough (60 to 80%) = 4 to 14%');
p(`   same formula with the measured share (S2 range ${pct(tgt.chg - 0.08, 0)} to ${pct(tgt.inv + 0.06, 0)}%): ${pct((tgt.chg - 0.08) * 0.7 * 0.6, 0)} to ${pct((tgt.inv + 0.06) * 0.7 * 0.8, 0)}%`);
p(`   this model, search at its marks, sessions like the eight: central ${pct(HEAD.marks11.cen)}%, likely ${pct(HEAD.marks11.lo)} to ${pct(HEAD.marks11.hi)}%`);
p(`   this model, search as today:                              central ${pct(HEAD.today11.cen)}%, likely ${pct(HEAD.today11.lo)} to ${pct(HEAD.today11.hi)}%`);
p(`   this model, perfect search:                               central ${pct(HEAD.perfect11.cen)}%, likely ${pct(HEAD.perfect11.lo)} to ${pct(HEAD.perfect11.hi)}%`);

console.log(out.join('\n'));
