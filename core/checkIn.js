const {
  review,
  planAt,
  maintenanceHistory,
  budget,
  fixedAt,
  eta,
} = require("./coach");
const { distance, shift, range } = require("./dates");
const { complete } = require("./food");

function checkInStatus(state, today) {
  const plan = planAt(state, today);
  if (!plan) return { wait: 7, reason: "Set up a goal first." };
  const last = state.reviews.reduce(
    (date, r) => (r.date > date ? r.date : date),
    plan.start,
  );
  const start = state.expenditureSettings?.start;
  const due = shift(start && start > last ? start : last, 7);
  const wait = Math.max(0, distance(today, due));
  const dates = range(shift(today, -1), 7);
  const logged = dates.filter(
    (d) =>
      (!start || d >= start) &&
      fixedAt(state, d) == null &&
      complete(state.days[d]),
  );
  const weighed = logged.filter((d) => state.days[d].weight);
  return {
    wait,
    due,
    logged: logged.length,
    weighed: weighed.length,
    incomplete: dates.filter(
      (d) =>
        d >= plan.start &&
        (!start || d >= start) &&
        fixedAt(state, d) == null &&
        !complete(state.days[d]),
    ),
  };
}

// Automatic changes use the same seven-day proposal as manual review.
// The longer trend is a veto only. It never supplies a substitute observation.
function automaticCheck(state, today) {
  const plan = planAt(state, today);
  if (!state.autoReview || !plan)
    return { reason: "Automatic check-ins are off." };
  if (fixedAt(state, today) != null)
    return { reason: "Static expenditure pauses automatic check-ins." };
  const status = checkInStatus(state, today);
  if (status.wait) return { reason: "Next check-in on " + status.due + "." };
  const r = review(state, today);
  if (r.reason) return r;
  if (r.confidence !== "Higher")
    return {
      reason:
        "Automatic updates need six complete days, five well-spaced weigh-ins and a stable trend. Review manually or keep logging.",
    };
  if (r.conflict)
    return {
      reason:
        "Your logged intake and goal pace point in opposite directions. Review this week manually.",
    };
  const observed = range(shift(today, -1), 7).filter(
    (d) =>
      d >= r.start &&
      fixedAt(state, d) == null &&
      complete(state.days[d]) &&
      state.days[d].weight,
  );
  if (observed.some((d) => Math.abs(state.days[d].weight - r.kg) > r.kg * 0.05))
    return {
      reason:
        "A weigh-in differs substantially from the rest of the week. Check your readings before applying a change.",
    };
  const latest = maintenanceHistory(state.days, today, 1, state)[0];
  if (latest.held || latest.burn == null)
    return { reason: "Waiting for an updated maintenance estimate." };
  const longerGap = budget(latest.burn, r.kg, plan) - plan.kcal;
  if (r.delta && longerGap * r.delta < 0)
    return {
      reason:
        "The seven-day estimate and longer trend suggest opposite changes. Review manually.",
    };
  if (plan.mode !== "Maintain") {
    const lastWeight = observed.at(-1);
    if (lastWeight && eta(state.days[lastWeight].weight, plan) === 0)
      return {
        reason:
          "Your latest weight reached the goal. Review your goal before continuing.",
      };
  }
  return { ...r, maintenance: latest.burn };
}

function decision(state, today, accept, automatic = false) {
  const r = automatic ? automaticCheck(state, today) : review(state, today);
  if (r.reason) return null;
  const plan = planAt(state, today);
  const after = accept ? r.next : plan.kcal;
  const entry = {
    date: today,
    before: plan.kcal,
    after,
    accepted: accept,
    automatic,
    evidence: r,
  };
  const update = { reviews: [...state.reviews, entry] };
  if (accept && after !== plan.kcal) {
    update.plans = [
      ...state.plans,
      {
        ...plan,
        static: false,
        start: today,
        kcal: after,
        burn: Math.round(r.burn),
        source: automatic ? "Automatic check-in" : "Weekly review",
      },
    ];
  }
  return update;
}

function undoAutomatic(state, today) {
  const entry = state.reviews.at(-1),
    plan = state.plans.at(-1);
  if (
    !entry?.automatic ||
    entry.date !== today ||
    entry.undone ||
    entry.before === entry.after ||
    plan?.start !== today ||
    plan.source !== "Automatic check-in" ||
    plan.kcal !== entry.after ||
    state.plans.at(-2)?.kcal !== entry.before
  )
    return null;
  // Keep a dated decision so another refresh cannot repeat the adjustment.
  return {
    autoReview: false,
    plans: state.plans.slice(0, -1),
    reviews: [
      ...state.reviews.slice(0, -1),
      { ...entry, accepted: false, after: entry.before, undone: true },
    ],
  };
}
module.exports = { checkInStatus, automaticCheck, decision, undoAutomatic };
