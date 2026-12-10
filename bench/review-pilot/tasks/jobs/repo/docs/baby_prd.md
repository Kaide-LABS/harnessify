# Problem statement

A deployment script runs a list of steps (async functions). Steps touch shared resources, so they must run one after another in
the given order. One failing step must not stop the later ones, and the report must say which step got which result. Every step
run is given an id that is unique within the whole process, so log lines from different runs never collide.
