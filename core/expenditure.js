const { maintenanceHistory, planAt, fixedAt } = require("./coach");
const { distance, range } = require("./dates");

function expenditure(state, today, imported = false, windowLength) {
  const settings = state.expenditureSettings;
  const { start, initial } = settings || {};
  const { days, plans } = state;
  const refs = Object.keys(days)
    .filter((d) => d <= today && days[d].referenceBurn > 0)
    .sort();
  const end = imported ? (refs.at(-1) ?? today) : today;
  const first = imported
    ? refs[0]
    : Object.keys(days)
        .filter((d) => d <= today && (days[d].weight || days[d].status))
        .concat(
          (settings?.modes || [])
            .filter((m) => m.date <= today)
            .map((m) => m.date),
          start && start <= today ? [start] : [],
          initial && settings.entered && settings.entered <= today
            ? [settings.entered]
            : [],
        )
        .concat(plans.filter((p) => p.start <= today).map((p) => p.start))
        .sort()[0];
  const length = windowLength ?? distance(first ?? end, end) + 1;
  const series = imported
    ? range(end, length).map((date) => ({ date }))
    : maintenanceHistory(days, end, length, state);
  return series.map((row) => {
    const { date, held, burn, flux } = row;
    const plan = planAt(state, date);
    const fixed = fixedAt(state, date);
    const seed =
      (!start || date >= start) && date >= (first ?? today) ? initial : null;
    const value = imported
      ? days[date]?.referenceBurn || null
      : (fixed ?? burn ?? seed ?? plan?.burn ?? null);
    const status =
      value == null
        ? "Waiting"
        : imported
          ? "Imported"
          : fixed != null
            ? "Static"
            : held
              ? "Holding"
              : burn
                ? "Updating"
                : seed != null
                  ? "Manual"
                  : "Starting";
    return {
      ...row,
      status,
      value,
      holding: status === "Holding",
      noise: status === "Updating" ? flux : 0,
      quality: 1,
    };
  });
}
// Match by calendar key. Starting and fixed values are not learned estimates.
function comparison(rows, days) {
  let count = 0,
    total = 0,
    latest = null;
  for (const row of rows) {
    const reference = days[row.date]?.referenceBurn;
    if (!(reference > 0) || !["Holding", "Updating"].includes(row.status))
      continue;
    count++;
    total += Math.abs(row.value - reference);
    latest = { date: row.date, pace: row.value, reference, held: row.holding };
  }
  return count ? { count, meanAbsolute: total / count, latest } : null;
}
module.exports = { expenditure, comparison };
