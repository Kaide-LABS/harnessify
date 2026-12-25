#!/usr/bin/env python3
"""Arithmetic for docs/search-spec/SPEC.md. No model, no network, no input files.

Run:  python3 docs/search-spec/raw/arithmetic.py > docs/search-spec/raw/arithmetic_output.txt

Every number is labelled in the output as one of
  [measured]  taken from docs/search-spec/EVIDENCE.md, SAVINGS_ESTIMATE.md 1.1, or the replay figures given in the task
  [guess]     an input nobody has measured; section 7 of SPEC.md says what would measure it
  [model]     arithmetic on the two kinds above
"""
from itertools import product
from math import ceil, exp, log, sqrt

# ---------------------------------------------------------------- measured inputs
TOTAL_USD = 5.54            # eight sessions, list price            EVIDENCE.md
SESSIONS = 8
SHARE = {                   # percent of cost, pooled               EVIDENCE.md
    "reading": 35.0, "fixed start": 22.6, "connector lists": 15.9, "command results": 1.5,
    "thinking": 6.0, "code written": 6.3, "tool calls": 6.2, "text written": 6.5,
}
WHOLE_FILE = 19.4           # saving if every whole-file read vanished   replay, task statement
OUTLINE_SPEC = 3.6          # outline ceiling as specified               replay, task statement
OUTLINE_ALL = 8.5           # outline ceiling, every print over 12,000 characters
W1H, W5M, READ, OUT = 8.0, 5.0, 0.20, 20.0      # USD per million tokens
REQ_LOW, REQ_MID, REQ_HIGH = 5, 11, 17          # requests in a session (5 to 17; 11 is the middle)
CONNECTOR_TOKENS = (12_000, 13_000)
COST_5M, COST_1H = 4.183, 5.537                 # SAVINGS_ESTIMATE.md 1.1, same eight sessions

MEAN = TOTAL_USD / SESSIONS
C = SHARE["connector lists"]
F = SHARE["fixed start"]


def p(*a):
    print(*a)


def usd_of_tokens(tokens, requests_after):
    """Text that enters the context once and is re-read on each later request."""
    return tokens * W1H / 1e6 + tokens * requests_after * READ / 1e6


def pct(usd):
    return 100.0 * usd / MEAN


p("ARITHMETIC FOR SPEC.md   (all percentages are percent of the cost of a session like the eight measured)")
p()
p("1. CHECKS ON THE INPUTS")
p(f"  shares add to {sum(SHARE.values()):.1f} percent [measured]")
p(f"  mean session ${MEAN:.4f} [measured: {TOTAL_USD} / {SESSIONS}]")
for k, v in SHARE.items():
    p(f"    {k:16s} {v:5.1f}%   ${v / 100 * MEAN:.3f} a session")
lo = usd_of_tokens(CONNECTOR_TOKENS[0], REQ_MID - 2)
hi = usd_of_tokens(CONNECTOR_TOKENS[1], REQ_MID - 2)
p(f"  connector lists, priced from their size: {CONNECTOR_TOKENS[0]:,} to {CONNECTOR_TOKENS[1]:,} tokens arriving at request 2 of {REQ_MID}")
p(f"    = ${lo:.3f} to ${hi:.3f} a session [model]; the measured share is ${C / 100 * MEAN:.3f}. Same size, so the two agree.")
p(f"  reading that is not whole-file printing: {SHARE['reading'] - WHOLE_FILE:.1f} percent [model: 35.0 - 19.4]")
p()

p("2. WHAT ONE THING COSTS  [model, list price, one-hour cache]")
for n in (REQ_LOW, REQ_MID, REQ_HIGH):
    u = usd_of_tokens(1000, n - 1)
    p(f"  1,000 tokens present from the first request, session of {n:2d} requests: ${u:.4f} = {pct(u):.2f}%")
REQUEST_USD = 60_000 * READ / 1e6 + 300 * OUT / 1e6
Q = pct(REQUEST_USD)
p(f"  one extra request (60,000 tokens of context re-read, 300 tokens written) [guess for the sizes]: ${REQUEST_USD:.3f} = {Q:.2f}%")
for name, tok in (("notice of switched-off items, 60 tokens", 60), ("pointer block, 300 tokens", 300), ("pointer block, 600 tokens", 600)):
    u = usd_of_tokens(tok, REQ_MID - 1)
    p(f"  {name}: ${u:.4f} = {pct(u):.2f}%")
p(f"  one cache write equals {W1H / READ:.0f} cache reads (one-hour) or {W5M / READ:.0f} (five-minute)")
INVALIDATION = 60_000 * (W1H - READ) / 1e6
p(f"  one mid-session change that makes the agent rewrite its cache at 60,000 tokens of context: ${INVALIDATION:.3f} = {pct(INVALIDATION):.0f}% of a session;")
p(f"    that is the likely Part A saving of {INVALIDATION / (0.1432 * MEAN):.1f} sessions (likely saving taken from section 3)")
p()

# ---------------------------------------------------------------- Part A
A_IN = {
    # name: (best, likely, worst, label)
    "r_c  share of connector text removed":            (1.00, 0.90, 0.50, "guess"),
    "s_f  share of the fixed start removed":           (0.30, 0.08, 0.00, "guess"),
    "m    sessions that miss a switched-off item":     (0.00, 0.03, 0.10, "guess"),
    "k    cost of one miss, percent of a session":     (3.0, 50.0, 100.0, "guess"),
    "x    notice text, percent":                       (0.05, 0.10, 0.20, "model"),
    "y    cache lost through profile changes, percent": (0.0, 0.2, 2.5, "guess"),
}


def part_a(r_c, s_f, m, k, x, y):
    return C * r_c + F * s_f - m * k - x - y


p("3. PART A: LESS STARTING BAGGAGE")
p("  saving = 15.9 x r_c + 22.6 x s_f - m x k - x - y")
for name, (b, l, w, lab) in A_IN.items():
    p(f"    {name:50s} best {b:<6g} likely {l:<6g} worst {w:<6g} [{lab}]")
A = {}
for i, case in enumerate(("best", "likely", "worst")):
    vals = [v[i] for v in A_IN.values()]
    A[case] = part_a(*vals)
    r_c, s_f, m, k, x, y = vals
    p(f"  {case:6s}: {C * r_c:5.2f} + {F * s_f:5.2f} - {m * k:5.2f} - {x:4.2f} - {y:4.2f} = {A[case]:6.2f}%   (${A[case] / 100 * MEAN:+.3f} a session) [model]")
grid = [part_a(*combo) for combo in product(*[v[:3] for v in A_IN.values()])]
p(f"  all {len(grid)} combinations of best, likely and worst inputs: {min(grid):.1f} to {max(grid):.1f}; "
  f"{sum(g >= 10 for g in grid)} save 10% or more, {sum(g < 0 for g in grid)} cost more than they save")
r_c, s_f, m, k, x, y = [v[1] for v in A_IN.values()]
m_zero = (C * r_c + F * s_f - x - y) / k
p(f"  break-even: with the other inputs at likely, Part A saves nothing once {100 * m_zero:.0f}% of sessions miss an item (at k = {k:g}%),")
m_zero_full = (C * r_c + F * s_f - x - y) / 100.0
p(f"    or {100 * m_zero_full:.0f}% if every miss costs a whole session")
p(f"  the stop line of 5% of sessions missing costs {0.05 * k:.1f} points at k = {k:g}% and {0.05 * 100:.1f} points at k = 100%")
p()

# rival: unused connectors switched off by hand
H = C          # a person who knows the connectors are unused removes all of the 15.9, with no miss
p("  AGAINST THE FAIR RIVAL (plain agent, unused connectors switched off by hand: saves 15.9% of the plain cost, no miss)")
for case in ("best", "likely", "worst"):
    extra = (A[case] - H) / (100 - H) * 100
    p(f"    {case:6s}: Part A is {extra:+5.1f}% of the rival's cost  [model: ({A[case]:.2f} - 15.9) / 84.1]")
p("  AGAINST THE AGENT'S OWN TOOL LOADING: the measured sessions already ran with it (Claude Code defers connector tool")
p("    definitions by default); the 15.9% is what was still loaded. So this rival is the plain agent: best, likely, worst as above.")
p()

# ---------------------------------------------------------------- Part B
B_IN = {
    "n  share of whole-file text the agent needed":        (0.15, 0.30, 0.50, "guess, from 0-40% cited or edited"),
    "c  share of whole-file reads a pointer names":        (0.85, 0.55, 0.30, "guess"),
    "d  share of those read as a range, not a file":       (0.70, 0.30, 0.05, "guess"),
    "t  pointer text (200, 300, 600 tokens), percent":     tuple(round(pct(usd_of_tokens(k, REQ_MID - 1)), 2) for k in (200, 300, 600)) + ("model",),
    "e  requests added (+) or saved (-) per session":      (-1.0, 0.3, 1.5, "guess"),
}


def part_b(n, c, d, t, e):
    return WHOLE_FILE * (1 - n) * c * d - t - e * Q


p("4. PART B: FEWER OPENED FILES (pointers first)")
p(f"  saving = 19.4 x (1 - n) x c x d - t - e x {Q:.2f}")
for name, (b, l, w, lab) in B_IN.items():
    p(f"    {name:50s} best {b:<6g} likely {l:<6g} worst {w:<6g} [{lab}]")
B = {}
for i, case in enumerate(("best", "likely", "worst")):
    vals = [v[i] for v in B_IN.values()]
    B[case] = part_b(*vals)
    n, c, d, t, e = vals
    p(f"  {case:6s}: {WHOLE_FILE * (1 - n) * c * d:5.2f} - {t:4.2f} - ({e * Q:+5.2f}) = {B[case]:6.2f}%   (${B[case] / 100 * MEAN:+.3f} a session) [model]")
grid = [part_b(*combo) for combo in product(*[v[:3] for v in B_IN.values()])]
p(f"  all {len(grid)} combinations: {min(grid):.1f} to {max(grid):.1f}; {sum(g >= 10 for g in grid)} save 10% or more, "
  f"{sum(g >= 5 for g in grid)} save 5% or more, {sum(g < 0 for g in grid)} cost more than they save")
n, c, d, t, e = [v[1] for v in B_IN.values()]
reach = WHOLE_FILE * (1 - n) * c
p(f"  with likely n and c, a pointer can touch {reach:.2f} points of cost. Even if the agent always follows it (d = 1): "
  f"{reach - t - e * Q:.1f}% with likely t and e, {reach - t:.1f}% with no extra request.")
p(f"    so at likely coverage the 10% gate cannot be met by any displacement.")
p(f"  displacement at which Part B breaks even, likely inputs: d = {(t + e * Q) / reach:.2f}")
nb, cb, db, tb, eb = [v[0] for v in B_IN.values()]
reach_b = WHOLE_FILE * (1 - nb) * cb
p(f"  with best n and c the reach is {reach_b:.2f}; the 10% gate then needs d >= {(10 + tb) / reach_b:.2f} with no request saved, "
  f"or d >= {(10 + tb - Q) / reach_b:.2f} if one request is saved")
p(f"  for comparison, the outline proposal's replayed ceilings: {OUTLINE_SPEC}% as specified, {OUTLINE_ALL}% widest, {WHOLE_FILE}% if every whole-file read vanished [measured by replay]")
p()

# ---------------------------------------------------------------- both
p("5. BOTH PARTS, NOTHING COUNTED TWICE")
p("  A acts on the connector lists and the fixed start (38.5% of cost). B acts on whole-file reading (19.4%).")
p("  The two classes do not overlap, and B's own text is already charged inside B, so the savings add.")
for case in ("best", "likely", "worst"):
    both = A[case] + B[case]
    vs_h = (both - H) / (100 - H) * 100
    b_on_h = B[case] / (100 - H) * 100
    p(f"  {case:6s}: A {A[case]:6.2f} + B {B[case]:6.2f} = {both:6.2f}% of the plain cost; against the hand-set rival: {vs_h:+5.1f}% "
      f"(B alone on top of that rival: {b_on_h:+5.1f}%)")
p()

# ---------------------------------------------------------------- settings that are not the product
p("6. A FREE SETTING THAT IS NOT PART OF A OR B")
p(f"  five-minute instead of one-hour cache, same eight sessions: ${COST_5M} against ${COST_1H} = {100 * (1 - COST_5M / COST_1H):.1f}% less [measured, SAVINGS_ESTIMATE.md 1.1]")
p("  It only changes a bill paid per token, and a pause longer than five minutes takes some of it back. Not added to A or B.")
p()

# ---------------------------------------------------------------- experiments
Z = 1.959964 + 0.841621      # two-sided 5 percent, 80 percent power


def pairs_needed(saving, sd):
    return ceil((Z * sd / -log(1 - saving)) ** 2)


def detectable(pairs, sd):
    return 1 - exp(-Z * sd / sqrt(pairs))


p("7. PAID TESTS: HOW MANY RUNS, AND WHAT THEY COST")
p("  Paired design: the same task run with and without the change. sd = spread of the log of the cost ratio of one pair [guess];")
p("  0.354 is two independent runs that each vary by 0.25. The plain-arm repeats in test E-A replace this guess with a measurement.")
p("  pairs needed for 80% power, two-sided 5%:")
p("    true saving     sd 0.25   sd 0.354   sd 0.50")
for s in (0.03, 0.05, 0.10, 0.13, 0.16, 0.20):
    p(f"      {100 * s:4.0f}%      {pairs_needed(s, 0.25):7d} {pairs_needed(s, 0.354):9d} {pairs_needed(s, 0.50):9d}")
p("  smallest saving that a test of this size finds 4 times in 5:")
for n in (8, 16, 24, 48, 96):
    p(f"    {n:3d} pairs: {100 * detectable(n, 0.25):4.1f}% (sd 0.25)  {100 * detectable(n, 0.354):4.1f}% (sd 0.354)  {100 * detectable(n, 0.50):4.1f}% (sd 0.50)")
half = 1.959964 * 0.354 / sqrt(48)
p(f"  48 pairs, sd 0.354: the 95% interval of the cost ratio is the estimate times or divided by {exp(half):.3f}")
p()
RUN_LOW, RUN_HIGH = 0.403, 0.871              # cheapest and dearest of the eight sessions [measured, SAVINGS_ESTIMATE.md 1.1]
OFF = 1 - C / 100                              # a run without the connector lists


def price(runs_plain, runs_off):
    return [runs_plain * r + runs_off * r * OFF for r in (RUN_LOW, MEAN, RUN_HIGH)]


ea = price(16, 8 + 8 + 6)
p(f"  E-A (Part A): 16 plain runs (8 tasks twice), 8 hand-set, 8 Part A, 6 planted-miss runs = 38 runs")
p(f"    price ${ea[0]:.0f} to ${ea[2]:.0f}, expected ${ea[1]:.0f}; cap $35 [model]")
eb = price(0, 96)
p(f"  E-B (Part B): 12 new tasks x 4 runs x 2 arms (both with connectors off) = 96 runs")
p(f"    price ${eb[0]:.0f} to ${eb[2]:.0f}, expected ${eb[1]:.0f}; cap $75 [model]")
p(f"  both: expected ${ea[1] + eb[1]:.0f}, cap $110")
p("  odds [guess]: E-A passes 0.80. E-B is bought only if replay B0 shows 10% or more (0.25) and then passes (0.25): 0.06 overall.")
