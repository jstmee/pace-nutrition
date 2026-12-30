const { today, validDay } = require("./dates");

function mergeWeights(days, records, now = Date.now()) {
  const latest = new Map();
  const current = today(new Date(now));
  let skipped = 0,
    added = 0,
    updated = 0,
    manual = 0;
  for (const row of records) {
    if (
      !validDay(row?.date) ||
      row.date > current ||
      !Number.isSafeInteger(row.time) ||
      row.time <= 0 ||
      row.time > now ||
      !Number.isFinite(row.kg) ||
      row.kg < 20 ||
      row.kg > 500
    ) {
      skipped++;
      continue;
    }
    const last = latest.get(row.date);
    if (!last || last.time <= row.time) latest.set(row.date, row);
  }
  const next = { ...days };
  for (const [date, { kg, time }] of latest) {
    const day = days[date] ?? { items: [] };
    if (day.weight != null && day.healthTime == null) {
      manual++;
      continue;
    }
    if (day.healthTime > time || (day.healthTime === time && day.weight === kg))
      continue;
    if (day.weight == null) added++;
    else updated++;
    next[date] = { ...day, weight: kg, healthTime: time };
  }
  return {
    days: added || updated ? next : days,
    added,
    updated,
    manual,
    skipped,
  };
}

function removeImports(days) {
  const next = { ...days };
  for (const [date, day] of Object.entries(days)) {
    if (day.healthTime != null) {
      next[date] = { ...day, weight: null, healthTime: null };
    }
  }
  return next;
}

module.exports = { mergeWeights, removeImports };
