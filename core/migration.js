const { readTables } = require("./workbook");
const { validDay, shift } = require("./dates");
const { validate } = require("./data");
const { number } = require("./food");
const names = [
  "Calories & Macros",
  "Partial Logging",
  "Micronutrients",
  "Scale Weight",
  "Weight Trend",
  "Expenditure",
  "Weight Goals",
  "Custom Foods",
  "Food Log Notes",
];
function dayKey(value) {
  const s = String(value).trim();
  let date = s;
  if (/^\d+(?:\.0+)?$/.test(s) && +s >= 1 && +s <= 110000)
    date = shift("1899-12-30", +s);
  const parts = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s);
  if (parts)
    date = [
      parts[3],
      parts[2].padStart(2, "0"),
      parts[1].padStart(2, "0"),
    ].join("-");
  if (!validDay(date) || date < "1900-01-01")
    throw Error("Invalid date in export.");
  return date;
}
function dailyTotals(row) {
  return {
    kcal: number(row["Calories (kcal)"]),
    protein: number(row["Protein (g)"]),
    fat: number(row["Fat (g)"]),
    carbs: number(row["Carbs (g)"]),
  };
}
function micros(row) {
  const values = {};
  for (const [header, v] of Object.entries(row)) {
    if (
      v == null ||
      !header.endsWith(")") ||
      [
        "Calories (kcal)",
        "Protein (g)",
        "Fat (g)",
        "Carbs (g)",
        "Serving Weight (g)",
      ].includes(header)
    )
      continue;
    const key = header
      .replace(/^Vitamin /, "")
      .replace(/, [^(]+/, " ")
      .replace(/^Omega-3 /, "")
      .replace("Sugars Added", "Added sugars")
      .replace(
        / \(g\)$/,
        ["Water (g)", "Alcohol (g)"].includes(header) ? " g" : "",
      )
      .replace(/[()]/g, "");
    if (/^[A-Za-z0-9 -]+$/.test(key)) values[key] = number(v);
  }
  return values;
}
function parseExport(bytes, today) {
  const tables = readTables(bytes, names);
  const days = {},
    foods = [],
    flags = new Map();
  let skippedFoods = 0,
    blank = 0,
    future = 0;
  const seen = new Set();
  for (const name of names) {
    for (const row of tables[name] || []) {
      if (name === "Custom Foods") {
        const label = row["Food Name"]?.trim();
        if (
          !label ||
          !row["Serving Qty"] ||
          !row["Calories (kcal)"] ||
          !row["Serving Size"]
        ) {
          skippedFoods++;
          continue;
        }
        const grams = Number(row["Serving Weight (g)"]);
        const qty = number(row["Serving Qty"], 0.001);
        foods.push({
          id: "mf-" + encodeURIComponent(label),
          name: label,
          brand: "MacroFactor",
          base: grams > 0 ? grams : qty,
          unit: grams > 0 ? "g" : row["Serving Size"],
          ...(grams > 0
            ? { serving: row["Serving Size"], size: grams / qty }
            : {}),
          values: { ...dailyTotals(row), ...micros(row) },
        });
        continue;
      }
      const d = dayKey(name === "Weight Goals" ? row["Start Date"] : row.Date);
      if (d > today) {
        future++;
        continue;
      }
      if (
        seen.has(name + d) &&
        !["Food Log Notes", "Weight Goals"].includes(name)
      )
        throw Error("Duplicate dates in " + name);
      seen.add(name + d);
      if (name === "Partial Logging") {
        const flag = row[name]?.trim().toLowerCase();
        if (!["yes", "no", "true", "false", "1", "0"].includes(flag))
          throw Error("Unrecognized partial logging status.");
        flags.set(d, ["yes", "true", "1"].includes(flag));
        continue;
      }
      const entry = (days[d] ??= {});
      switch (name) {
        case "Calories & Macros":
          if (+row["Calories (kcal)"] > 0) entry.totals = dailyTotals(row);
          else if (row["Calories (kcal)"] != null)
            number(row["Calories (kcal)"]);
          break;
        case "Micronutrients":
          if (entry.totals) Object.assign(entry.totals, micros(row));
          break;
        case "Scale Weight":
          entry.weight = number(row["Weight (kg)"], 1, 700);
          break;
        case "Weight Trend":
          entry.referenceTrend = number(row["Trend Weight (kg)"], 1, 700);
          break;
        case "Expenditure":
          if (row.Expenditure != null)
            entry.referenceBurn = number(row.Expenditure);
          break;
        case "Weight Goals":
          (entry.referenceGoals ??= []).push(
            [
              row.Goal,
              row.Status,
              row["Goal Weight (kg)"] && +row["Goal Weight (kg)"] + " kg",
              row["Goal Rate per Week (%)"] &&
                +row["Goal Rate per Week (%)"] + "% per week",
            ]
              .filter(Boolean)
              .join(" · "),
          );
          break;
        case "Food Log Notes":
          entry.note = [entry.note, row[name]].filter(Boolean).join("\n");
          break;
      }
    }
  }
  for (const [date, flag] of flags) if (flag && !days[date]?.totals) blank++;
  for (const [date, item] of Object.entries(days))
    if (item.totals) item.flag = flags.get(date);
  const dates = Object.keys(days)
    .filter((d) => days[d].totals || days[d].weight)
    .sort();
  if (!dates.length && !foods.length)
    throw Error("No compatible MacroFactor entries.");
  return { days, foods, skippedFoods, blank, future, dates };
}
const defaults = {
  nutrition: true,
  weights: true,
  notes: true,
  foods: true,
  references: true,
  replace: false,
  confirmUnmarked: false,
};
function preview(state, source, options = {}, today) {
  const opts = { ...defaults, ...options };
  const days = { ...state.days },
    foods = [...state.foods];
  const stats = {
    complete: 0,
    partial: 0,
    unmarked: 0,
    weights: 0,
    notes: 0,
    foods: 0,
    references: 0,
    conflicts: 0,
    changes: 0,
  };
  for (const [date, row] of Object.entries(source.days)) {
    const old = days[date] ?? { items: [] };
    const patch = {};
    function add(conflict, fields) {
      if (conflict) stats.conflicts++;
      if (conflict && !opts.replace) return false;
      Object.assign(patch, fields);
      return true;
    }
    if (opts.nutrition && row.totals) {
      const status =
        date < today &&
        (row.flag === false || (row.flag === undefined && opts.confirmUnmarked))
          ? "complete"
          : "partial";
      // Never hide an itemized log or replace a confirmed fast with daily totals.
      if (old.items.length || old.status === "fast") stats.conflicts++;
      else if (add(!!old.override, { override: row.totals, status })) {
        if (row.flag === undefined) stats.unmarked++;
        stats[status]++;
      }
    }
    if (
      opts.weights &&
      row.weight != null &&
      add(old.weight != null, {
        weight: row.weight,
        healthTime: null,
        weightSource: "MacroFactor",
      })
    )
      stats.weights++;
    if (opts.notes && row.note && add(!!old.note, { note: row.note }))
      stats.notes++;
    if (opts.references) {
      for (const key of ["referenceBurn", "referenceTrend", "referenceGoals"]) {
        if (row[key] != null && add(old[key] != null, { [key]: row[key] }))
          stats.references++;
      }
    }
    if (Object.keys(patch).length) {
      days[date] = { ...old, ...patch };
      stats.changes++;
    }
  }
  if (opts.foods) {
    const existing = new Set(foods.map((f) => f.name.trim().toLowerCase()));
    for (const food of source.foods) {
      const key = food.name.toLowerCase();
      if (existing.has(key) || foods.some((f) => f.id === food.id)) {
        stats.conflicts++;
        continue;
      }
      foods.push(food);
      existing.add(key);
      stats.foods++;
      stats.changes++;
    }
  }
  validate({ ...state, days, foods });
  return { update: { days, foods }, stats };
}
module.exports = { parseExport, preview, defaults };
