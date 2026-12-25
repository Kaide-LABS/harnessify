#!/usr/bin/env python3
"""Cost model for docs/seventy-five/PLAN.md.  A model on paper, NOT a measurement.

It does not replay the 372 recorded work files (they are not in this repository).  It builds
synthetic conversations turn by turn, tuned so that the plain strong agent's bill splits roughly
the way EVIDENCE.md section A says, and then applies each part of the design mechanically:
every token is priced where it is stored, read again or written, the cheap model's own bill is
added, and failed hand-overs, extra steps after a restart and pauses are in it.

Run:  python3 -I docs/seventy-five/raw/model.py            (prints tables)
      python3 -I docs/seventy-five/raw/model.py --json     (same numbers as JSON)
Standard library only.  Same seed, same numbers.
"""
import json
import math
import random
import sys

M = 1_000_000.0
# List prices from EVIDENCE.md, dollars per million tokens.
PRICE = {
    "strong": {"in": 4.0, "out": 20.0, "read": 0.20, "w5m": 5.0, "w1h": 8.0},   # Opus 5.6
    "mid":    {"in": 2.0, "out": 10.0, "read": 0.10, "w5m": 2.5, "w1h": 4.0},   # Sonnet 5.6
    "cheap":  {"in": 0.10, "out": 0.50, "read": 0.01, "w5m": 0.125, "w1h": 0.20},  # Haiku 5.5, prompts <= 100k
}
CHEAP_LONG_FACTOR = 5.0      # Haiku 5.5 beyond 100,000 prompt tokens
FIXED = 30_000               # fixed start of every call (system text, tools, project rules)
FIXED_PRIVATE = 10_000       # the part of it that a new session has to store itself (measured here: 9,338 of 26,319)

# ---------------------------------------------------------------- synthetic work

BASE = dict(
    seed=75, sessions=371, median_turns=15, sigma=1.1, giant_turns=4100,
    mix=dict(read=0.45, run=0.25, edit=0.20, talk=0.10),
    res=dict(read=1500, run=2600, edit=400, talk=1000),          # tokens coming back into the conversation
    out=dict(read=240, run=240, edit=1500, talk=900),             # tokens the strong model writes
    code_share_of_edit_out=0.70, think_share=0.35,
    compact_at=367_000, giant_compact_at=367_000, compact_keep=14_000, compact_out=5_000,
    p_switch=0.0095, p_pause_long=0.0052, p_pause_mid=0.0050, share_5m_sessions=0.20,
)


def make_sessions(b):
    rnd = random.Random(b["seed"])
    lens = [max(2, int(rnd.lognormvariate(math.log(b["median_turns"]), b["sigma"]))) for _ in range(b["sessions"])]
    lens.append(b["giant_turns"])
    kinds, weights = zip(*b["mix"].items())
    out = []
    for idx, n in enumerate(lens):
        turns = []
        for _ in range(n):
            k = rnd.choices(kinds, weights)[0]
            res = int(b["res"][k] * rnd.lognormvariate(0, 0.8) / math.exp(0.32))
            sg = 1.0 if k == "edit" else 0.5              # a few edits are large blocks of new code, most are small
            o = int(b["out"][k] * rnd.lognormvariate(0, sg) / math.exp(sg * sg / 2))
            u = rnd.random()
            ev = "switch" if u < b["p_switch"] else "long" if u < b["p_switch"] + b["p_pause_long"] else \
                 "mid" if u < b["p_switch"] + b["p_pause_long"] + b["p_pause_mid"] else None
            turns.append(dict(kind=k, res=res, out=o, ev=ev, u=rnd.random(), u2=rnd.random()))
        out.append(dict(turns=turns, ttl="w5m" if rnd.random() < b["share_5m_sessions"] else "w1h",
                        giant=(idx == len(lens) - 1)))
    return out


# ---------------------------------------------------------------- the bill

class Bill:
    """Adds up money by part.  Parts do not overlap."""
    PARTS = ["fixed_start", "new_stored", "stored_again_switch", "stored_again_long", "stored_again_mid",
             "read_0_50k", "read_50_100k", "read_100k_up", "thinking", "code_written", "other_writing",
             "cheap_model"]

    def __init__(self):
        self.p = {k: 0.0 for k in self.PARTS}
        self.tok = {"strong_in": 0, "strong_out": 0, "cheap_in": 0, "cheap_out": 0, "strong_calls": 0, "cheap_calls": 0}
        self.reading = 0.0      # money for code read and searched: stored once and read again afterwards

    def total(self):
        return sum(self.p.values())


def strong_call(bill, st, new_in, out_tok, kind, b, ev=None, think_extra=0):
    """One request of the strong model.  st: dict(ctx, ttl, read_tok) for the running conversation."""
    pr = PRICE["strong"]
    ctx = st["ctx"]
    w = pr[st["ttl"]]
    bill.tok["strong_calls"] += 1
    bill.tok["strong_in"] += ctx + new_in
    bill.tok["strong_out"] += out_tok
    again = None
    if ev == "switch":
        again = "stored_again_switch"
    elif ev == "long":
        again = "stored_again_long"
    elif ev == "mid" and st["ttl"] == "w5m":
        again = "stored_again_mid"
    if again:
        bill.p[again] += ctx * w / M
        bill.reading += st["read_tok"] * w / M * 0.0   # storing again is not counted as reading
    else:
        fx = min(ctx, st["fixed"])
        bill.p["fixed_start"] += fx * pr["read"] / M
        a = max(0, min(ctx, 50_000) - fx)
        c = max(0, min(ctx, 100_000) - 50_000)
        d = max(0, ctx - 100_000)
        bill.p["read_0_50k"] += a * pr["read"] / M
        bill.p["read_50_100k"] += c * pr["read"] / M
        bill.p["read_100k_up"] += d * pr["read"] / M
        bill.reading += st["read_tok"] * pr["read"] / M
    bill.p["new_stored"] += new_in * w / M
    if kind == "read":
        bill.reading += new_in * w / M
        st["read_tok"] += new_in
    think = int(out_tok * b["think_share"]) + think_extra
    rest = out_tok - int(out_tok * b["think_share"])
    code = int(rest * b["code_share_of_edit_out"]) if kind == "edit" else 0
    bill.p["thinking"] += think * pr["out"] / M
    bill.p["code_written"] += code * pr["out"] / M
    bill.p["other_writing"] += (rest - code) * pr["out"] / M
    st["ctx"] = ctx + new_in
    st["pending_out"] = out_tok + think_extra     # what it wrote is stored with the next request
    st["last"] = kind


def strong_merge(bill, st, res, out_tok, kind, b):
    """A step done in the same turn as the one before (several tool calls in one answer): no extra reading again."""
    pr = PRICE["strong"]
    bill.tok["strong_in"] += res
    bill.tok["strong_out"] += out_tok
    bill.p["new_stored"] += res * pr[st["ttl"]] / M
    if kind == "read":
        bill.reading += res * pr[st["ttl"]] / M
        st["read_tok"] += res
    think = int(out_tok * b["think_share"])
    bill.p["thinking"] += think * pr["out"] / M
    bill.p["other_writing"] += (out_tok - think) * pr["out"] / M
    st["ctx"] += res
    st["pending_out"] += out_tok


def new_conversation(bill, st, shared_start):
    """First request of a conversation: the private part of the fixed start has to be stored."""
    pr = PRICE["strong"]
    private = 0 if shared_start else int(FIXED_PRIVATE * st["fixed"] / FIXED)
    bill.p["fixed_start"] += private * pr[st["ttl"]] / M
    st["ctx"] = st["fixed"]
    st["read_tok"] = 0
    st["pending_out"] = 0


def cheap_job(bill, turns, per_turn_in, out_tok, start_in=0, prompt_over_100k=False):
    """A helper on the cheap model with its own fresh conversation: every turn reads what it has, adds a little."""
    pr = PRICE["cheap"]
    f = CHEAP_LONG_FACTOR if prompt_over_100k else 1.0
    ctx = FIXED
    cost = FIXED_PRIVATE * pr["w5m"] / M + start_in * pr["in"] * f / M
    tin = start_in
    for _ in range(max(1, int(math.ceil(turns)))):
        cost += ctx * pr["read"] * f / M + per_turn_in * pr["w5m"] * f / M + 90 * pr["out"] / M
        tin += ctx + per_turn_in
        ctx += per_turn_in + 90
    cost += out_tok * pr["out"] / M
    bill.p["cheap_model"] += cost
    bill.tok["cheap_in"] += int(tin)
    bill.tok["cheap_out"] += int(out_tok + 90 * turns)
    bill.tok["cheap_calls"] += int(math.ceil(turns))


# ---------------------------------------------------------------- one arm

PLAIN = dict(name="plain strong agent")


def run_arm(sessions, b, a, skip_giant=False):
    """a: the settings of the design (empty dict = the plain strong agent)."""
    bill = Bill()
    for s in sessions:
        if skip_giant and s["giant"]:
            continue
        ttl = a.get("ttl") or s["ttl"]
        st = dict(ctx=0, ttl=ttl, read_tok=0, pending_out=0, fixed=a.get("fixed", FIXED), last=None)
        new_conversation(bill, st, False)
        limit = a.get("compact_at") or (b["giant_compact_at"] if s["giant"] else b["compact_at"])
        restart_at = a.get("restart_at")
        group, group_kind = [], None
        pending_ev = None

        def flush_group():
            nonlocal group, group_kind, pending_ev
            if not group:
                return
            n = len(group)
            raw = sum(t["res"] for t in group)
            if group_kind == "read":
                rep = a["report_tokens"] + a["evidence_tokens"]
                helper_turns = n * a["helper_turn_factor"]
                failed = group[0]["u2"] < a["helper_fail"]
            else:
                rep = a["run_report_tokens"]
                helper_turns = n * 1.2
                failed = group[0]["u2"] < a["helper_fail"] / 2
            cheap_job(bill, helper_turns, raw / max(1, helper_turns), a["report_tokens"])
            strong_call(bill, st, st["pending_out"] + rep, a["ask_tokens"], "read" if group_kind == "read" else "run",
                        b, pending_ev)
            pending_ev = None
            if failed:                       # the report was not enough: the strong model does the work itself as well
                for t in group:
                    strong_call(bill, st, st["pending_out"] + t["res"], t["out"], t["kind"], b)
            group, group_kind = [], None

        for t in s["turns"]:
            ev = t["ev"]
            if ev == "switch" and a.get("no_switch") and t["u2"] < a["no_switch"]:
                ev = None                                  # the other model gets a helper started from a note instead
                cheap_job(bill, 1, a.get("note_tokens", 5000), 300)
                bill.p["new_stored"] += a.get("note_tokens", 5000) * PRICE["mid"]["w5m"] / M
            if ev == "long" and a.get("restart_after_pause") and t["u2"] < a["restart_after_pause"]:
                flush_group()
                do_restart(bill, st, b, a)
                ev = None
            if ev:
                pending_ev = ev
            k = t["kind"]
            res = t["res"]
            if k == "run" and a.get("trim_run"):
                res = int(res * (1 - a["trim_run"]))
            delegable = (k == "read" and a.get("scout") and t["u"] < a["scout"]) or \
                        (k == "run" and a.get("verify") and t["u"] < a["verify"])
            if delegable:
                if group and (group_kind != k or len(group) >= a["group"]):
                    flush_group()
                group.append(t)
                group_kind = k
                continue
            flush_group()
            if k == "read" and a.get("dedupe") and t["u2"] < a["dedupe"]:
                res = 40                                   # "you already hold this as E17": one short line
            if k == "edit":
                code = int((t["out"] - int(t["out"] * b["think_share"])) * b["code_share_of_edit_out"])
                if a.get("typist") and t["u"] < a["typist"] and code >= a.get("typist_min", 0):
                    note = int(code * a["note_ratio"])
                    back = int(code * a["review_share"]) + 60
                    cheap_job(bill, 2, a["typist_pack"] / 2, code)
                    strong_call(bill, st, st["pending_out"] + back, t["out"] - code + note, "talk", b, pending_ev)
                    pending_ev = None
                    if t["u2"] < a["typist_fail"]:         # wrong code: the strong model writes it itself after all
                        strong_call(bill, st, st["pending_out"] + res, t["out"], "edit", b)
                    maybe_restart(bill, st, b, a, limit, restart_at)
                    continue
                if a.get("edit_by_id"):
                    saved = int(code * a["edit_by_id"])
                    strong_call(bill, st, st["pending_out"] + res, t["out"] - saved, "edit", b, pending_ev)
                    pending_ev = None
                    maybe_restart(bill, st, b, a, limit, restart_at)
                    continue
            if a.get("batch") and k in ("read", "run") and st["last"] in ("read", "run") and not pending_ev and t["u2"] < a["batch"]:
                strong_merge(bill, st, res, t["out"], k, b)
            else:
                strong_call(bill, st, st["pending_out"] + res, t["out"], k, b, pending_ev)
                pending_ev = None
            maybe_restart(bill, st, b, a, limit, restart_at)
        flush_group()
    return bill


def maybe_restart(bill, st, b, a, limit, restart_at):
    if restart_at and st["ctx"] >= max(restart_at, st.get("skip_until", 0)):
        st["rc"] = st.get("rc", 0) + 1
        if st["rc"] % 5 < round(5 * a.get("restart_adopt", 1.0)):      # a person must agree: not every restart happens
            do_restart(bill, st, b, a)
            st["skip_until"] = 0
        else:
            st["skip_until"] = st["ctx"] + 40_000
    elif st["ctx"] >= limit:                               # the agent's own compaction
        strong_call(bill, st, st["pending_out"], b["compact_out"], "talk", b)
        keep = b["compact_keep"] + b["compact_out"]
        new_conversation(bill, st, True)
        bill.p["new_stored"] += (FIXED - FIXED_PRIVATE) * 0 + keep * PRICE["strong"][st["ttl"]] / M
        st["ctx"] = st["fixed"] + keep


def do_restart(bill, st, b, a):
    """End the conversation, start a new one from a note.  The note is written before, the work found again after."""
    note = a.get("note_tokens", 5000)
    if a.get("note_by", "cheap") == "strong":
        strong_call(bill, st, st["pending_out"], int(note * 0.4), "talk", b)
    else:
        cheap_job(bill, 1, 0, note, start_in=st["ctx"], prompt_over_100k=st["ctx"] > 100_000)
    new_conversation(bill, st, a.get("shared_start", False))
    w = PRICE["strong"][st["ttl"]]
    bill.p["new_stored"] += note * w / M
    st["ctx"] = st["fixed"] + note
    for _ in range(int(a.get("restart_extra_turns", 0))):  # finding again what the note left out
        strong_call(bill, st, st["pending_out"] + a.get("restart_refetch", 2500), 120, "read", b)


# ---------------------------------------------------------------- the cases

def design(case):
    bad, likely, good = 0, 1, 2
    i = dict(bad=bad, likely=likely, good=good)[case]
    pick = lambda *v: v[i]
    steps = []
    acc = {}

    def add(name, **kw):
        acc.update(kw)
        steps.append((name, dict(acc)))

    add("1 no change of model inside a conversation", no_switch=pick(0.5, 0.85, 0.97))
    add("2 restart from a note (and after a long pause)", restart_at=pick(100_000, 80_000, 60_000),
        restart_after_pause=pick(0.5, 0.8, 0.95), note_tokens=pick(8000, 5000, 4000), note_by=pick("strong", "cheap", "cheap"),
        restart_extra_turns=pick(6, 3, 1), restart_refetch=pick(4000, 2500, 2000), shared_start=pick(False, True, True))
    add("3 test and command output cut by code", trim_run=pick(0.3, 0.55, 0.7))
    add("4 cheap model reads, short report plus exact lines", scout=pick(0.6, 0.8, 0.9), group=pick(2, 3, 4),
        report_tokens=pick(450, 300, 220), evidence_tokens=pick(1500, 900, 600), ask_tokens=pick(260, 180, 140),
        helper_turn_factor=pick(3.0, 2.0, 1.5), helper_fail=pick(0.35, 0.15, 0.07), run_report_tokens=200, verify=0,
        dedupe=pick(0.05, 0.15, 0.25))
    add("5 cheap model runs the checks, reports only failures", verify=pick(0.4, 0.7, 0.85), run_report_tokens=pick(350, 220, 150))
    add("6 edits by evidence id, no old text repeated", edit_by_id=pick(0.10, 0.22, 0.30))
    add("7 cheap model types large blocks from short decisions", typist=pick(0.25, 0.5, 0.6), note_ratio=pick(0.45, 0.3, 0.2),
        review_share=pick(1.0, 0.6, 0.3), typist_pack=pick(9000, 6000, 4000), typist_fail=pick(0.4, 0.2, 0.1), typist_min=1200)
    add("8 several steps in one turn", batch=pick(0.15, 0.35, 0.5))
    add("9 smaller fixed start for the strong model", fixed=pick(24_000, 16_000, 9_000))
    add("10 five minute store price where there are no pauses", ttl=pick(None, None, "w5m"))
    return steps


def design_after_research(case):
    """The design with the parts left out that the research of the KStack run speaks against:
    cutting the output of checks, a cheap checker, edits by id, the cheap model typing."""
    full = dict(design(case))
    order = ["1 no change of model inside a conversation", "2 restart from a note (and after a long pause)",
             "4 cheap model reads, short report plus exact lines", "8 several steps in one turn",
             "9 smaller fixed start for the strong model"]
    drop = ("trim_run", "edit_by_id", "typist", "note_ratio", "review_share", "typist_pack", "typist_fail", "typist_min")
    steps, prev = [], {}
    for name in order:
        a = {k: v for k, v in full[name].items() if k not in drop}
        a["verify"] = 0
        new = {k: v for k, v in a.items() if k not in prev or name == order[0]}
        prev = {**prev, **{k: a[k] for k in a if k in new or k in prev}}
        steps.append((name, dict(prev)))
    return steps


def shares(bill):
    t = bill.total()
    return {k: round(100 * v / t, 1) for k, v in bill.p.items()}


def keep_alive_table():
    """Cheapest way through a pause for one conversation of a given size (strong model, one hour store)."""
    pr = PRICE["strong"]
    rows = []
    for ctx in (60_000, 100_000, 200_000):
        for hours in (0.5, 2, 8, 16, 64):
            lapse = ctx * pr["w1h"] / M if hours > 1 else ctx * pr["read"] / M
            pings = max(0, math.ceil(hours / 0.9) - 1)
            keep = pings * ctx * pr["read"] / M + ctx * pr["read"] / M
            note = (FIXED * pr["read"] + 5000 * pr["w1h"]) / M + (ctx * PRICE["cheap"]["in"] + 5000 * PRICE["cheap"]["out"]) / M \
                + 3 * (FIXED + 6000) * pr["read"] / M + 3 * 2500 * pr["w1h"] / M
            rows.append((ctx, hours, round(lapse, 3), round(keep, 3), round(note, 3)))
    return rows


def delegent_under_anthropic():
    """Delegent's method for a Claude leader, priced with and without the price for storing.

    Its paper measured 18 turns alone and 13 with helpers, and 31 percent less cost for the leader, with a
    formula that has no price for storing.  Here the size of what comes back per turn with helpers is set so
    that the same formula gives 31 percent; then the same runs are priced with storing, and a long task is
    priced with the same settings.  The helpers' own bill (Haiku 5.5) is added in the rows that say so.
    """
    pr, ch = PRICE["strong"], PRICE["cheap"]

    def cost(turns, res, storing, helpers):
        ctx, c = FIXED, (FIXED_PRIVATE * pr["w1h"] / M if storing else FIXED_PRIVATE * pr["in"] / M)
        for _ in range(turns):
            c += ctx * pr["read"] / M
            new = res + 450
            c += new * (pr["w1h"] if storing else pr["in"]) / M + 450 * pr["out"] / M
            ctx += new
        h = helpers * (FIXED_PRIVATE * ch["w5m"] / M + sum((FIXED + i * 2600) * ch["read"] + 2600 * ch["w5m"] + 90 * ch["out"]
                                                           for i in range(8)) / M + 250 * ch["out"] / M)
        return c, h

    res_alone = 2600
    lo, hi = 0.0, float(res_alone)
    for _ in range(40):                       # find the size that reproduces the measured 31 percent
        mid = (lo + hi) / 2
        s = 1 - cost(13, mid, False, 0)[0] / cost(18, res_alone, False, 0)[0]
        lo, hi = (mid, hi) if s > 0.31 else (lo, mid)
    res_help = (lo + hi) / 2
    out = {"tokens coming back per turn, alone / with helpers (fitted)": f"{res_alone} / {int(res_help)}"}
    for label, t0, t1, n in (("short task, 18 -> 13 turns", 18, 13, 3), ("long task, 220 -> 159 turns (same cut of turns)", 220, 159, 20),
                             ("long task, 220 -> 90 turns (cut as with the GPT leader)", 220, 90, 40)):
        for storing in (False, True):
            a0 = cost(t0, res_alone, storing, 0)[0]
            c1, h1 = cost(t1, res_help, storing, n)
            out[f"{label}; storing {'priced' if storing else 'not priced'}"] = \
                f"leader only {round(100 * (1 - c1 / a0), 1)}, with the helpers' bill {round(100 * (1 - (c1 + h1) / a0), 1)}"
    return out


def main():
    as_json = "--json" in sys.argv
    b = BASE
    sessions = make_sessions(b)
    result = {}
    base_all = run_arm(sessions, b, {})
    base_wo = run_arm(sessions, b, {}, skip_giant=True)
    result["plain_agent_shares_percent"] = shares(base_all)
    result["plain_agent_reading_and_search_percent"] = round(100 * base_all.reading / base_all.total(), 1)
    result["plain_agent_dollars"] = round(base_all.total(), 2)
    result["largest_session_share_percent"] = round(100 * (1 - base_wo.total() / base_all.total()), 1)
    result["requests"] = base_all.tok["strong_calls"]
    result["cases"] = {}
    for case in ("bad", "likely", "good"):
        rows = []
        for name, a in design(case):
            x, y = run_arm(sessions, b, a), run_arm(sessions, b, a, skip_giant=True)
            rows.append(dict(step=name, saving_all=round(100 * (1 - x.total() / base_all.total()), 1),
                             saving_without_largest=round(100 * (1 - y.total() / base_wo.total()), 1),
                             cheap_model_share_of_new_bill=round(100 * x.p["cheap_model"] / x.total(), 1),
                             strong_requests=x.tok["strong_calls"],
                             strong_tokens_saved=round(100 * (1 - (x.tok["strong_in"] + x.tok["strong_out"]) /
                                                               (base_all.tok["strong_in"] + base_all.tok["strong_out"])), 1),
                             cheap_tokens_millions=round((x.tok["cheap_in"] + x.tok["cheap_out"]) / M, 1)))
        result["cases"][case] = rows
        last = run_arm(sessions, b, design(case)[-1][1])
        result.setdefault("what_is_left_percent_of_new_bill", {})[case] = shares(last)
    result["after_research"] = {}
    for case in ("bad", "likely", "good"):
        rows = []
        for name, a in design_after_research(case):
            x, y = run_arm(sessions, b, a), run_arm(sessions, b, a, skip_giant=True)
            rows.append(dict(step=name, saving_all=round(100 * (1 - x.total() / base_all.total()), 1),
                             saving_without_largest=round(100 * (1 - y.total() / base_wo.total()), 1)))
        result["after_research"][case] = rows
    # each part alone, likely case
    alone = []
    full = design("likely")[-1][1]
    singles = {
        "no change of model": dict(no_switch=full["no_switch"]),
        "restart from a note": {k: full[k] for k in ("restart_at", "restart_after_pause", "note_tokens", "note_by",
                                                     "restart_extra_turns", "restart_refetch", "shared_start")},
        "output of checks cut by code": dict(trim_run=full["trim_run"]),
        "cheap model reads": {k: full[k] for k in ("scout", "group", "report_tokens", "evidence_tokens", "ask_tokens",
                                                   "helper_turn_factor", "helper_fail", "run_report_tokens", "dedupe")} | {"verify": 0},
        "cheap model runs the checks": {k: full[k] for k in ("group", "report_tokens", "evidence_tokens", "ask_tokens",
                                                             "helper_turn_factor", "helper_fail", "run_report_tokens", "verify")} | {"scout": 0},
        "edits by evidence id": dict(edit_by_id=full["edit_by_id"]),
        "several steps in one turn": dict(batch=full["batch"]),
        "smaller fixed start": dict(fixed=full["fixed"]),
        "cheap model types (blocks of 1,200 tokens and more)": {k: full[k] for k in ("typist", "note_ratio", "review_share", "typist_pack", "typist_fail", "typist_min")},
        "cheap model types every edit": {k: full[k] for k in ("typist", "note_ratio", "review_share", "typist_pack", "typist_fail")},
    }
    for name, a in singles.items():
        x, y = run_arm(sessions, b, a), run_arm(sessions, b, a, skip_giant=True)
        alone.append(dict(part=name, saving_all=round(100 * (1 - x.total() / base_all.total()), 1),
                          saving_without_largest=round(100 * (1 - y.total() / base_wo.total()), 1)))
    result["each_part_alone_likely"] = alone
    # rivals that need no building, likely case
    rivals = {
        "the agent's own compaction set to 100,000 tokens (a setting)": dict(compact_at=100_000),
        "own compaction at 100,000 and no change of model": dict(compact_at=100_000, no_switch=full["no_switch"]),
        "a person who starts a fresh conversation from a note (restart part alone)": singles["restart from a note"],
        "Delegent's method: cheap model reads and checks, nothing else": singles["cheap model reads"] | {"verify": full["verify"]},
    }
    rv = []
    for name, a in rivals.items():
        x, y = run_arm(sessions, b, a), run_arm(sessions, b, a, skip_giant=True)
        rv.append(dict(rival=name, saving_all=round(100 * (1 - x.total() / base_all.total()), 1),
                       saving_without_largest=round(100 * (1 - y.total() / base_wo.total()), 1)))
    result["rivals_likely"] = rv
    # by length of conversation, likely case
    by_len = []
    for lo, hi in ((2, 15), (15, 40), (40, 120), (120, 1000), (1000, 10 ** 9)):
        sub = [s for s in sessions if lo <= len(s["turns"]) < hi]
        if not sub:
            continue
        p0 = run_arm(sub, b, {}).total()
        row = dict(turns=f"{lo} to {hi - 1}" if hi < 10 ** 9 else f"{lo} and more", conversations=len(sub),
                   share_of_plain_bill=round(100 * p0 / base_all.total(), 1))
        for case in ("bad", "likely", "good"):
            row[case] = round(100 * (1 - run_arm(sub, b, design(case)[-1][1]).total() / p0), 1)
        by_len.append(row)
    result["saving_by_length_of_conversation"] = by_len
    result["pause_dollars_ctx_hours_lapse_keepalive_restart"] = keep_alive_table()
    result["delegent_method_claude_leader_saving_percent"] = delegent_under_anthropic()
    if as_json:
        print(json.dumps(result, indent=1))
        return
    print("PLAIN STRONG AGENT, synthetic work:", result["requests"], "requests,", result["plain_agent_dollars"], "dollars")
    print(" shares of the bill in percent:", result["plain_agent_shares_percent"])
    print(" reading and searching code:", result["plain_agent_reading_and_search_percent"], "percent;",
          "largest session:", result["largest_session_share_percent"], "percent of the money")
    print(" EVIDENCE.md section A for comparison: new text stored about 24, stored again 13.5 / 5.5 / 2.0 (change of model /"
          " pause over an hour / 5 to 60 minutes), reading again 38 (of it 19.9 beyond 100,000 and 8.6 from 50,000 to 100,000),"
          " writing and thinking 17, reading and searching code about 22, one session about 41 percent of the money.")
    for case, rows in result["cases"].items():
        print(f"\nCASE {case.upper()}: saving in percent of money, parts added one after another (all work / without the largest session)")
        for r in rows:
            print(f"  {r['step']:<60} {r['saving_all']:>5} / {r['saving_without_largest']:>5}   strong requests {r['strong_requests']:>6}"
                  f"   strong tokens saved {r['strong_tokens_saved']:>5}   cheap share of new bill {r['cheap_model_share_of_new_bill']:>4}"
                  f"   cheap tokens {r['cheap_tokens_millions']}M")
        print("  what is left:", result["what_is_left_percent_of_new_bill"][case])
    print("\nTHE DESIGN AFTER THE RESEARCH (no cutting of check output, no cheap checker, no edits by id, no cheap typing):")
    for case, rows in result["after_research"].items():
        print(f"  case {case}:")
        for r in rows:
            print(f"    {r['step']:<58} {r['saving_all']:>5} / {r['saving_without_largest']:>5}")
    print("\nEACH PART ALONE, likely case (all / without largest):")
    for r in alone:
        print(f"  {r['part']:<54} {r['saving_all']:>5} / {r['saving_without_largest']:>5}")
    print("\nRIVALS THAT NEED LITTLE OR NO BUILDING, likely case (all / without largest):")
    for r in rv:
        print(f"  {r['rival']:<76} {r['saving_all']:>5} / {r['saving_without_largest']:>5}")
    print("\nSAVING BY LENGTH OF CONVERSATION (bad / likely / good):")
    for r in by_len:
        print(f"  {r['turns']:<14} {r['conversations']:>4} conversations, {r['share_of_plain_bill']:>5} percent of the plain bill:"
              f"  {r['bad']:>5} / {r['likely']:>5} / {r['good']:>5}")
    print("\nA PAUSE: dollars for (conversation tokens, hours): let it lapse and store again / keep alive / restart from a note")
    for r in result["pause_dollars_ctx_hours_lapse_keepalive_restart"]:
        print("  ", r)
    print("\nDELEGENT'S METHOD WITH A CLAUDE LEADER, saving in percent:")
    for k, v in result["delegent_method_claude_leader_saving_percent"].items():
        print(f"  {k:<68} {v}")


if __name__ == "__main__":
    main()
