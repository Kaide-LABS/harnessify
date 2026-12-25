// The budget rule of docs/writing-limit/SPEC.md, section 4.2. Every constant is a guess and a setting. Plain Node, no model.
export const SET = { minUnits: 300, shareSmall: 0.75, shareLarge: 0.5, smallUpTo: 1500, slackUnits: 150, slackRatio: 0.3, endUnits: 1500, endRatio: 0.2, replanFactor: 1.5,
  ceilings: { fix: 1500, feature: 6000, refactor: 6000, new: 12000 } };
export const budgetOf = (cap) => Math.max(SET.minUnits, Math.round(Math.max(SET.shareLarge * cap, Math.min(SET.shareSmall * cap, SET.shareSmall * SET.smallUpTo))));
export const capOf = (estimate, kind, k = 1) => Math.min(Math.max(Math.round(estimate * k), SET.minUnits), SET.ceilings[kind]);
export const refuseLine = (b) => b + Math.max(SET.slackUnits, Math.round(SET.slackRatio * b));
export const endLine = (cap, b) => Math.max(refuseLine(b), Math.min(cap, b + SET.endUnits + Math.round(SET.endRatio * b)));

