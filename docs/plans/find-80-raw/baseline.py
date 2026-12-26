# How many needed places are among the first N candidates of today's list. All questions; no model call.
import sys; from common import *
Ns = (10, 25, 50, 100, 200)
same = tot = 0; rows = defaultdict(lambda: defaultdict(float)); n = defaultdict(int); lst = []
for repo in DEV + HELD:
    cs = {c["id"]: c for c in chunks(repo)}
    for q in questions(repo):
        ask = q["kind"] not in DIRECT; E = q["expect"]
        rq = [x[0] for x in q["rq"]]
        for key in ("all", repo, "plain" if ask else "direct", "kind " + q["kind"]) + (("dev plain" if repo in DEV else "held plain",) if ask else ()) + (("plain " + repo,) if ask else ()) + ((("set 1 plain" if repo in ("fd","sqlite-utils","jsoup","miniflux","lobsters","actual") else "set 2 plain"),) if ask else ()):
            n[key] += len(E)
            R = rows[key]
            for N in Ns:
                R[f"q{N}"] += sum(found(e, [(cs[i]["p"], cs[i]["s"], cs[i]["e"]) for i in rq[:N]]) for e in E)
                v = []; f = []
                for r in q["runs"] or [{"none": True}]:
                    if r.get("none"): l = rq[:N]
                    else:
                        a = interleave([x[0] for x in r["rn"]], rq)[: N * 4 // 5]; l = a + [x for x in (y[0] for y in r["rw"]) if x not in a][: N - len(a)]
                    v.append(sum(found(e, [(cs[i]["p"], cs[i]["s"], cs[i]["e"]) for i in l]) for e in E)); fs = {cs[i]["p"] for i in l}; f.append(sum(e["path"] in fs for e in E))
                R[f"w{N}"] += st.mean(v); R[f"f{N}"] += st.mean(f)
            v = []
            for r in q["runs"] or [{"none": True}]:
                l = q["h60"][:50] if r.get("none") or r["list"] is None else r["list"]
                v.append(sum(found(e, l) for e in E))
                if key == "all" and r.get("stored") and repo != "livebook":
                    tot += 1; same += r["stored"] == r["list"]
                if key == "all" and r.get("listed") is not None: tot += 1; same += r["listed"] == v[-1]
            R["prod"] += st.mean(v)
print(f"replayed lists equal to the stored ones (set 2: piece by piece; set 1: number of places): {same} of {tot}")
print("share of needed places, %  | places | question's words alone @" + "/".join(map(str, Ns)) + " | with stored names and guesses, same shares, no limit of characters | their FILE is there | the product's real list (50 pieces, 70,000 characters)")
for k, R in rows.items():
    c = lambda a: " ".join(f"{100*R[f'{a}{N}']/n[k]:4.0f}" for N in Ns)
    print(f"{k:22}{n[k]:4} |{c('q')} |{c('w')} |{c('f')} |{100*R['prod']/n[k]:4.0f}")
