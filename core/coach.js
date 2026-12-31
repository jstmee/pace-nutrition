const { range, shift, distance, weekday } = require("./dates");
const { intake, complete } = require("./food");
const mean = (xs) => xs.reduce((s, x) => s + x, 0) / xs.length;
const median = (xs) => {
  const a = [...xs].sort((x, y) => x - y);
  return (a[Math.floor(a.length / 2)] + a[Math.floor((a.length - 1) / 2)]) / 2;
};
const clamp = (x, min, max) => Math.min(max, Math.max(min, x));

// Independent prototype. No proprietary coefficients. Rates are percentages per week.
function pace(kg, goal) {
  if (goal.mode === "Maintain")
    return Math.abs(kg - goal.target) <= 0.70000001
      ? 0
      : Math.sign(goal.target - kg) * kg * 0.0015;
  return ((goal.mode === "Gain" ? 1 : -1) * kg * goal.rate) / 100;
}
function eta(kg, goal) {
  if (goal.mode === "Maintain") return null;
  const rate = pace(kg, goal);
  if ((goal.target - kg) * rate <= 0) return 0;
  return Math.ceil((7 * Math.log(goal.target / kg)) / Math.log(1 + rate / kg));
}
// Published 2024 equations: https://macrofactor.com/macrofactors-bmr/
function restingEnergy(p) {
  const { weight, height, age, lean } = p;
  if (lean != null && (!Number.isFinite(lean) || lean <= 0 || lean > weight))
    throw Error(
      "Check lean mass in BMR Equation. It cannot exceed starting weight.",
    );
  if (p.equation === "Cunningham") {
    if (lean == null) throw Error("Cunningham requires lean mass in kg.");
    return 500 + 22 * lean;
  }
  const years = Math.min(age, 60) + 2.5 * Math.max(0, age - 60);
  let rest;
  if (lean != null && p.athlete === "Yes") rest = 40.4 * lean ** 0.932;
  else if (lean != null)
    rest = lean ** 0.7 * (50.2 + 40.5 * (weight - lean) ** 0.066) - 1.1 * years;
  else
    rest =
      129.6 * weight ** 0.55 +
      0.011 * height ** 2 -
      1.96 * years -
      (p.sex === "Female" ? 213.8 : 0);
  const adjustment =
    (p.progress === "Losing" ? 5 : 0) +
    (p.prior && weight < 0.9 * p.prior ? 3 : 0);
  return (rest * (100 - adjustment)) / 100;
}
function startBurn(p) {
  if (p.manual) return p.manual;
  return Math.round(restingEnergy(p) * p.activity);
}
// Guardrails for a preview, not personalized safety thresholds.
function budget(burn, kg, goal) {
  const adjustment = clamp(
    (pace(kg, goal) * 7700) / 7,
    -burn * 0.18,
    burn * 0.12,
  );
  return Math.round(burn + adjustment);
}
function macroTargets(kcal, p) {
  const protein = p.protein;
  const left = Math.max(0, kcal - protein * 4);
  return {
    kcal,
    protein,
    fat: Math.round((left * (1 - p.split / 100)) / 9),
    carbs: Math.round((left * p.split) / 400),
  };
}
function daily(plan, date) {
  const delta = plan.offsets?.[weekday(date)] || 0;
  return macroTargets(plan.kcal + delta, plan);
}
function planAt(state, date) {
  return [...state.plans].reverse().find((p) => p.start <= date) || null;
}
const { trend, smoothedRate } = require("./trend");
// Median of pairwise slopes (Theil-Sen). Use real calendar intervals,
// so a missing day never turns a two-day change into a one-day change.
function medianRate(points) {
  const slopes = [];
  const offsets = points.map((p) => distance(points[0].date, p.date));
  for (let i = 0; i < points.length; i++) {
    for (let j = i + 1; j < points.length; j++) {
      const days = offsets[j] - offsets[i];
      slopes.push(((points[j].raw - points[i].raw) * 7) / days);
    }
  }
  return median(slopes);
}

function weeklyRate(points) {
  return smoothedRate(points, medianRate(points));
}

function analyze(days, end) {
  const dates = range(end, 7);
  const logged = dates.filter((d) => complete(days[d]));
  const points = logged
    .filter((d) => days[d].weight)
    .map((date) => ({ date, raw: days[date].weight }));
  const result = {
    start: dates[0],
    end,
    weightCount: points.length,
    logCount: logged.length,
  };
  if (points.length < 3 || logged.length < 5)
    return {
      ...result,
      reason:
        "Log 5 complete food days in the last 7, including 3 with weigh-ins.",
    };
  if (!complete(days[end]))
    return {
      ...result,
      reason:
        "Waiting for a complete day. Partial and missing days do not update maintenance.",
    };
  const kg = median(points.map((p) => p.raw));
  const rate = weeklyRate(points);
  const average = mean(logged.map((d) => intake(days[d]).kcal));
  // Linear recency weights from 1 to 2, normalized over complete days only.
  const weights = logged.map((d) => 12 - distance(d, end));
  const weightedIntake =
    logged.reduce((sum, d, i) => sum + weights[i] * intake(days[d]).kcal, 0) /
    weights.reduce((sum, weight) => sum + weight, 0);
  const burn = weightedIntake - (rate * 7700) / 7;
  const limit = 0.012 * kg;
  const influence = Math.max(
    ...points.map((_, i) =>
      Math.abs(medianRate(points.filter((_, j) => j !== i)) - rate),
    ),
  );
  const sensitive = influence > limit;
  const span = distance(points[0].date, points.at(-1).date);
  const confidence =
    points.length >= 5 &&
    logged.length >= 6 &&
    span >= 5 &&
    influence <= limit / 2
      ? "Higher"
      : "Limited";
  const info = {
    ...result,
    average,
    weightedIntake,
    rate,
    burn,
    kg,
    confidence,
  };
  if (sensitive || Math.abs(rate) > limit || burn < 1200 || burn > 5500)
    return {
      ...info,
      reason: sensitive
        ? "Unstable data. One weigh-in changes the estimate too much. Check your readings or log more days."
        : "Unstable data. Review your recent weights and food logs.",
    };
  return info;
}
function fixedAt(state, date) {
  const plan = planAt(state, date);
  const modes = state.expenditureSettings?.modes || [];
  const mode = [...modes].reverse().find((m) => m.date <= date);
  if (mode && (!plan || mode.date >= plan.start)) return mode.fixed;
  return plan?.static ? plan.burn : null;
}
function setMode(settings, date, fixed) {
  return {
    ...settings,
    modes: [
      ...(settings?.modes || []).filter((m) => m.date < date),
      { date, fixed },
    ],
  };
}
// Replay earlier observations so zooming never changes the estimate.
function maintenanceHistory(days, end, length = 1, state = null) {
  const { initial, start } = state?.expenditureSettings || {};
  const dates = range(end, length);
  const logged = Object.keys(days)
    .filter(
      (d) =>
        d < end &&
        (!start || d >= start) &&
        complete(days[d]) &&
        (!state || fixedAt(state, d) == null),
    )
    .sort();
  const measured = [];
  let cursor = 0,
    last = null,
    level = initial,
    flux = 0;
  function observe(i) {
    const date = logged[i];
    if (days[date].weight) measured.push({ date, raw: days[date].weight });
    while (measured.length && distance(measured[0].date, date) > 27)
      measured.shift();
    const week = logged
      .slice(Math.max(0, i - 6), i + 1)
      .filter((d) => distance(d, date) < 7);
    if (
      week.length < 4 ||
      measured.length < 2 ||
      distance(measured.at(-1).date, date) >= 7
    )
      return;
    const span = distance(measured[0].date, measured.at(-1).date);
    if (span < 3) return;
    const kg = median(measured.map((p) => p.raw));
    // Use the longer slope to reduce transient reversals. A dense recent
    // fortnight can nudge it by at most 0.05 kg/week in either direction.
    const baseline = weeklyRate(measured);
    const recent = measured.filter((p) => distance(p.date, date) < 14);
    const rate =
      recent.length >= 5 && distance(recent[0].date, recent.at(-1).date) >= 7
        ? baseline + 0.25 * clamp(weeklyRate(recent) - baseline, -0.2, 0.2)
        : baseline;
    // Short stretches of rapid scale movement are weak evidence of tissue change.
    const trust = Math.min(1, span / 7, measured.length / 4);
    if (
      !last &&
      (span < 5 || measured.length < 3 || Math.abs(rate) > kg * 0.012)
    )
      return;
    const calories = mean(week.map((d) => intake(days[d]).kcal));
    const implied =
      calories - (clamp(rate, -kg * 0.012, kg * 0.012) * 7700) / 7;
    // Reject implausible initial values. Once calibrated, bound the signal
    // symmetrically instead of dropping every strong change in one direction.
    if (!last && (implied < 1200 || implied > 5500)) return;
    if (level == null) level = implied;
    else {
      const gain = (0.08 * trust * week.length) / 7;
      const change =
        gain * clamp(clamp(implied, 1200, 5500) - level, -250, 250);
      // A manual seed can be above the observation ceiling. Approach
      // the bounded estimate gradually even on its first update.
      level += change;
      flux = 0.8 * flux + 0.2 * Math.abs(change);
    }
    last = {
      asOf: date,
      burn: Math.round(level),
      flux: Math.round(flux),
      logCount: week.length,
      weightCount: measured.length,
    };
  }
  return dates.map((date) => {
    while (cursor < logged.length && logged[cursor] < date) observe(cursor++);
    return { date, ...last, held: !!last && last.asOf !== shift(date, -1) };
  });
}
function review(state, date) {
  const plan = planAt(state, date);
  const end = shift(date, -1);
  // Only active dynamic dates may contribute after resuming or resetting.
  const eligible = range(end, 7).filter(
    (d) =>
      (!state.expenditureSettings?.start ||
        d >= state.expenditureSettings.start) &&
      fixedAt(state, d) == null,
  );
  const evidence = analyze(
    Object.fromEntries(eligible.map((d) => [d, state.days[d]])),
    end,
  );
  const hold = (reason) => ({ ...evidence, reason });
  if (!plan) return hold("Set up a goal first.");
  if (state.plans.some((p) => p.start > date))
    return hold("A program is already scheduled.");
  if (fixedAt(state, date) != null)
    return hold("Static expenditure is enabled.");
  if (state.expenditureSettings?.start > evidence.start)
    return hold("Wait for seven days from your calculation start date.");
  if (evidence.reason) return evidence;
  if (
    distance(plan.start, date) < 7 ||
    state.reviews.some((r) => distance(r.date, date) < 7)
  )
    return hold("Wait seven days between program changes or reviews.");
  if (plan.height && evidence.kg / (plan.height / 100) ** 2 < 18.5)
    return hold("Pause and review your weight with a healthcare professional.");
  if (eta(evidence.kg, plan) === 0)
    return hold("Goal reached. Review your goal before continuing.");
  const desired = pace(evidence.kg, plan);
  const proposal = budget(evidence.burn, evidence.kg, plan);
  // The difference between planned and observed pace already contributes
  // to the budget via burn. Do not add the same energy adjustment twice.
  const paceGap = desired - evidence.rate;
  const difference = proposal - plan.kcal;
  const conflict = Math.abs(paceGap) >= 0.005 && paceGap * difference < 0;
  const fraction = evidence.confidence === "Higher" ? 0.5 : 0.25;
  const delta =
    conflict || Math.abs(difference) < 40
      ? 0
      : clamp(Math.round(difference * fraction), -100, 100);
  const next = plan.kcal + delta;
  if (
    next < 1500 ||
    next > 5000 ||
    plan.offsets.some(
      (o) =>
        next + o < 1500 ||
        next + o > 5000 ||
        plan.protein * 4 > (next + o) * 0.45,
    )
  )
    return hold("Outside preview limits. Review the program manually.");
  return {
    ...evidence,
    desired,
    proposal,
    paceGap,
    conflict,
    fraction,
    next,
    delta,
  };
}
module.exports = {
  mean,
  median,
  pace,
  eta,
  restingEnergy,
  startBurn,
  budget,
  macroTargets,
  daily,
  planAt,
  fixedAt,
  setMode,
  trend,
  weeklyRate,
  analyze,
  maintenanceHistory,
  review,
};
