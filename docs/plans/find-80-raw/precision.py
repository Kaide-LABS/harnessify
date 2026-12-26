"""Precision to expect, set 2. Tokens shown and share right by how much of the answer was listed (choosing.txt), weighted with the shares of the plan (reckon.txt). Assumes that a longer list does not distract."""
kind = {"all": (674, .770), "some": (493, .667), "none": (247, .022)}; tight = (258, .952); today = (805, .310)
for name, (full, some), d in (("today's list, direct as today", (.28, .76), today), ("today's list, direct tight", (.28, .76), tight), ("plan @50, direct tight", (.48, .88), tight), ("plan @75, direct tight", (.53, .90), tight), ("plan @100, direct tight", (.64, .94), tight)):
    s = {"all": full, "some": some - full, "none": 1 - some}; t = sum(s[k] * kind[k][0] for k in s); g = sum(s[k] * kind[k][0] * kind[k][1] for k in s)
    print(f"{name:32} plain {100*g/t:.0f}%  all 40 questions {100*(30*g+10*d[0]*d[1])/(30*t+10*d[0]):.0f}%")
