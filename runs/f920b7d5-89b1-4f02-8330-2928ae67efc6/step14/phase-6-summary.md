# Stage 6

## What was built
OSA can now switch a build to the lighter process at the approval step, not just at the start. Lighter builds now use fewer research sources. If a lighter build stops near a risky area, you can now continue it by approving exactly those areas. Groundwork for building two parts at once also exists, but it is switched off. Every check that was run passed.

## What was decided
- Building parts at the same time stays off: recovering from crashes or clashes is not safe yet.
- If it is ever turned on, it will build at most two parts at once, to keep it simple.
- You can't choose the lighter process when continuing a stopped build, because there is no approval step there.

## What is uncertain
This stage finished. However:
- The tests ran in groups that together covered everything, but never all at once.
- The decision to keep it off comes from reading the code, not from measuring anything.
- The reviewer found problems, which are planned for the next stage. For example, switching to lighter at approval doesn't apply its limits, and the approval summary doesn't show the change.
- The saved chat logs may contain what look like passwords or keys. Nothing was hidden or removed, so please check them.
