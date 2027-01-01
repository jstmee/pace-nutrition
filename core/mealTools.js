const { portion, number, uid, sum, plateTotal } = require("./food");
const { range, shift } = require("./dates");
const norm = (s) =>
  String(s || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
const density = (f) =>
  f.values.kcal > 0 ? f.values.protein / f.values.kcal : 0;
function history(days, today) {
  const usage = new Map(),
    pairs = new Map();
  for (const d of range(today, 90)) {
    const day = days[d];
    if (!day || day.override || day.status === "fast") continue;
    const groups = new Map();
    for (const i of [...day.items].sort((a, b) =>
      a.time.localeCompare(b.time),
    )) {
      const id = i.food.id;
      usage.set(id, {
        last: i,
        count: (usage.get(id)?.count || 0) + 1,
        date: d,
      });
      const hour = i.time.slice(0, 2);
      if (!groups.has(hour)) groups.set(hour, new Set());
      groups.get(hour).add(id);
    }
    for (const group of groups.values())
      for (const id of group) {
        if (!pairs.has(id)) pairs.set(id, new Map());
        const counts = pairs.get(id);
        for (const other of group)
          if (other !== id) counts.set(other, (counts.get(other) || 0) + 1);
      }
  }
  return { usage, pairs };
}
function searchFoods(foods, query, usage, sort) {
  const q = norm(query);
  const rank = (f) =>
    norm(f.name) === q || (q && f.barcode === q)
      ? 3
      : norm(f.name).startsWith(q)
        ? 2
        : 1;
  return foods
    .filter((f) => {
      const text = norm([f.name, f.brand, f.barcode].join(" "));
      return q.split(" ").every((t) => text.includes(t));
    })
    .sort(
      (a, b) =>
        (sort === "Protein" && density(b) - density(a)) ||
        (q && rank(b) - rank(a)) ||
        (sort === "Recent" &&
          (usage.get(b.id)?.date || "").localeCompare(
            usage.get(a.id)?.date || "",
          )) ||
        Number(!!b.favorite) - Number(!!a.favorite) ||
        (usage.get(b.id)?.count || 0) - (usage.get(a.id)?.count || 0),
    );
}
function usual(f, usage) {
  const i = usage.get(f.id)?.last;
  if (i && (i.unit === f.unit || i.unit === f.serving))
    return portion(f, i.quantity, i.unit);
  return f.serving
    ? portion(f, 1, f.serving)
    : portion(f, f.ingredients ? 1 : f.base);
}
function suggestions(foods, stats, plate, day, targets) {
  const selected = new Set(plate.map((i) => i.food.id));
  const left = targets ? targets.kcal - plateTotal(day, plate).kcal : 0;
  const options = foods
    .filter((f) => !selected.has(f.id) && stats.usage.has(f.id))
    .map((f) => {
      let count = 0;
      for (const id of selected)
        count = Math.max(count, stats.pairs.get(id)?.get(f.id) || 0);
      return { ...usual(f, stats.usage), count };
    });
  const together = options
    .filter((i) => i.count >= 2)
    .sort((a, b) => b.count - a.count)
    .slice(0, 3);
  const fits = options
    .filter(
      (i) =>
        !together.includes(i) && i.values.kcal > 0 && i.values.kcal <= left,
    )
    .sort((a, b) => b.values.protein - a.values.protein)
    .slice(0, 3);
  return { together, fits };
}
function energy(v) {
  return Math.round(
    4 * number(v.protein || 0) +
      4 * number(v.carbs || 0) +
      9 * number(v.fat || 0),
  );
}
// Explicit units must be convertible. Never guess a count from a gram-only label.
const singular = (x) => norm(x).replace(/s$/, "");
function describe(text, foods) {
  return text
    .replace(/(\d),(\d)/g, "$1.$2")
    .split(/[,;\n]|\s+and\s+(?=\d|a\s|an\s)/i)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((line) => {
      try {
        const match = line.match(/^(\d+(?:\.\d+)?|an?\b)\s*(.*)$/i);
        const qty = match
          ? number(/^a/i.test(match[1]) ? 1 : match[1], 0.001)
          : null;
        const rest = norm(match ? match[2] : line);
        const candidates = [];
        for (const food of foods) {
          for (const title of [
            food.name,
            [food.brand, food.name].filter(Boolean).join(" "),
          ]) {
            const name = norm(title);
            const suffix = [name, name + "s", singular(name)].find(
              (x) => x && (rest === x || rest.endsWith(" " + x)),
            );
            if (!suffix) continue;
            const prefix = rest
              .slice(0, rest.length - suffix.length)
              .trim()
              .replace(/^grams?$/, "g")
              .replace(/^millilit(er|re)s?$/, "ml");
            if (prefix && qty == null) continue;
            const unit = prefix === "kg" ? "g" : prefix === "l" ? "ml" : prefix;
            let actual = unit
              ? [food.unit, food.serving].find(
                  (u) => u && singular(u) === singular(unit),
                )
              : food.serving || food.unit;
            if (
              !actual ||
              (qty != null &&
                !prefix &&
                !food.serving &&
                ["g", "ml"].includes(food.unit))
            )
              continue;
            candidates.push({
              food,
              actual,
              amount:
                qty == null
                  ? actual === food.unit && !food.ingredients
                    ? food.base
                    : 1
                  : qty * (prefix === "kg" || prefix === "l" ? 1000 : 1),
              score: suffix.length * 2 + Number(suffix === name),
            });
            break;
          }
        }
        candidates.sort((a, b) => b.score - a.score);
        const c = candidates[0];
        if (!c) throw Error("Check the saved name and unit.");
        if (candidates[1]?.score === c.score)
          throw Error("Multiple matches. Include the brand.");
        return { line, item: portion(c.food, c.amount, c.actual) };
      } catch (e) {
        return { line, error: e.message };
      }
    });
}
function cloneMeal(items, time) {
  return items.map((i) => ({ ...i, id: uid(), time: time || i.time }));
}
function shopping(plans, start) {
  const totals = new Map();
  for (const date of range(shift(start, 6), 7))
    for (const i of plans[date] || []) {
      const { food: f } = i;
      const id = JSON.stringify([f.id, f.name, f.brand, f.unit]);
      const row = totals.get(id) || {
        name: f.name,
        brand: f.brand,
        unit: f.unit,
        quantity: 0,
      };
      row.quantity += i.quantity * (i.unit === f.unit ? 1 : f.size);
      totals.set(id, row);
    }
  return [...totals.values()].sort((a, b) => a.name.localeCompare(b.name));
}
function patterns(days, date) {
  const totals = new Map();
  let logged = 0;
  for (const d of range(date, 56)) {
    const day = days[d];
    if (!day || day.override || day.status !== "complete" || !day.items.length)
      continue;
    logged++;
    for (const i of day.items) {
      const name = i.food.name;
      totals.set(name, sum([totals.get(name) || {}, i.values]));
    }
  }
  const top = (k) =>
    [...totals]
      .sort((a, b) => b[1][k] - a[1][k])
      .filter((x) => x[1][k] > 0)
      .slice(0, 3);
  return { logged, calories: top("kcal"), protein: top("protein") };
}
// A planned row keeps its ID on the temporary plate. Consume only rows actually logged.
function logPlate(state, date, plate) {
  const day = state.days[date] || { items: [] };
  const update = {
    days: {
      ...state.days,
      [date]: {
        ...day,
        items: [...day.items, ...cloneMeal(plate)],
        override: null,
        status: "partial",
      },
    },
  };
  const planned = state.journal?.planned[date];
  if (planned) {
    const ids = new Set(plate.map((i) => i.id));
    const remaining = planned.filter((i) => !ids.has(i.id));
    if (remaining.length !== planned.length) {
      const next = { ...state.journal.planned };
      if (remaining.length) next[date] = remaining;
      else delete next[date];
      update.journal = { ...state.journal, planned: next };
    }
  }
  return update;
}
// Suggest intact past meals. Nothing is written until the user approves a draft.
function draftDay(days, today, date, target, shuffle = 0) {
  const existing = days[date];
  if (
    !target ||
    existing?.override ||
    existing?.status === "fast" ||
    existing?.status === "complete"
  )
    return [];
  const logged = sum((existing?.items || []).map((i) => i.values));
  let left = target.kcal - logged.kcal;
  let protein = Math.max(0, target.protein - logged.protein);
  const slot = (i) => Math.floor(Number(i.time.slice(0, 2)) / 6);
  const occupied = new Set(existing?.items.map(slot));
  const candidates = [];
  for (const d of range(
    date > today ? today : shift(today, -1),
    60,
  ).reverse()) {
    const day = days[d];
    if (!day?.items.length || day.override || day.status !== "complete")
      continue;
    const groups = new Map();
    for (const i of day.items) {
      const h = i.time.slice(0, 2);
      if (!groups.has(h)) groups.set(h, []);
      groups.get(h).push(i);
    }
    for (const items of groups.values()) {
      const values = sum(items.map((i) => i.values));
      if (values.kcal > 0)
        candidates.push({ items, values, slot: slot(items[0]) });
    }
  }
  const draft = [];
  while (left > 0) {
    const available = candidates.filter(
      (m) => !occupied.has(m.slot) && m.values.kcal <= left,
    );
    if (!available.length) break;
    const slots = new Set(available.map((m) => m.slot)).size;
    const score = (m) =>
      Math.abs(m.values.kcal - left / slots) / left +
      Math.max(0, protein / slots - m.values.protein) / Math.max(1, protein);
    available.sort((a, b) => score(a) - score(b));
    const pick = available[shuffle % Math.min(4, available.length)];
    draft.push(...pick.items);
    occupied.add(pick.slot);
    left -= pick.values.kcal;
    protein = Math.max(0, protein - pick.values.protein);
  }
  return draft.sort((a, b) => a.time.localeCompare(b.time));
}
module.exports = {
  draftDay,
  logPlate,
  history,
  searchFoods,
  usual,
  suggestions,
  energy,
  describe,
  cloneMeal,
  shopping,
  patterns,
};
