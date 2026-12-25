#!/usr/bin/env python3
"""All sums of docs/scout-spec/SPEC.md. Standard library only. Run: python3 arithmetic.py > arithmetic_output.txt
Inputs are EVIDENCE.md (shares of cost) and list prices. Nothing here is a measurement: every case is paper arithmetic."""

M = 1e6
# list prices, dollars per million tokens: input, output, cache read, cache write 5 min, cache write 1 hour
PRICE = {
    "opus-5.6":   dict(i=4.0,  o=20.0, r=0.20, w5=5.0,   w1=8.0),
    "sonnet-5.6": dict(i=2.0,  o=10.0, r=0.10, w5=2.5,   w1=4.0),
    "haiku-5.5":  dict(i=0.10, o=0.50, r=0.01, w5=0.125, w1=0.20),   # prompts up to 100,000 tokens; 5x beyond
    "fable-5.2":  dict(i=8.0,  o=40.0, r=0.20, w5=10.0,  w1=16.0),
}
S, C = PRICE["opus-5.6"], PRICE["haiku-5.5"]     # S = strong, C = cheap

def usd(tokens, per_million): return tokens * per_million / M
def line(t=""): print(t)
def head(t): print("\n" + "=" * 100 + "\n" + t + "\n" + "=" * 100)

# ---------------------------------------------------------------------------------------------------
head("0. PRICES AND RATIOS")
for k, p in PRICE.items():
    line(f"{k:11s} input {p['i']:>5}  output {p['o']:>5}  read {p['r']:>5}  write-5m {p['w5']:>6}  write-1h {p['w1']:>5}"
         f"   write-1h/read = {p['w1']/p['r']:.0f}x   read/input = {p['r']/p['i']:.3f}")
line(f"strong input / cheap input  = {S['i']/C['i']:.0f}x ; strong read / cheap input = {S['r']/C['i']:.1f}x ; strong write-1h / cheap input = {S['w1']/C['i']:.0f}x")
line("One token stored in the strong conversation costs 8.00 once, then 0.20 for every later request that carries it.")
line(f"It has cost as much in reading as in storing after {S['w1']/S['r']:.0f} later requests.")

# ---------------------------------------------------------------------------------------------------
head("1. THE BASELINE: SHARES OF COST (EVIDENCE.md A), in points of 100")
BASE = dict(store_new=45 - 13.5 - 5.5 - 2.0 - 1.8, store_again_model=13.5, store_again_pause_over_1h=5.5,
            store_again_pause_5_60m=2.0, store_again_other=1.8, read_again=38.0, output=17.0)
for k, v in BASE.items(): line(f"  {k:28s} {v:5.1f}")
line(f"  {'total':28s} {sum(BASE.values()):5.1f}")
FAR = {50_000: 28.5, 100_000: 19.9, 200_000: 10.6}
line(f"  inside read_again, beyond the first 50k/100k/200k tokens: {FAR[50_000]} / {FAR[100_000]} / {FAR[200_000]}")
EXPLORE = 22.0
line(f"  reading and searching code, all together (217 sessions, a different sample): {EXPLORE}")
gross_restart = BASE['store_again_model'] + BASE['store_again_pause_over_1h'] + BASE['store_again_pause_5_60m'] + FAR[100_000]
line(f"  everything a restart at 100k could touch = 13.5 + 5.5 + 2.0 + 19.9 = {gross_restart:.1f}")
line(f"  EVIDENCE's paper estimate after the cost of the restarts: 28 to 34 (all sessions), 15 to 20 (without the largest)")
line(f"  so the restarts themselves are taken to cost {gross_restart-34:.1f} to {gross_restart-28:.1f} points")

# ---------------------------------------------------------------------------------------------------
head("2. BREAK-EVEN OF ONE RESTART (section 7 of the spec)")
S0 = 30_000   # the agent's fixed start (system text and tool list), pilot C
line("S0 = the agent's fixed start (30,000 tokens). Cctx = tokens in the conversation, S0 included. N = new tokens a restart stores: the note")
line("(at most 2,000) plus what is fetched again. K = requests still to come. X = extra requests to find things again, each writing 'out' tokens.")
line("cache warm:  continue = Cctx*r*K                 restart = N*w + (S0+N)*r*K + X*((S0+N)*r + out*o)        (the start is read, not stored)")
line("             restart pays when K > [ N*w + X*((S0+N)*r + out*o) ] / [ (Cctx - S0 - N) * r ]  = K_min")
line("cache lost:  continue = Cctx*w + Cctx*r*K        restart = (S0+N)*w + (S0+N)*r*K + X*((S0+N)*r + out*o)   (the start is stored again too)")
line("             restart pays at once by (Cctx - S0 - N)*w, less the extra requests")
def k_min(cctx, n, x=2, out=400):
    return (usd(n, S['w1']) + x * (usd(S0 + n, S['r']) + usd(out, S['o']))) / usd(cctx - S0 - n, S['r'])
line("\n  K_min, cache warm, 2 extra requests of 400 output tokens:")
line("  context \\ new tokens N     5,000    10,000    20,000    30,000")
for cctx in (80_000, 100_000, 150_000, 200_000, 300_000):
    line(f"  {cctx:>9,}              " + "   ".join(f"{k_min(cctx, n):7.1f}" for n in (5_000, 10_000, 20_000, 30_000)))
def cold_gain(cctx, n, x=2, out=400):
    return usd(cctx - S0 - n, S['w1']) - x * (usd(S0 + n, S['r']) + usd(out, S['o']))
line("\n  cache lost (pause beyond the lifetime, or change of model): dollars saved at once by a restart, before any saving in carrying")
line("  context      store again    restart N=10,000   saved at once     restart N=20,000   saved at once")
for cctx in (50_000, 60_000, 80_000, 100_000, 175_000, 300_000):
    line(f"  {cctx:>7,}      ${usd(cctx, S['w1']):5.2f}          ${usd(S0+10_000, S['w1']):5.2f}           ${cold_gain(cctx,10_000):6.2f}            ${usd(S0+20_000, S['w1']):5.2f}           ${cold_gain(cctx,20_000):6.2f}")
c=40_000
while cold_gain(c, 10_000) < 0.25: c += 1_000
line(f"  smallest context at which a cold restart saves $0.25 at once (N = 10,000): {c:,} tokens")
line("  rule for plain code: R1/R2 cache lost or change of model, and context >= 80,000 -> hold once. R3 cache warm, context >= 100,000, at a job")
line("                       boundary -> advise. R4 cache warm, context >= 150,000, inside a job, expected K >= 2 * K_min -> advise.")

line("\n  the same with a five-minute lifetime (API key; store 5.00 per million): a pause of over five minutes already loses the cache")
def cold_gain5(cctx, n, x=2, out=400):
    return usd(cctx - S0 - n, S['w5']) - x * (usd(S0 + n, S['r']) + usd(out, S['o']))
for cctx in (80_000, 100_000, 175_000):
    line(f"  context {cctx:>7,}: store again ${usd(cctx, S['w5']):.2f} ; restart N=10,000 ${usd(S0+10_000, S['w5']):.2f} ; saved at once ${cold_gain5(cctx,10_000):.2f}")
c5=40_000
while cold_gain5(c5, 10_000) < 0.25: c5 += 1_000
line(f"  smallest context at which a cold restart saves $0.25 at once with five-minute storing: {c5:,} tokens")

# ---------------------------------------------------------------------------------------------------
head("3. BREAK-EVEN OF ONE SCOUT CALL (section 6 of the spec)")
line("direct : the strong model explores itself: n_d requests, X tokens of results enter its conversation, K requests follow")
line("         D = X*w + X*r*K + n_d*(Cctx*r + a*o)")
line("layer  : one request for the call, n_f requests to fetch more, x tokens enter, the scout costs Sc, and with probability p the strong model explores anyway")
line("         L = x*w + x*r*K + (1+n_f)*(Cctx*r + a*o) + Sc + p*D")
line("the call pays when  (1-p)*D > x*(w + r*K) + (1+n_f)*(Cctx*r + a*o) + Sc")
def scout_cost(cand=14_000, names_in=2_500, out=500, backend_fixed=0):
    # two calls: guess names (small), choose ranges (candidates); no caching (one use each)
    return usd(names_in + cand + backend_fixed, C['i']) + usd(out, C['o'])
SC_API, SC_CLI = scout_cost(), scout_cost(backend_fixed=2 * 26_000)
line(f"\n  scout cost per question: direct API ${SC_API:.4f} ; through a command line agent with a 26,000-token start per call ${SC_CLI:.4f}")
def direct(X, n_d, cctx, K, a=350): return usd(X, S['w1']) + usd(X, S['r']) * K + n_d * (usd(cctx, S['r']) + usd(a, S['o']))
def layer(x, n_f, cctx, K, p, D, sc=SC_API, a=350): return usd(x, S['w1']) + usd(x, S['r']) * K + (1 + n_f) * (usd(cctx, S['r']) + usd(a, S['o'])) + sc + p * D
line("\n  X = tokens the strong model would read itself, in n_d requests; the layer returns x = 2,500 tokens; context 60,000; K = 30")
line("  X        n_d   direct $   layer $ (p=0)   saved    layer $ (p=0.25)  saved    layer $ (p=0.5)   saved")
for X, n_d in ((1_500, 1), (3_000, 2), (6_000, 3), (12_000, 5), (25_000, 8)):
    D = direct(X, n_d, 60_000, 30)
    row = f"  {X:>6,}   {n_d}     {D:7.4f}"
    for p in (0.0, 0.25, 0.5):
        L = layer(2_500, 1, 60_000, 30, p, D)
        row += f"      {L:7.4f}   {100*(D-L)/D:6.1f}%"
    line(row)
# smallest X at which the call pays
def x_min(p, cctx=60_000, K=30, x=2_500, n_f=1):
    X = 500
    while X < 200_000:
        n_d = max(1, round(X / 3_000))
        D = direct(X, n_d, cctx, K)
        if (1 - p) * D > layer(x, n_f, cctx, K, 0.0, D) : return X
        X += 100
    return None
line("\n  smallest direct reading X at which the call pays (one direct request per 3,000 tokens read):")
for p in (0.0, 0.25, 0.5, 0.7):
    line(f"    p (strong model reads again anyway) = {p:.2f} -> X_min = {x_min(p):,} tokens")
line("  rule for plain code: answer by exact lookup when the question holds a code name (no scout). Otherwise call the scout only when")
line("  the deterministic candidates span >= 3 files or >= 6,000 tokens; below that, return the candidates themselves.")
line("  a fresh strong conversation per question pays its fixed start each time: 30,000 tokens stored = $%.2f, read = $%.3f (pilot C)." % (usd(30_000, S['w1']), usd(30_000, S['r'])))

# ---------------------------------------------------------------------------------------------------
head("4. WHAT ENTERS THE STRONG CONVERSATION, AND WHAT IT COSTS TO CARRY")
line("  tokens added   stored once $   carried 30 requests $   carried 100 requests $")
for t in (600, 2_500, 8_000, 30_000):
    line(f"  {t:>8,}      {usd(t,S['w1']):8.4f}         {usd(t,S['r'])*30:8.4f}              {usd(t,S['r'])*100:8.4f}")
line("  the three tool descriptions of the layer (at most 600 tokens) are stored once per conversation: $%.4f" % usd(600, S['w1']))

# ---------------------------------------------------------------------------------------------------
head("5. EASY JOBS: COST OF ONE ATTEMPT (section 8 of the spec)")
line("J = cost of the job on the plain strong agent = 1. cheap run = m/40 (m = how many times more tokens the cheap model needs).")
line("check v (tests are free; one short strong review of the diff). f = share that fails the check and goes up. e = share that passes wrongly.")
line("cost of an easy job through the cheap path = m/40 + v + f*1 + e*1     saving on that job = 1 - that")
def review_cost(diff=6_000, fixed=1_500, out=500): return usd(diff + fixed, S['i']) + usd(out, S['o'])
line(f"  one review with a 1,500-token fixed start and a 6,000-token diff: ${review_cost():.3f} ; the same inside the full agent with a cold 30,000-token start: ${review_cost()+usd(30_000,S['w1']):.3f}")
line("  m     v      f      e    cost of the easy job   saving on it")
for m, v, f, e in ((3, .12, .50, .08), (2, .08, .30, .03), (1.5, .05, .15, .01)):
    c = m / 40 + v + f + e
    line(f"  {m:<4}  {v:.2f}   {f:.2f}   {e:.2f}        {c:.3f}              {100*(1-c):5.1f}%")
line("  the cheap path stops paying when f + e >= 1 - m/40 - v ; at the likely values that is f + e >= %.2f" % (1 - 2/40 - .08))

# ---------------------------------------------------------------------------------------------------
head("6. THE NUMBER: BAD, LIKELY AND GOOD, PART BY PART AND TOGETHER (nothing counted twice)")
CASES = {
 #            restart part                         scout part                          easy jobs part
 "bad":    dict(G=28.0, G_wo=15.0, builtin=0.90, adopt=0.30, lost=0.35,  cover=0.25, gain=0.40, reread=0.50, over=0.08,  s=0.10, m=3.0, v=0.12, f=0.50, e=0.08),
 "likely": dict(G=31.0, G_wo=17.5, builtin=0.50, adopt=0.60, lost=0.15,  cover=0.40, gain=0.55, reread=0.25, over=0.04,  s=0.20, m=2.0, v=0.08, f=0.30, e=0.03),
 "good":   dict(G=34.0, G_wo=20.0, builtin=0.10, adopt=0.90, lost=0.05,  cover=0.60, gain=0.70, reread=0.10, over=0.03,  s=0.35, m=1.5, v=0.05, f=0.15, e=0.01),
}
line("named assumptions:")
line("  G, G_wo  EVIDENCE's paper estimate of restarts at full use, all sessions / without the largest (points)")
line("  builtin  share of the pause class (5.5 + 2.0 of the 40.9 gross points) that the agent's own idle shortening already saves in the baseline")
line("  adopt    share of the useful restarts that really happen ; lost = share of the gain eaten by finding things again")
line("  cover    share of the strong model's exploring that goes through the layer ; gain = cost removed on that share")
line("  reread   chance the strong model reads again anyway ; over = scout calls and extra requests, as a share of the exploring class (22 points)")
line("  s        share of COST (not of jobs) that lies in jobs judged easy ; m, v, f, e as in section 5")
line("order, so that nothing is counted twice: (1) easy jobs leave the strong agent with share s ; (2) restarts act on what is left, (1-s) ;")
line("  (3) the scout acts on the exploring class of what is left after 1 and 2. A failed easy job is paid in full in (1) and not improved again.")
MODEL_SHARE = BASE['store_again_model']          # 13.5 points that a plain strong agent, which never changes model, does not pay
def parts(c, without_largest, plain_baseline=False, s_override=None):
    c = dict(c)
    if s_override is not None: c["s"] = s_override
    G = c["G_wo"] if without_largest else c["G"]
    if plain_baseline:
        # the baseline never changes model: take that class out of the gain and out of the 100 (assumed to scale alike without the largest session)
        G = G * (1 - MODEL_SHARE / gross_restart) / (1 - MODEL_SHARE / 100)
    pause_part = G * (5.5 + 2.0) / (gross_restart - (MODEL_SHARE if plain_baseline else 0))                              # the pause class inside the net figure G
    p_restart = (G - c["builtin"] * pause_part) * c["adopt"] * (1 - c["lost"]) # points, alone
    f_scout = c["cover"] * c["gain"] * (1 - c["reread"]) - c["over"]          # share of the exploring class
    p_scout = EXPLORE * f_scout                                               # points, alone
    easy_cost = c["m"] / 40 + c["v"] + c["f"] + c["e"]
    p_easy = 100 * c["s"] * (1 - easy_cost)                                   # points, alone
    # together
    left = 100 * (1 - c["s"])                                                 # cost of the jobs that stay on the strong agent
    t_restart = p_restart * (1 - c["s"])
    t_scout = EXPLORE * (1 - c["s"]) * (1 - p_restart / 100) * f_scout
    after = 100 * c["s"] * easy_cost + left - t_restart - t_scout
    return p_restart, p_scout, p_easy, 100 - after, t_restart, t_scout
for wl in (False, True):
    line("\n  " + ("WITHOUT the largest session" if wl else "ALL sessions") + " - saving in percent of the plain strong agent's cost")
    line("  case      restarts alone   scout alone   easy jobs alone   all together   (inside together: restarts, scout)")
    for name, c in CASES.items():
        a, b, d, tot, tr, ts = parts(c, wl)
        line(f"  {name:7s}      {a:6.1f}          {b:6.1f}          {d:6.1f}          {tot:6.1f}          ({tr:5.1f}, {ts:5.1f})")
line("\n  the sum of the three parts alone is larger than 'all together' by the overlap that was removed:")
for name, c in CASES.items():
    a, b, d, tot, _, _ = parts(c, False)
    line(f"    {name:7s} alone-sum {a+b+d:5.1f}  together {tot:5.1f}  overlap removed {a+b+d-tot:4.1f}")

line("\n  AGAINST A PLAIN STRONG AGENT THAT NEVER CHANGES MODEL (the 13.5 points of storing again after a change of model are not in its bill;")
line("  avoiding them is then a habit, not a saving of the tool). The gain G is cut by 13.5/40.9 and the bill by 13.5/100:")
line("  case      all sessions: restarts alone / all together      without the largest: restarts alone / all together")
for name, c in CASES.items():
    a = parts(c, False, True); b = parts(c, True, True)
    line(f"  {name:7s}                 {a[0]:5.1f}   /   {a[3]:5.1f}                                {b[0]:5.1f}   /   {b[3]:5.1f}")
line("\n  WITH NO EASY JOBS AT ALL (s = 0): restarts and scout only, recorded work as the baseline")
for name, c in CASES.items():
    line(f"  {name:7s} all sessions {parts(c, False, False, 0.0)[3]:5.1f}   without the largest {parts(c, True, False, 0.0)[3]:5.1f}")
line("\n  PER CORRECTLY FINISHED JOB: if the tool finishes d points fewer jobs correctly than the plain agent (d: bad 3, likely 1, good 0),")
line("  cost per correct job = cost / (1 - d/100). Saving per correct job, recorded work as the baseline:")
for name, d in (("bad", 3), ("likely", 1), ("good", 0)):
    row = []
    for wl in (False, True):
        sv = parts(CASES[name], wl)[3]
        row.append(100 * (1 - (1 - sv / 100) / (1 - d / 100)))
    line(f"  {name:7s} all sessions {row[0]:5.1f}   without the largest {row[1]:5.1f}")

head("7. IS HALF REACHABLE? WHAT MUST BE TRUE")
def together(c, wl): return parts(c, wl)[3]
import copy
for wl in (False, True):
    tag = "without the largest session" if wl else "all sessions"
    for basis in ("likely", "good"):
        c = copy.deepcopy(CASES[basis]); s_needed = None
        for s100 in range(0, 96):
            c["s"] = s100 / 100
            if together(c, wl) >= 50: s_needed = s100; break
        line(f"  {tag:28s} other values as in '{basis}': half needs easy jobs to be >= {str(s_needed)+' percent' if s_needed is not None else 'more than 95 percent'} of cost")
    for target in (35, 40):
        c = copy.deepcopy(CASES["likely"]); s_needed = None
        for s100 in range(0, 96):
            c["s"] = s100 / 100
            if together(c, wl) >= target: s_needed = s100; break
        line(f"  {tag:28s} other values as in 'likely': {target} percent needs easy jobs to be >= {s_needed} percent of cost")
line("\n  by kind of work (likely values unless said):")
# long sessions: the restart class is concentrated there
line("  a) one long session with a change of model at 175,000 tokens and 60 requests after it (growth after that point is the same in both and left out):")
keep = usd(175_000, S['w1']) + usd(175_000, S['r']) * 60
rest = usd(S0 + 10_000, S['w1']) + usd(S0 + 10_000, S['r']) * 60 + 3 * (usd(S0 + 10_000, S['r']) + usd(400, S['o']))
line(f"     keep the conversation ${keep:.2f} ; restart (start 30,000 + 10,000 new tokens, 3 extra requests) ${rest:.2f} ; saving on that stretch {100*(keep-rest)/keep:.0f}%")
rest2 = usd(S0 + 30_000, S['w1']) + usd(S0 + 30_000, S['r']) * 60 + 6 * (usd(S0 + 30_000, S['r']) + usd(400, S['o']))
line(f"     the same with 30,000 new tokens and 6 extra requests ${rest2:.2f} ; saving {100*(keep-rest2)/keep:.0f}%")
line("  b) a batch of jobs that are all easy: saving = 1 - (m/40 + v + f + e) = %.0f%% likely, %.0f%% bad, %.0f%% good" % tuple(100*(1-(CASES[k]['m']/40+CASES[k]['v']+CASES[k]['f']+CASES[k]['e'])) for k in ("likely","bad","good")))
line("  c) one short hard question in a fresh conversation (pilot C): the fixed start is $%.2f of about $0.30 ; the layer can touch only the rest: measured -3.7, -8.9, +3.0 percent" % usd(30_000, S['w1']))

# ---------------------------------------------------------------------------------------------------
head("8. THE FAIR RIVAL: A PERSON WHO STARTS A FRESH CONVERSATION FOR EACH JOB")
line("That person gets the restart gain at job boundaries for nothing, without a note. What the tool adds is (a) restarts inside long jobs,")
line("(b) restarts after a pause or change of model, with the note, (c) fewer requests to find things again.")
for name, c in CASES.items():
    full = parts(c, False)[0]
    rival = c["G"] * 0.5 * (1 - 0.30)        # assumption: the person catches half of the useful restarts and loses 30% of the gain to finding things again
    line(f"  {name:7s} tool {full:5.1f} points ; careful person {rival:5.1f} points ; tool minus person {full-rival:5.1f}")
line("  assumption named: the careful person catches 50% of the useful restarts and loses 30% of the gain. Test T1 measures this arm.")

# ---------------------------------------------------------------------------------------------------
head("9. PRICES OF THE PAID TESTS (section 11 of the spec)")
def strong_run(start=30_000, ctx_avg=60_000, reqs=25, new=40_000, out=8_000, cold=True):
    return (usd(start, S['w1']) if cold else usd(start, S['r'])) + usd(new, S['w1']) + usd(ctx_avg, S['r']) * reqs + usd(out, S['o'])
def cheap_run(start=30_000, ctx_avg=60_000, reqs=50, new=80_000, out=16_000):
    return usd(start, C['w1']) + usd(new, C['w1']) + usd(ctx_avg, C['r']) * reqs + usd(out, C['o'])
# T1 restart: 10 saved states at about 120,000 tokens, 15 more requests each, 4 arms, 2 runs
grow, outp = usd(10_000, S['w1']), 5_000      # 10,000 new tokens enter during the continuation in every arm
t1_keep = usd(120_000, S['w1']) + usd(125_000, S['r']) * 15 + grow + usd(outp, S['o'])
t1_note = usd(S0 + 2_000, S['w1']) + usd(8_000, S['w1']) + usd(S0 + 15_000, S['r']) * 17 + grow + usd(outp + 500, S['o'])
t1_bare = usd(S0 + 1_000, S['w1']) + usd(25_000, S['w1']) + usd(S0 + 25_000, S['r']) * 21 + grow + usd(outp + 2_000, S['o'])
t1_compact = (usd(120_000, S['r']) + usd(4_000, S['o'])) + usd(S0 + 4_000, S['w1']) + usd(10_000, S['w1']) + usd(S0 + 19_000, S['r']) * 18 + grow + usd(outp + 500, S['o'])
line("  T1, every arm continues after the cache has run out. A keeps the conversation. B restarts with the note (2,000) and fetches 8,000 again by key.")
line("  C restarts with the task text only and reads 25,000 again itself. D was shortened by the agent while still warm (4,000-token summary), then reads 10,000 again.")
line(f"  T1 restart, one continuation: A keep ${t1_keep:.2f} ; B note+keys ${t1_note:.2f} ; C bare fresh start ${t1_bare:.2f} ; D built-in shortening ${t1_compact:.2f}")
T1 = 10 * 2 * (t1_keep + t1_note + t1_bare + t1_compact) + 10 * usd(120_000, S['w1'])
line(f"     10 states x 2 runs x 4 arms + building the 10 states once = ${T1:.0f}  -> price ${round(T1,-1):.0f}, cap ${round(T1*1.35,-1):.0f}")
# T2 easy jobs: 30 jobs, arms: strong, cheap alone, cheap+check+escalation
t2_strong, t2_cheap = strong_run(), cheap_run()
t2_path = t2_cheap + review_cost() + 0.30 * strong_run(cold=False)
T2 = 30 * (t2_strong + t2_cheap + t2_path)
line(f"  T2 easy jobs, one job: strong ${t2_strong:.2f} ; cheap alone ${t2_cheap:.3f} ; cheap path with check and 30% going up ${t2_path:.2f}")
line(f"     30 jobs x 3 arms = ${T2:.0f}  -> price ${round(T2,-1):.0f}, cap ${round(T2*1.35,-1):.0f}")
# T3 scout: 24 questions inside a warm 60,000-token conversation, arms: strong reads itself, built-in cheap helper, layer
def q_direct(): return direct(9_000, 4, 60_000, 6) + usd(60_000, S['r'])
def q_layer(): return layer(2_500, 1, 60_000, 6, 0.25, direct(9_000, 4, 60_000, 6)) + usd(60_000, S['r'])
def q_helper(): return usd(4_000, S['w1']) + 2 * (usd(60_000, S['r']) + usd(350, S['o'])) + usd(26_000 + 40_000, C['w1']) + usd(60_000, S['r'])
warm = usd(60_000, S['w1'])
T3 = 2 * (24 * (q_direct() + q_layer() + q_helper()) + 3 * 4 * warm)
line(f"  T3 scout, one question in a warm 60,000-token conversation: direct ${q_direct():.3f} ; built-in cheap helper ${q_helper():.3f} ; layer ${q_layer():.3f}")
line(f"     24 questions x 3 arms x 2 runs, 4 warm conversations per arm and run (${warm:.2f} each) = ${T3:.0f} -> price ${round(T3,-1):.0f}, cap ${round(T3*1.35,-1):.0f}")
line(f"  all three paid tests: ${T1+T2+T3:.0f} ; caps together ${round(T1*1.35,-1)+round(T2*1.35,-1)+round(T3*1.35,-1):.0f}")

# ---------------------------------------------------------------------------------------------------
head("10. SAMPLE SIZES: WHAT THE TESTS CAN AND CANNOT SHOW")
import math
def ci_half(p, n): return 1.96 * math.sqrt(p * (1 - p) / n)
for n, p in ((20, 0.9), (30, 0.7), (30, 0.9), (48, 0.75)):
    line(f"  n = {n}, observed share {p:.2f}: 95% interval is +/- {100*ci_half(p,n):.0f} points")
z = 1.645
n_exp = math.ceil(2 * 0.8 * 0.2 * (z / 0.10) ** 2)
n_pow = math.ceil(2 * 0.8 * 0.2 * ((z + 0.84) / 0.10) ** 2)
line(f"  to SHOW 'no worse' (lower one-sided 95% bound of the difference >= -0.10) when both arms are truly equal at 80% correct,")
line(f"  unpaired: about {n_exp} jobs per arm for the expected bound, about {n_pow} for an 80% chance of passing. The paid tests here have 20 to 48.")
line("  With these sizes a test can stop a part (a clear failure) but cannot prove a small gain. Each pass mark below is therefore set")
line("  on the observed value AND on a floor for the lower end of its interval, and a pass buys only the next, larger test.")
