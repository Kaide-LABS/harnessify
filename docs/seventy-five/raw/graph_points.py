#!/usr/bin/env python3
"""Points a knowledge graph could add on top of the design after the research.  A paper model, not a measurement.
Run: cd docs/seventy-five/raw && python3 graph_points.py   (imports model.py beside it)

1. A map of the code made by plain code: some of the reading the strong model still does itself is answered in one
   step (one short answer instead of a file, in the same turn as the step before).
2. A memory graph of the work: the note after a restart needs fewer extra requests and less text found again.
A map made by a model has no line in the bill that it lowers beyond these two; its own cost is not modelled.
"""
import model as m

b = m.BASE
sessions = m.make_sessions(b)
base_all = m.run_arm(sessions, b, {}).total()
base_wo = m.run_arm(sessions, b, {}, skip_giant=True).total()


def save(a):
    return (round(100 * (1 - m.run_arm(sessions, b, a).total() / base_all), 1),
            round(100 * (1 - m.run_arm(sessions, b, a, skip_giant=True).total() / base_wo), 1))


for i, case in enumerate(("bad", "likely", "good")):
    a0 = m.design_after_research(case)[-1][1]
    s0 = save(a0)
    code_map = dict(a0, dedupe=a0["dedupe"] + (0.03, 0.12, 0.25)[i], batch=a0["batch"] + (0.03, 0.10, 0.20)[i])
    memory = dict(a0, restart_extra_turns=max(0, a0["restart_extra_turns"] - (0, 1, 1)[i]),
                  restart_refetch=int(a0["restart_refetch"] * (1.0, 0.8, 0.6)[i]))
    both = dict(code_map, restart_extra_turns=memory["restart_extra_turns"], restart_refetch=memory["restart_refetch"])
    s1, s2, s3 = save(code_map), save(memory), save(both)
    print(f"{case:<7} design {s0[0]} / {s0[1]}   + code map {s1[0] - s0[0]:+.1f} / {s1[1] - s0[1]:+.1f}"
          f"   + memory graph {s2[0] - s0[0]:+.1f} / {s2[1] - s0[1]:+.1f}   + both {s3[0] - s0[0]:+.1f} / {s3[1] - s0[1]:+.1f}")
