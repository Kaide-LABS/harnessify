#!/usr/bin/env python3
"""Second implementation of `hfy cost --json`, written only from docs/COST_RULES.md.

    python3 bench/cost_check.py DIR [--compare TOOL.json]
"""
import json, math, os, re, sys
from datetime import datetime
from statistics import median

with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "src", "cost", "prices.json"), encoding="utf-8") as fh:
    PRICES = json.load(fh)
HAIKU = PRICES["cheapModel"]
PUBLIC = re.compile(r"claude-(?:(?:opus|sonnet|haiku|fable|mythos|instant)-)?\d{1,2}(?:-\d{1,2})?(?:-(?:opus|sonnet|haiku))?(?:-\d{8}|-latest)?(?:\[1m\])?", re.A)
EDITS = {"Edit", "Write", "MultiEdit", "NotebookEdit"}
LOOKS = {"Read", "Grep", "Glob", "LS", "NotebookRead", "WebFetch", "WebSearch", "ToolSearch"}
SHELLS = {"Bash", "PowerShell"}
READERS = {"ls", "cat", "head", "tail", "grep", "rg", "find", "wc", "pwd", "tree", "stat", "file", "dir", "type", "echo", "cd",
           "get-content", "get-childitem", "select-string"}
TEST = re.compile(r"\b(npm (run )?test|pnpm (run )?test|yarn (run )?test|pytest|node [^\n]*--test|go test|cargo test|make test|mvn test|gradle test|dotnet test|vitest|jest)\b", re.A)
COMMIT = re.compile(r"\bgit\b[^\n;&|]*\bcommit\b", re.A)
NAMES = re.compile(r"`[^`\n]+`|[\w./\\-]*\w\.[A-Za-z]{1,5}\b|\b\w+\(\)|\b[a-z]+[A-Z]\w*\b|\b[A-Za-z]+_\w+\b", re.A)
RISKY = re.compile(r"auth|crypt|secret|password|payment|billing|migration|schema|deploy|\.github/|infra/", re.I | re.A)
CASES = ("bad", "likely", "good")
HELPER = {"bad": (20000, 1.5, .5, 500, 200), "likely": (10000, 1.2, .25, 300, 200), "good": (5000, 1.0, .1, 200, 200)}
TYPIST = {"bad": (.5, .3, 1, 10000), "likely": (.35, .15, .5, 6000), "good": (.2, .05, 0, 3000)}
PAYS = {"bad": 10, "likely": 3, "good": 0}  # reads paid in a pause that is too long, and after the last request
ORIGINS = ("start", "person", "look", "run", "edit", "talk", "other")


def units(s):  # length in UTF-16 code units
    return len(s.encode("utf-16-le", "surrogatepass")) // 2


def strings(v, under=False, code_keys=()):
    """(is below a code field, string) for every string at any depth."""
    if isinstance(v, str):
        yield under, v
    elif isinstance(v, (list, dict)):
        for k, x in (v.items() if isinstance(v, dict) else enumerate(v)):
            yield from strings(x, under or k in code_keys, code_keys)


def reads_only(cmd):
    pieces = [p.strip() for p in re.split(r"&&|\|\||;|\||\n", cmd)]
    pieces = [p for p in pieces if p]
    if ">" in cmd or not pieces:
        return False
    for p in pieces:
        words = p.split()
        first = words[0].lower()
        if first == "git":
            ok = len(words) > 1 and words[1] in ("status", "log", "diff", "show", "blame", "grep", "ls-files")
        elif first == "sed":
            ok = "-n" in words and not any(w.startswith("-i") for w in words)
        else:
            ok = first in READERS and not (first == "find" and ("-delete" in words or "-exec" in words))
        if not ok:
            return False
    return True


def lookup(model):
    return re.sub(r"-\d{8}$", "", re.sub(r"\[1m\]$", "", model.lower()))


def price(model, context):
    p = PRICES["models"].get(lookup(model))
    if p and context > p.get("longAbove", math.inf):
        p = {k: v * p["longTimes"] for k, v in p.items() if not k.startswith("long")}
    return p


class Request:
    def __init__(self, model, time, session, project, person, task, compacted):
        self.model, self.time, self.session, self.project = model, time, session, project
        self.person, self.task, self.compacted = person, task, compacted
        self.usage, self.blocks, self.sizes = None, {}, {}

    def analyse(self):
        """Kind, shell flags and characters, from the content blocks."""
        self.edit = self.other = self.run = self.look = self.test = self.commit = False
        self.looks, self.code, self.note = [], 0, 0
        for (kind, _), block in self.blocks.items():
            if kind == "text":
                self.note += units(block.get("text") or "")
            if kind != "tool_use":
                continue
            name, inp = block.get("name"), block.get("input")
            cmd = inp.get("command") if isinstance(inp, dict) else None
            cmd = cmd if isinstance(cmd, str) else ""
            is_look = name in LOOKS or (name in SHELLS and reads_only(cmd))
            if name in SHELLS:
                self.test |= bool(TEST.search(cmd))
                self.commit |= bool(COMMIT.search(cmd))
            if name in EDITS:
                self.edit = True
            elif is_look:
                self.look = True
                self.looks.append(name + json.dumps(inp, sort_keys=True))
            elif name in SHELLS:
                self.run = True
            else:
                self.other = True
            keys = ("new_string", "old_string", "content", "new_source") if name in EDITS else ()
            for is_code, s in strings(inp, False, keys):
                if is_code:
                    self.code += units(s)
                else:
                    self.note += units(s)
        self.kind = next((k for k in ("edit", "other", "run", "look") if getattr(self, k)), "talk")
        self.result_tokens = sum(self.sizes.values()) / 4


def num(v):
    return v if type(v) in (int, float) and 0 < v < math.inf else 0


def obj(v):
    return v if isinstance(v, dict) else {}


def refuse(constant):
    raise ValueError(constant)


def seconds(stamp):
    if not isinstance(stamp, str):
        return None
    try:
        return datetime.fromisoformat(stamp.replace("Z", "+00:00")).timestamp()
    except ValueError:
        return None


def read_file(root, rel, records):
    with open(os.path.join(root, rel), encoding="utf-8", errors="replace", newline="") as fh:
        lines = fh.read().split("\n")
    parts = rel.split("/")
    sub = parts.index("subagents") if "subagents" in parts[:-1] else None
    folder = parts[sub - 1] if sub else None
    project = "/".join(parts[:max(sub - 1, 0)] if sub is not None else parts[:-1])
    requests, chains, state, calls, results, times = {}, {}, {}, {}, {}, []
    for n, line in enumerate(lines):
        if not line.strip(" \t\r\v\f\ufeff\xa0"):
            continue
        records["lines"] += 1
        try:
            d = json.loads(line, parse_constant=refuse)
        except ValueError:
            d = None
        if not isinstance(d, dict):
            records["cutOffLastLines" if n == len(lines) - 1 else "brokenLines"] += 1
            continue
        time = seconds(d.get("timestamp"))
        if time is not None:
            times.append(time)
        kind = d.get("type")
        if kind not in ("assistant", "user") and not (kind == "system" and d.get("subtype") == "compact_boundary"):
            continue
        side = d.get("isSidechain") is True
        key = str(d.get("agentId")) if side else None
        chain = chains.setdefault(key, {"sub": side or sub is not None or parts[-1].startswith("agent-"), "project": project, "ids": []})
        st = state.setdefault(key, {"person": False, "task": None, "compacted": False})
        msg = obj(d.get("message"))
        content = msg.get("content")
        blocks = [b for b in content if isinstance(b, dict)] if isinstance(content, list) else []
        if kind == "system" or d.get("isCompactSummary"):
            st["compacted"] = True
        if kind == "user":
            found = [b for b in blocks if b.get("type") == "tool_result"]
            for b in found:
                results.setdefault(b.get("tool_use_id"), sum(units(s) for _, s in strings(b.get("content"))))
            text = content if isinstance(content, str) else "\n".join(str(b.get("text", "")) for b in blocks if b.get("type") == "text")
            if (not found and not d.get("isMeta") and not d.get("isCompactSummary") and text
                    and not text.startswith(("<local-command-stdout>", "[Request interrupted"))):
                st["person"], st["task"] = True, text
        elif kind == "assistant" and isinstance(msg.get("usage"), dict):
            u, created = msg["usage"], obj(msg["usage"].get("cache_creation"))
            w1, w5 = num(created.get("ephemeral_1h_input_tokens")), num(created.get("ephemeral_5m_input_tokens"))
            w5 += max(0, num(u.get("cache_creation_input_tokens")) - w1 - w5)
            usage = (num(u.get("input_tokens")), num(u.get("cache_read_input_tokens")), num(u.get("output_tokens")), w5, w1)
            if not any(usage):
                continue
            rid = msg.get("id") or d.get("requestId") or d.get("uuid") or (rel, n)
            r = requests.get(rid)
            if r is None:
                session = folder or d.get("sessionId") or parts[-1][:-len(".jsonl")]
                r = requests[rid] = Request(str(msg.get("model") or ""), time, session, project, st["person"], st["task"], st["compacted"])
                st["person"] = st["compacted"] = False
                chain["ids"].append(rid)
                chain.setdefault("start", n)
            r.usage = usage
            for b in blocks:
                t = b.get("type")
                if t in ("text", "thinking"):
                    r.blocks[(t, b.get(t))] = b
                elif t == "tool_use":
                    r.blocks[(t, b.get("id") or json.dumps(b, sort_keys=True))] = b
                    calls[b.get("id")] = r  # rules unclear: a call id used by two requests; the later one gets the result
    for call, size in results.items():
        if call in calls:
            calls[call].sizes[call] = size
    order = (min(times, default=math.inf), max(times, default=-math.inf), rel)
    # rules unclear: chains "in order of first appearance" is read as the order of their first request
    return order, requests, sorted((c for c in chains.values() if c["ids"]), key=lambda c: c["start"])


def load(root):
    rels = []
    for base, _, names in os.walk(root):
        for name in names:
            path = os.path.join(base, name)
            if name.endswith(".jsonl") and not os.path.islink(path):
                rels.append(os.path.relpath(path, root).replace(os.sep, "/"))
    records = dict(files=len(rels), filesNotRead=0, lines=0, brokenLines=0, cutOffLastLines=0, sessions=0)
    files = []
    for rel in sorted(rels):
        try:
            files.append(read_file(root, rel, records))
        except OSError:
            records["filesNotRead"] += 1
    owners, chains = {}, []
    for _, requests, file_chains in sorted(files, key=lambda f: f[0]):
        for rid, r in requests.items():
            owner = owners.setdefault(rid, r)
            if owner is not r and r.usage[2] > owner.usage[2]:
                owner.usage = r.usage
        for c in file_chains:
            # rules unclear: a copy "takes everything from the owner"; read as including the time
            steps = [{"r": owners[i], "time": owners[i].time, "copy": owners[i] is not requests[i]} for i in c["ids"]]
            if steps:
                chains.append({"sub": c["sub"], "project": c["project"], "steps": steps})
    for r in owners.values():
        r.analyse()
    return records, chains


def money(x, i, r, w5, w1, o):
    x.update(i=i, read=r, w5=w5, w1=w1, o=o, written=w5 + w1, ctx=i + r + w5 + w1, again=x.get("again", 0))
    p = x["p"] = price(x["r"].model, x["ctx"])
    if p:
        x["in$"], x["read$"], x["out$"] = i * p["input"] / 1e6, r * p["read"] / 1e6, o * p["output"] / 1e6
        x["write$"] = (w5 * p["write5m"] + w1 * p["write1h"]) / 1e6
        x["money"] = x["in$"] + x["read$"] + x["write$"] + x["out$"]
        x["wp"] = x["write$"] / x["written"] if x["written"] else p["write1h" if x["life"] == 3600 else "write5m"] / 1e6
        x["rp"], x["op"] = p["read"] / 1e6, p["output"] / 1e6


def prepare(chain):
    """Section 5: what each request is, compared with the one before it."""
    prev, life, dirty = None, None, False
    for x in chain["steps"]:
        r = x["r"]
        i, read, o, w5, w1 = r.usage
        written = w5 + w1
        gap = x["time"] - prev["time"] if prev and x["time"] is not None and prev["time"] is not None else 0
        x["back"], x["gap"], x["prev"] = gap < 0, max(0, gap), prev
        x["short"] = bool(prev) and (r.compacted or i + read + written < .7 * prev["ctx"])
        x["changed"] = bool(prev) and lookup(r.model) != lookup(prev["r"].model)
        x["cause"], x["again"] = "Other", 0
        if x["short"]:
            x["again"] = written
        elif prev:
            x["again"] = min(written, max(0, prev["ctx"] - read))
            x["cause"] = "Model" if x["changed"] else "Pause1h" if x["gap"] > 3600 else "Pause5m" if x["gap"] > 300 else "Other"
        x["life"] = life or (3600 if w1 else 300)
        if written:
            life = 3600 if w1 else 300
        money(x, i, read, w5, w1, o)
        x["boundary"] = r.person and not dirty
        dirty = (dirty or r.edit) and not r.commit
        x["lost"] = x["gap"] > x["life"] - 60
        prev = x


def carried(x, off):
    r = min(off, x["read"])
    return r * x["rp"] + min(max(0, off - r), x["again"]) * x["wp"]


def shares(chain, add):
    """Section 6: money by part, by kind and by origin."""
    org, prev = dict.fromkeys(ORIGINS, 0), None
    for x in chain["steps"]:
        r, ctx = x["r"], x["ctx"]
        new, old = {}, org
        if not prev:
            old, new = dict.fromkeys(ORIGINS, 0), {"start": ctx}
        elif x["short"]:
            start = min(org["start"], ctx)
            old = dict(dict.fromkeys(ORIGINS, 0), start=start, talk=ctx - start)
        elif ctx >= prev["ctx"]:
            growth, kind = ctx - prev["ctx"], prev["r"].kind
            new = {kind: min(growth, prev["o"]) if r.person else growth}
            if r.person:
                new["person"] = growth - new[kind]
        else:
            old = {k: v * ctx / prev["ctx"] for k, v in org.items()}
        org, prev = {k: old[k] + new.get(k, 0) for k in ORIGINS}, x
        if x["copy"]:
            continue
        add(x, "requests", 1)
        for name, v in (("input", x["i"]), ("read", x["read"]), ("write", x["written"]), ("output", x["o"])):
            add(x, "tokens." + name, v)
        code, note = r.code / 4, r.note / 4
        if code + note > x["o"]:
            f = x["o"] / (code + note)
            code, note = code * f, note * f
        for name, v in (("code", code), ("notes", note), ("thinking", x["o"] - code - note)):
            add(x, "output." + name, v)
        add(x, "clockBackwards", int(x["back"]))
        if not x["p"]:
            add(x, "unpriced.requests", 1)
            add(x, "unpriced.tokens", ctx + x["o"])
            continue
        stored_again = x["again"] * x["wp"]
        add(x, "cost", x["money"])
        add(x, "share.input", x["in$"])
        add(x, "share.read", x["read$"])
        add(x, "share.output", x["out$"])
        add(x, "share.storeNew", x["write$"] - stored_again)
        add(x, "share.storeAgain" + x["cause"], stored_again)
        for k in (50, 100, 200):
            add(x, f"share.readBeyond{k}k", max(0, x["read"] - k * 1000) * x["rp"])
        add(x, f"kind.{r.kind}.steps", 1)
        add(x, f"kind.{r.kind}.doing", x["out$"])
        fresh = x["in$"] + (x["written"] - x["again"]) * x["wp"]
        held = x["read$"] + stored_again
        for amount, main, spare in ((fresh, (new, "storing"), (old, "carrying")), (held, (old, "carrying"), (new, "storing"))):
            tokens, field = main if sum(main[0].values()) else spare
            total = sum(tokens.values())
            for k, v in tokens.items():
                if v:
                    add(x, f"kind.{k}.{field}", amount * v / total)


def restarts(steps, n, rule):
    """Section 7: walk a chain with restarts (or the built-in shortening if n == 4000 and rule says 'builtin')."""
    off, at_boundary = 0, False
    for x in steps:
        if x["short"]:
            off = 0
        if not x["p"]:
            continue
        prev = x["prev"]
        size = prev["ctx"] - off if prev else 0
        warm = not x["changed"] and not x["lost"]
        if prev and size > 30000 + n and rule(x, size):
            fresh = x["written"] - x["again"]
            actual = x["in$"] + x["read$"] + x["write$"]
            if rule is builtin:
                after = x["in$"] + x["wp"] * (30000 + n + fresh) + size * x["rp"] + n * x["op"]
            else:
                after = (x["in$"] + x["wp"] * (n + fresh + (0 if warm else 30000)) + x["rp"] * (30000 if warm else 0)
                         + 2 * ((30000 + n) * x["rp"] + 400 * x["op"]))
            saving = actual - after
            off = max(0, x["ctx"] - 30000 - n - fresh)
            at_boundary = x["boundary"]
        else:
            saving = carried(x, off) if off > 0 else 0
        if not x["copy"]:
            yield x, saving, at_boundary


def builtin(x, size):
    return size >= 150000


def r1_rule(n, job_k):
    def rule(x, size):
        if x["changed"] and size >= 80000:
            return True
        if x["lost"] and size >= (100000 if x["life"] == 300 else 80000):
            return True
        if x["changed"] or x["lost"]:
            return False
        if x["boundary"]:
            return size >= 100000
        if size < 150000 or size <= 30000 + n:
            return False
        w = x["p"]["write1h" if x["life"] == 3600 else "write5m"] / 1e6
        k_min = (n * w + 2 * ((30000 + n) * x["rp"] + 400 * x["op"])) / ((size - 30000 - n) * x["rp"])
        return job_k[id(x)] >= 2 * k_min
    return rule


def same_model(x):
    if x["cause"] != "Model":
        return x
    y = dict(x, cause="Other", changed=False, again=0)
    written = x["written"]
    f = (written - x["again"]) / written if written else 0
    money(y, x["i"], x["read"] + x["again"], x["w5"] * f, x["w1"] * f, x["o"])
    if x["p"]:
        y["wp"] = x["wp"]  # rules unclear: "money recomputed" is read as keeping the request's write price
    return y


def r1(chain, add, history):
    steps = chain["steps"]
    jobs, size, since, job_k = [], 0, 0, {}
    lengths = [n for chain_jobs in history[-20:] for n in chain_jobs]
    for x in steps:
        job_k[id(x)] = 20 if len(history[-20:]) < 5 else max(5, median(lengths) - since)
        if x["boundary"] and size:
            jobs.append(size)
            size = 0
        if not x["copy"]:
            size += 1
            if x["p"]:
                since = 1 if x["boundary"] else since + 1
            if x["prev"] and x["lost"] and x["prev"]["ctx"] >= 80000:
                add(x, "r1.pauses", 1)
                add(x, "r1.alreadyShortened", int(x["short"]))
    if size:
        jobs.append(size)
    if jobs:
        history.append(jobs)
    for name, n in (("small", 10000), ("large", 22000), ("sameModel", 10000)):
        walk = steps
        if name == "sameModel":
            walk = [same_model(x) for x in steps]
            for old, new in zip(steps, walk):
                job_k[id(new)] = job_k[id(old)]
                if new["p"] and not new["copy"]:
                    add(new, "r1.sameModel.cost", new["money"])
        for x, saving, at_boundary in restarts(walk, n, r1_rule(n, job_k)):
            add(x, f"r1.{name}.saving", saving)
            add(x, f"r1.{name}." + ("atBoundary" if at_boundary else "inside"), saving)


def advice(chain, add):
    steps = chain["steps"]
    if chain["sub"]:
        if all(x["r"].kind in ("look", "talk") for x in steps):
            for x in steps:
                if not x["copy"] and x["p"] and lookup(x["r"].model) != HAIKU:
                    p = price(HAIKU, x["i"] + x["read"] + x["written"])
                    cheap = (x["i"] * p["input"] + x["read"] * p["read"] + x["w5"] * p["write5m"] + x["w1"] * p["write1h"] + x["o"] * p["output"]) / 1e6
                    add(x, "advice.explorer", x["money"] - cheap)
        return
    for x, saving, _ in restarts(steps, 4000, builtin):
        add(x, "advice.shorten", saving)
    for x, saving, _ in restarts(steps, 5000, lambda x, size: x["boundary"]):
        add(x, "advice.freshPerJob", saving)


def r2(chain, add, seen):
    run = []
    for x in chain["steps"] + [None]:
        if run and (x is None or x["r"].kind != "look" or x["r"].person):
            if len(run) >= 3 and sum(y["r"].result_tokens for y in run) >= 4000:
                for y in run:
                    if not y["copy"] and y["p"]:
                        add(y, "r2.runCost", y["money"])
            run = []
        if x is None:
            break
        if x["r"].kind == "look":
            run.append(x)
        if not x["copy"]:
            for signature in x["r"].looks:
                add(x, "r2.lookCalls", 1)
                key = (x["r"].project, signature)
                add(x, "r2.repeats", int(key in seen))
                seen.add(key)


def r3(chain, add, tested):
    easy, first = False, True
    for x in chain["steps"]:
        if x["copy"]:
            continue
        task = x["r"].task
        if x["boundary"] or first:
            easy = (x["r"].project in tested and task is not None and units(task) <= 1200
                    and len(set(NAMES.findall(task))) <= 3 and not RISKY.search(task))
        first = False
        if easy and x["p"]:
            add(x, "r3.easyCost", x["money"])


def strong(x):
    return bool(x["p"]) and lookup(x["r"].model) != HAIKU


def rows_of(steps):
    rows, row = [], []
    for x in steps + [None]:
        fits = x is not None and strong(x) and x["r"].kind in ("look", "run")
        if row and not (fits and not (x["r"].person or x["short"] or x["changed"])):
            if len(row) >= 2:
                rows.append(row)
            row = []
        if fits:
            row.append(x)
    return rows


def helper(chain, add):
    """Section 9. Leaves on each request the tokens already taken off, and whether it is a later one in a row."""
    steps = chain["steps"]
    rows = rows_of(steps)
    ends = {id(row[-1]): row for row in rows}
    later = {id(x) for row in rows for x in row[1:]}
    for case in CASES:
        start, more, redo, ask_tokens, report = HELPER[case]
        off = 0
        for x in steps:
            if x["short"]:
                off = 0
            x[case] = off
            x["later" + case] = redo if id(x) in later else 1
            if x["p"] and not x["copy"]:
                add(x, "helper." + case, carried(x, off))
            row = ends.get(id(x))
            if not row:
                continue
            first = row[0]
            results = sum(y["r"].result_tokens for y in row)
            written = sum(y["o"] for y in row)
            was = sum(y["money"] - carried(y, off) for y in row) + x["wp"] * x["r"].result_tokens
            ask = (first["money"] - carried(first, off) - first["out$"] + ask_tokens * first["op"]
                   + report * first["wp"])
            n = math.ceil(len(row) * more) + 1
            grow = (results + written) * more / n
            cost = 0
            for k in range(n):
                size = start + ask_tokens + k * grow
                p = price(HAIKU, size)
                stored = start + ask_tokens if k == 0 else grow
                cost += (stored * p["write5m"] + (size - stored) * p["read"] + written * more / n * p["output"]) / 1e6
            cost += report * price(HAIKU, size)["output"] / 1e6
            if not first["copy"]:
                add(first, "helper." + case, was * (1 - redo) - ask - cost)
                if case == "bad":
                    add(first, "helper.rows", 1)
                    add(first, "helper.steps", len(row))
            off += (1 - redo) * (results + written) - ask_tokens - report


def typist(chain, add):
    for case in CASES:
        notes, fails, back, context = TYPIST[case]
        off = 0
        for x in chain["steps"]:
            if x["short"]:
                off = 0
            x["typist" + case] = off
            if not strong(x):
                continue
            saving = carried(x, off) if off else 0
            code, note = x["r"].code / 4, x["r"].note / 4
            if code + note > x["o"]:
                code *= x["o"] / (code + note)
            if code > 0:
                gone = (1 - fails) * (1 - notes - back) * code
                prompt = context + notes * code
                p = price(HAIKU, prompt)
                saving += ((1 - fails) * x["op"] * (1 - notes) * code + x["wp"] * gone
                           - (prompt * p["input"] + code * p["output"]) / 1e6)
                off += gone
            if not x["copy"]:
                add(x, "typist." + case, saving)


def keep(chain, add, pauses):
    steps = chain["steps"]

    def read(x, size):
        return max(0, size) * x["rp"] + 10 * x["op"]

    for x in steps:
        x["pause"] = bool(x["p"]) and x["cause"].startswith("Pause") and x["again"] > 0
        if x["pause"] and not x["copy"]:
            stored, reads = x["again"] * x["wp"], int(x["gap"] // 3300)
            add(x, "pauses.count", 1)
            add(x, "pauses.cost", stored)
            pauses.append((x, dict(minutes=x["gap"] / 60, tokens=x["again"], storedAgain=stored, reads=reads,
                                   keptInstead=reads * read(x, x["prev"]["ctx"]) + x["rp"] * x["again"])))
    for field in ("keep", "keepAfter"):
        for case in CASES:
            values = []
            for x in steps:
                if not x["p"]:
                    continue
                off = x[case] + x["typist" + case] if field == "keepAfter" else 0
                share = x["later" + case] if field == "keepAfter" else 1
                value = 0
                if x["pause"]:
                    again = share * max(0, x["again"] - max(0, off))
                    n, c = int(x["gap"] // 3300), read(x, x["prev"]["ctx"] - off)
                    restore = (x["wp"] - x["rp"]) * again
                    value = max(0, restore - n * c) if case == "good" else restore - n * c if n <= 3 else -min(n, PAYS[case]) * c
                value -= x["w5"] * (x["p"]["write1h"] - x["p"]["write5m"]) / 1e6
                if case != "good" and x is steps[-1]:
                    value -= PAYS[case] * read(x, x["ctx"] - off)
                values.append((x, value))
            if case == "good" and not sum(v for _, v in values) > 0:
                continue
            for x, value in values:
                if not x["copy"]:
                    add(x, f"{field}.{case}", value)
                    if field == "keepAfter":
                        add(x, "combined." + case, value)


def empty_block():
    def zeros(names):
        return dict.fromkeys(names.split(), 0)

    cases = " ".join(CASES)
    return {
        **zeros("requests clockBackwards cost"),
        "unpriced": zeros("requests tokens"),
        "tokens": zeros("input read write output"),
        "share": zeros("input storeNew storeAgainModel storeAgainPause1h storeAgainPause5m storeAgainOther read output "
                       "readBeyond50k readBeyond100k readBeyond200k"),
        "kind": {k: zeros("storing carrying" if k in ("start", "person") else "steps doing storing carrying")
                 for k in ("look", "run", "edit", "talk", "other", "start", "person")},
        "r1": {"small": zeros("saving atBoundary inside"), "large": zeros("saving atBoundary inside"),
               "sameModel": zeros("saving atBoundary inside cost"), **zeros("pauses alreadyShortened")},
        "r2": zeros("runCost lookCalls repeats"), "r3": zeros("easyCost"), "advice": zeros("explorer shorten freshPerJob"),
        "helper": zeros("rows steps " + cases), "typist": zeros(cases), "keep": zeros(cases), "keepAfter": zeros(cases),
        "combined": zeros(cases), "output": zeros("code notes thinking"), "pauses": zeros("count cost"),
    }


def total(events):
    block = empty_block()
    for _, path, value in events:
        *parents, last = path.split(".")
        node = block
        for part in parents:
            node = node[part]
        node[last] += value
    return block


def report(root):
    records, chains = load(root)
    events, pauses, history, seen = [], [], {}, set()

    def add(x, path, value):
        events.append((x["r"], path, value))
        if path.startswith(("helper.", "typist.")) and path.split(".")[1] in CASES:
            events.append((x["r"], "combined." + path.split(".")[1], value))

    tested = {x["r"].project for c in chains for x in c["steps"] if x["r"].test}
    for chain in chains:
        prepare(chain)
        shares(chain, add)
        r2(chain, add, seen)
        advice(chain, add)
        if chain["sub"]:
            typist(chain, add)
            continue
        r1(chain, add, history.setdefault(chain["project"], []))
        r3(chain, add, tested)
        helper(chain, add)
        typist(chain, add)
        keep(chain, add, pauses)

    sessions, names = {}, {}
    for r, path, value in events:  # first-seen order of sessions is the order of processing
        sessions.setdefault(r.session, []).append((r, path, value))
        names[r.model] = None
    records["sessions"] = len(sessions)
    totals = {s: total(e) for s, e in sessions.items()}
    ranked = sorted(sessions, key=lambda s: (-totals[s]["cost"], -totals[s]["requests"]))
    rank = {s: n + 1 for n, s in enumerate(ranked)}
    unnamed = 0
    for raw in sorted(names):
        if PUBLIC.fullmatch(raw):
            names[raw] = lookup(raw)
        else:
            unnamed += 1
            names[raw] = f"unnamed-model-{unnamed}"

    def pair(chosen):
        rest = [e for e in chosen if not ranked or e[0].session != ranked[0]]
        return {"all": total(chosen), "withoutLargest": total(rest)}

    whole = pair(events)
    by_model, projects, labels = {}, {}, {}
    home = {r.session: r.project for r, _, _ in events}
    # rules unclear: the list is read as being in the order of the sorted raw names
    unpriced = dict.fromkeys(names[raw] for raw in sorted(names) if not PRICES["models"].get(lookup(raw)))
    for e in events:
        by_model.setdefault(names[e[0].model], []).append(e)
    for s in sessions:  # rules unclear: a session's cost goes to the project of its last processed request
        project = home[s]
        projects[project] = projects.get(project, 0) + totals[s]["cost"]
    for project in projects:
        labels[project] = f"P-{len(labels)}"
    by_session = []
    for s in ranked:
        t = totals[s]
        by_session.append(dict(session=rank[s], project=labels[home[s]], requests=t["requests"], cost=t["cost"],
                               restartSaving=t["r1"]["small"]["saving"], easyCost=t["r3"]["easyCost"],
                               lookRunCost=t["r2"]["runCost"], combinedLikely=t["combined"]["likely"]))
    a, w = whole["all"], whole["withoutLargest"]
    # Rules unclear for R1: both the saving and the cost are read as "without the largest session".
    return {
        "tool": "hfy cost", "priceDate": PRICES["date"], "records": records, **whole,
        "byModel": {m: pair(e) for m, e in by_model.items()},
        "modelsWithoutPrice": list(unpriced),
        "byProject": [{"project": labels[p], "cost": c} for p, c in sorted(projects.items(), key=lambda kv: -kv[1])],
        "bySession": by_session,
        "pauses": [dict(session=rank[x["r"].session], model=names[x["r"].model], **p) for x, p in pauses],
        "passMarks": {"R1": w["r1"]["small"]["saving"] >= .15 * w["cost"], "R1insideJobs": w["r1"]["small"]["inside"] >= .05 * w["cost"],
                      "R2": a["r2"]["runCost"] >= .08 * a["cost"], "R3": a["r3"]["easyCost"] >= .15 * a["cost"]},
    }


def differences(mine, theirs, path, labels):
    if isinstance(mine, dict) and isinstance(theirs, dict):
        for k in sorted(set(mine) | set(theirs)):
            if k in mine and k in theirs:
                yield from differences(mine[k], theirs[k], f"{path}.{k}", labels)
            else:
                yield f"{path}.{k}", mine.get(k, "<absent>"), theirs.get(k, "<absent>")
    elif isinstance(mine, list) and isinstance(theirs, list):
        if len(mine) != len(theirs):
            yield f"{path}.length", len(mine), len(theirs)
        for n, (a, b) in enumerate(zip(mine, theirs)):
            yield from differences(a, b, f"{path}[{n}]", labels)
    elif path.endswith(".project") and isinstance(mine, str) and isinstance(theirs, str):
        forward, backward = labels
        if forward.setdefault(mine, theirs) != theirs or backward.setdefault(theirs, mine) != mine:
            yield path, mine, theirs
    elif type(mine) in (int, float) and type(theirs) in (int, float):
        if not math.isclose(mine, theirs, rel_tol=1e-9, abs_tol=1e-9):
            yield path, mine, theirs
    elif type(mine) is not type(theirs) or mine != theirs:
        yield path, mine, theirs


def main(argv):
    if len(argv) == 1:
        print(json.dumps(report(argv[0]), indent=2))
        return 0
    if len(argv) != 3 or argv[1] != "--compare":
        print(__doc__, file=sys.stderr)
        return 2
    with open(argv[2], encoding="utf-8") as fh:
        theirs = json.load(fh)
    found = list(differences(report(argv[0]), theirs, "$", ({}, {})))
    for path, a, b in found:
        print(f"{path}: check={a!r} tool={b!r}")
    return 1 if found else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
