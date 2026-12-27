// Pass marks and stop rules of the build plan ("Paid proofs"), as plain code over the figures of finished runs. Nothing here starts anything. Fixed before the first paid run.
const sum = (a) => a.reduce((n, x) => n + x, 0);
const mean = (a) => sum(a) / a.length;
const usd = (n) => `$${n.toFixed(3)}`;

// ---- P1: the first request with and without lean, in pairs
export const FEWER = 4000;
export function p1(pairs) {
  const say = pairs.map((p) => `${p.name}: ${p.without ?? "?"} -> ${p.with ?? "?"} tokens${p.with === undefined || p.without === undefined ? "" : ` (${p.without - p.with} fewer)`}${p.warnings?.length ? `; Claude Code warns: ${p.warnings.join(" | ")}` : ""}`);
  const whole = pairs.every((p) => p.with !== undefined && p.without !== undefined);
  const small = pairs.some((p) => p.without - p.with < FEWER);
  return { whole, passed: whole && !small && pairs.every((p) => !p.warnings?.length), leanInP3: whole && !small, say };
}

// ---- P2, set 4: which of the two goes on. `contents`: places found, all places, those only the contents show, how many of these were opened. `double`: places on its list, and found of these
export function choose({ places, contents, double }) {
  const why = [];
  const contentsOut = contents.only === 0 || contents.opened / contents.only < 0.5;
  const doubleOut = double.listed === 0 || double.listedFound / double.listed < 0.7;
  if (contentsOut) why.push(`contents are out: Haiku opened ${contents.opened} of the ${contents.only} places that only they show, under half`);
  if (doubleOut) why.push(`the doubled list is out: ${double.listedFound} of its ${double.listed} places were found, under 70%`);
  const lead = (100 * (contents.found - double.found)) / places;
  why.push(`contents find ${lead.toFixed(1)} points more places than the doubled list; to be chosen they need 2`);
  return { arm: !contentsOut && lead >= 2 ? "contents" : !doubleOut ? "double" : null, why };
}
/** After the first half of the new questions: is the price so far off its mark (a tenth above today's) that the second half can not mend it? An addition to the plan; it only saves money. */
export const hopeless = (today, arm) => arm.cents > 1.3 * today.cents;
export function p2(today, arm) {
  const marks = [
    [`places found ${today.found.toFixed(1)}% -> ${arm.found.toFixed(1)}%, needs 3 points more`, arm.found - today.found >= 3],
    [`picks right ${today.precision.toFixed(1)}% -> ${arm.precision.toFixed(1)}%, may lose 3 points`, today.precision - arm.precision <= 3],
    [`time ${today.seconds.toFixed(2)} s -> ${arm.seconds.toFixed(2)} s, may be a tenth more`, arm.seconds <= 1.1 * today.seconds],
    [`price ${today.cents.toFixed(3)} -> ${arm.cents.toFixed(3)} cent, may be a tenth more`, arm.cents <= 1.1 * today.cents],
  ];
  return { passed: marks.every(([, ok]) => ok), say: marks.map(([t, ok]) => `${ok ? "yes" : "NO "} ${t}`) };
}

// ---- P3. Four arms: search (today), lean (search + lean), low (plain Claude Code at low effort), check (search + lean + --check)
export const COUPLES = [["search", "lean"], ["low", "check"]];
/** Couples stay side by side; their order, and the order inside, change from group to group. */
export function order(group, arms) {
  const couples = group % 2 === 0 ? COUPLES : [...COUPLES].reverse();
  return couples.flatMap((c) => (Math.floor(group / 2) % 2 === 0 ? c : [...c].reverse())).filter((a) => arms.includes(a));
}
const of = (rows, arm, job) => rows.filter((r) => r.arm === arm && (job === undefined || r.job === job));
/** The arms of round 1. If lean does not make the start smaller (P1), its arm is dropped, and --check runs without it. */
export const first = (lean) => (lean ? ["search", "lean", "low", "check"] : ["search", "low", "check"]);
/** Which arms run again in round 2: not one that was wrong on a hidden check, nor one that was dearer than its rival on both jobs, nor one that nothing is compared with any more. */
export function second(rows, jobs, lean) {
  const all = first(lean), out = new Set(), why = [];
  for (const arm of all) {
    const wrong = of(rows, arm).filter((r) => !r.right).map((r) => r.job);
    if (wrong.length) { out.add(arm); why.push(`${arm} is not run again: wrong on the hidden check of ${wrong.join(", ")}`); }
  }
  for (const [arm, rival] of [...(lean ? [["lean", "search"]] : []), ["check", "low"]]) {
    const dear = jobs.every((j) => { const [a, b] = [of(rows, arm, j)[0], of(rows, rival, j)[0]]; return a !== undefined && b !== undefined && a.cold > b.cold; });
    if (dear && !out.has(arm)) { out.add(arm); why.push(`${arm} is not run again: dearer than ${rival} on every job`); }
  }
  const on = (a) => all.includes(a) && !out.has(a);
  const use = { check: on("check"), low: on("low") && on("check"), lean: on("lean") && (on("search") || on("check")), search: on("search") && (lean ? on("lean") : on("check")) };
  for (const a of all) if (on(a) && !use[a]) why.push(`${a} is not run again: nothing is left to compare it with`);
  return { arms: all.filter((a) => use[a]), why };
}
/** Only jobs and rounds that both have done. */
function both(rows, a, b) {
  const has = (arm, r) => rows.some((x) => x.arm === arm && x.job === r.job && x.round === r.round);
  return [of(rows, a).filter((r) => has(b, r)), of(rows, b).filter((r) => has(a, r))];
}
const right = (l) => l.filter((r) => r.right).length;
const perRight = (l) => (right(l) === 0 ? Infinity : sum(l.map((r) => r.cold)) / right(l));
export function p3(rows, { lean, planned, stopped }) {
  const say = [], result = {};
  const judge = (name, tests) => {
    const ok = tests.every(([, x]) => x);
    say.push(`${name}: ${ok ? "PASSED" : "NOT PASSED"}`, ...tests.map(([t, x]) => `  ${x ? "yes" : "NO "} ${t}`));
    result[name] = ok;
  };
  if (lean) {
    const [l, s] = both(rows, "lean", "search");
    judge("lean", l.length === 0 ? [["there is no pair to compare", false]] : [
      [`all ${planned} pairs were run (${l.length})`, l.length === planned],
      [`right ${right(l)} of ${l.length}, today's search ${right(s)}`, right(l) >= right(s)],
      [`requests ${mean(l.map((r) => r.requests)).toFixed(1)}, today's ${mean(s.map((r) => r.requests)).toFixed(1)}, at most two more`, mean(l.map((r) => r.requests)) <= mean(s.map((r) => r.requests)) + 2],
      [`${usd(mean(l.map((r) => r.cold)))} a run, today's ${usd(mean(s.map((r) => r.cold)))}, not dearer`, sum(l.map((r) => r.cold)) <= sum(s.map((r) => r.cold))],
    ]);
  }
  const rivals = ["low", lean ? "lean" : "search"].map((r) => [r, ...both(rows, "check", r)]);
  judge("check", rivals.flatMap(([name, c, r]) => (c.length === 0 ? [[`there is no pair with ${name}`, false]] : [
    [`against ${name}: all ${planned} pairs were run (${c.length})`, c.length === planned],
    [`against ${name}: right ${right(c)} of ${c.length}, rival ${right(r)}`, right(c) >= right(r)],
    [`against ${name}: ${usd(perRight(c))} for a job done right, rival ${usd(perRight(r))}, needs a tenth less`, perRight(c) <= 0.9 * perRight(r)],
  ])));
  if (stopped) say.push(`not finished: ${stopped}`);
  return { ...result, say };
}
