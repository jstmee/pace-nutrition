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
function startBurn(p) {
  if (p.manual) return p.manual;
  const rest =
    10 * p.weight + 6.25 * p.height - 5 * p.age + (p.sex === "Male" ? 5 : -161);
  return Math.round(rest * p.activity);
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
  for (let i = 0; i < points.length; i++) {
    for (let j = i + 1; j < points.length; j++) {
      const days = distance(points[i].date, points[j].date);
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
// Point-in-time estimates through yesterday. Hold the last reliable observation
// for display only. Weekly coaching always requires fresh evidence.
function maintenanceHistory(days, end, length = 1) {
  const dates = range(end, length);
  const candidates = Object.keys(days)
    .filter((d) => d < end && complete(days[d]))
    .sort();
  let last = null;
  function update(d) {
    const result = analyze(days, d);
    if (!result.reason)
      last = {
        asOf: d,
        burn: Math.round(result.burn),
        logCount: result.logCount,
        weightCount: result.weightCount,
      };
  }
  for (let i = candidates.length - 1; i >= 0 && !last; i--) {
    if (candidates[i] < dates[0]) update(candidates[i]);
  }
  return dates.map((date, i) => {
    const prev = shift(date, -1);
    if (i && complete(days[prev])) update(prev);
    return { date, ...last, held: !!last && last.asOf !== prev };
  });
}
function review(state, date) {
  const plan = planAt(state, date);
  const evidence = analyze(state.days, shift(date, -1));
  const hold = (reason) => ({ ...evidence, reason });
  if (!plan) return hold("Set up a goal first.");
  if (state.plans.some((p) => p.start > date))
    return hold("A program is already scheduled.");
  if (plan.static) return hold("Static expenditure is enabled.");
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
  startBurn,
  budget,
  macroTargets,
  daily,
  planAt,
  trend,
  weeklyRate,
  analyze,
  maintenanceHistory,
  review,
};
