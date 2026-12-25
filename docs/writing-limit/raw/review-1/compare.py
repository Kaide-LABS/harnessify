"""python3 -I compare.py SECOND.jsonl COUNTER.jsonl: every commit where the two calculations differ."""
import json, sys
a, b = ([json.loads(l) for l in open(p)] for p in sys.argv[1:3])
same = same_diff = rew = 0; tot = [0, 0]
for x, y in zip(a, b):
    assert x["sha"] == y["sha"]
    mine = {k: v for k, v in x["size"].items() if v}; its = {k: v["added"] for k, v in y["size"].items() if v.get("added")}
    cl = [(f["path"], f["class"], x["classes"].get(f["path"])) for f in y["files"] if f["class"] != x["classes"].get(f["path"])]
    ok = mine == its and not cl and x.get("nc", 0) == y["code_nc"] and x.get("com", 0) == y["comments"]
    same += ok; tot[0] += mine.get("code", 0); tot[1] += its.get("code", 0)
    d = x["diff"] == its.get("code", 0); same_diff += d; rew += (not d and x["diff"] - its.get("code", 0) == x.get("rewrapped", 0))
    if not ok: print("  DIFF", x["sha"], mine, its, "nc/com", x.get("nc"), x.get("com"), y["code_nc"], y["comments"], cl[:3])
    if not d and x["diff"] - its.get("code", 0) != x.get("rewrapped", 0): print("  git-diff", x["sha"], x["diff"], "counter", its.get("code", 0), "re-wrapped", x.get("rewrapped"))
print(f"{len(a)} commits: same in every class, comments and file classes {same}; code units {tot[0]} / {tot[1]}; same as git's diff {same_diff}, the rest explained by the re-wrap rule {rew}")
