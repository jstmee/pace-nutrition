const { distance, shift, weekday } = require("./dates");
const { trend, pace } = require("./coach");

function history(days, today) {
  const first =
    Object.keys(days)
      .filter((d) => d <= today && days[d]?.weight)
      .sort()[0] || today;
  const rows = trend(days, today, Math.max(91, distance(first, today) + 1));
  // An estimate after the last reading of each segment is held until it expires.
  let next = Infinity;
  const held = new Set();
  for (let i = rows.length - 1; i >= 0; i--) {
    if (rows[i].value == null) next = Infinity;
    if (rows[i].raw != null) next = i;
    if (rows[i].value != null && next === Infinity) held.add(i);
  }
  return rows.map(({ date, value, raw }, i) => {
    const nearby = rows
      .slice(Math.max(0, i - 7), i + 8)
      .filter((x) => x.raw != null && x.value != null);
    const noise =
      nearby.reduce((s, x) => s + Math.abs(x.raw - x.value), 0) /
      Math.max(1, nearby.length);
    return {
      date,
      value,
      raw,
      quality: Math.min(1, nearby.length / 9),
      noise,
      holding: held.has(i),
    };
  });
}

function windowStart(end, period, first) {
  if (period === "All") return first.slice(0, 8) + "01";
  if (period === "1W") return shift(end, -6);
  const months = { "1M": 1, "3M": 3, "6M": 6, "1Y": 12 }[period];
  const d = new Date(end);
  const firstOfMonth = Date.UTC(
    d.getUTCFullYear(),
    d.getUTCMonth() - months,
    1,
  );
  const start = new Date(firstOfMonth);
  const max = new Date(
    Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0),
  ).getUTCDate();
  // The previous month anniversary is exclusive and today is inclusive.
  return shift(start.toISOString().slice(0, 10), Math.min(d.getUTCDate(), max));
}
const mean = (rows, key) => rows.reduce((s, x) => s + x[key], 0) / rows.length;
function chartData(rows, period, interval, scaleOnly = false, bounds) {
  const end = bounds?.end ?? rows.at(-1).date;
  const start =
    bounds?.start ??
    windowStart(end, period, rows.find((x) => x.raw != null)?.date || end);
  // Only measured dates count toward scale averages and changes.
  const selected = rows.filter(
    (x) =>
      x.date >= start && x.date <= end && (scaleOnly ? x.raw : x.value) != null,
  );
  const field = scaleOnly ? "raw" : "value";
  const buckets = new Map();
  for (const x of selected) {
    const key =
      interval === "W"
        ? shift(x.date, -weekday(x.date))
        : interval === "M"
          ? x.date.slice(0, 7)
          : x.date;
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(x);
  }
  const points = Array.from(buckets.values(), (group) => {
    const raw = group.filter((x) => x.raw != null);
    return {
      date: group.at(-1).date,
      first: group[0].date,
      value: mean(group, field),
      trend: mean(group, "value"),
      raw: raw.length ? mean(raw, "raw") : null,
      noise: mean(group, "noise"),
      quality: mean(group, "quality"),
      holding: group.every((x) => x.holding),
    };
  });
  return {
    start,
    end,
    points,
    average: selected.length ? mean(selected, field) : null,
    difference:
      selected.length > 1 ? selected.at(-1)[field] - selected[0][field] : null,
  };
}

// Fit a weighted line to measured days in the last three weeks.
// Require observations spanning at least two weeks before reporting a rate.
function insights(rows, plan) {
  const current = rows.at(-1).value;
  const recent = rows
    .slice(-21)
    .map((x, i) => ({ ...x, i }))
    .filter((x) => x.raw != null && x.value != null);
  let weekly = null;
  if (
    current != null &&
    recent.length >= 6 &&
    recent.at(-1).i - recent[0].i >= 14
  ) {
    let w = 0,
      x = 0,
      y = 0,
      xx = 0,
      xy = 0;
    for (const { i, value } of recent) {
      const weight = 1 + i / 10;
      w += weight;
      x += weight * i;
      y += weight * value;
      xx += weight * i * i;
      xy += weight * i * value;
    }
    weekly = (7 * (w * xy - x * y)) / (w * xx - x * x);
  }
  const projection =
    current == null || !plan ? null : current + (pace(current, plan) * 30) / 7;
  return {
    current,
    weekly,
    energy: weekly == null ? null : Math.round((weekly * 7700) / 7),
    projection,
  };
}
module.exports = { windowStart, history, chartData, insights };
