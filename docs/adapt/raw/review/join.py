# Solves the conflict of .github/workflows/test.yml in the trial merge: the jobs of all branches side by side. python3 -I join.py ours.yml theirs.yml > test.yml
# A job that both have is taken from the one that says more (only `test`: writing-limit-5 adds the full history and a time check).
import re, sys
def jobs(path):
    head, body = open(path).read().split("jobs:\n", 1)
    out, notes, name = {}, "", None
    for line in body.splitlines(True):
        if re.match(r"  [\w-]+:\s*$", line): name = line.strip()[:-1]; out[name] = notes + line; notes = ""
        elif re.match(r"  #", line): notes += line  # a note above a job goes with the job
        else: out[name] += line
    return head, out
head, a = jobs(sys.argv[1]); _, b = jobs(sys.argv[2])
for k, v in b.items():
    if k not in a or len(v) > len(a[k]): a[k] = v
print(head + "jobs:\n" + "".join(v if v.endswith("\n") else v + "\n" for v in a.values()), end="")
