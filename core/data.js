const { validDay } = require("./dates");
const { nutrients } = require("./food");
const empty = () => ({
  version: 1,
  days: {},
  foods: [],
  journal: null,
  plans: [],
  reviews: [],
  lbs: false,
  expenditureSettings: null,
  autoReview: false,
});
function validate(s) {
  function check(ok) {
    if (!ok)
      throw Error("Invalid or unsupported Pace backup. No changes saved.");
  }
  const num = (n, min = 0, max = 1e10) =>
    Number.isFinite(n) && n >= min && n <= max;
  const str = (x) => typeof x === "string";
  const obj = (x) => x && typeof x === "object" && !Array.isArray(x);
  const values = (v) =>
    obj(v) &&
    nutrients.every((k) => num(v[k])) &&
    Object.entries(v).every(([k, x]) => /^[A-Za-z0-9 -]+$/.test(k) && num(x));
  const food = (f) =>
    obj(f) &&
    str(f.id) &&
    str(f.name) &&
    (f.instructions == null || str(f.instructions)) &&
    (f.basis == null || ["Serving", "100 g", "100 ml"].includes(f.basis)) &&
    str(f.unit) &&
    num(f.base, 0.001) &&
    values(f.values) &&
    [f.brand, f.barcode, f.serving].every((x) => x == null || str(x)) &&
    (!f.serving || num(f.size, 0.000001));
  const item = (i) =>
    obj(i) &&
    str(i.id) &&
    food(i.food) &&
    str(i.unit) &&
    num(i.quantity, 0.001) &&
    values(i.values);
  check(
    obj(s) &&
      Object.keys(s).every((k) => Object.hasOwn(empty(), k)) &&
      typeof s.lbs === "boolean" &&
      (s.autoReview === undefined || typeof s.autoReview === "boolean") &&
      s.version === 1 &&
      obj(s.days) &&
      [s.plans, s.foods, s.reviews].every(Array.isArray),
  );
  if (s.journal != null) {
    const j = s.journal;
    const meal = (items) =>
      Array.isArray(items) &&
      items.length > 0 &&
      items.every(
        (i) =>
          item(i) &&
          (i.unit === i.food.unit || i.unit === i.food.serving) &&
          /^([01]\d|2[0-3]):[0-5]\d$/.test(i.time),
      );
    check(
      obj(j) &&
        Array.isArray(j.meals) &&
        j.meals.every(
          (m) => obj(m) && str(m.id) && str(m.name) && meal(m.items),
        ) &&
        obj(j.planned) &&
        Object.entries(j.planned).every(
          ([d, items]) => validDay(d) && meal(items),
        ) &&
        num(j.goal, 0, 20000) &&
        obj(j.water) &&
        Object.entries(j.water).every(
          ([d, v]) => validDay(d) && num(v, 0, 100000),
        ) &&
        Array.isArray(j.supplements) &&
        j.supplements.every(
          (x) =>
            obj(x) &&
            str(x.id) &&
            str(x.name) &&
            str(x.label) &&
            Array.isArray(x.taken) &&
            x.taken.every(validDay),
        ),
    );
  }
  const settings = s.expenditureSettings;
  if (settings != null) {
    const profile = settings.bmr;
    if (profile != null) {
      check(
        obj(profile) &&
          ["Cunningham", "MacroFactor Equation"].includes(profile.equation) &&
          [1.2, 1.4, 1.6, 1.8].includes(profile.activity) &&
          (profile.lean == null || num(profile.lean, 1, 300)) &&
          (profile.equation !== "Cunningham" || num(profile.lean, 1, 300)) &&
          (profile.prior == null || num(profile.prior, 1, 700)) &&
          ["Unknown", "0", "1–3", "4–6", "7+"].includes(profile.exercise) &&
          ["Unsure", "Yes", "No"].includes(profile.athlete) &&
          ["Unsure", "Losing", "Stable", "Gaining"].includes(profile.progress),
      );
    }
    const kcal = (v) => Number.isInteger(v) && num(v, 1200, 6000);
    check(
      obj(settings) &&
        (settings.entered == null || validDay(settings.entered)) &&
        (settings.initial == null || kcal(settings.initial)) &&
        (settings.start == null || validDay(settings.start)) &&
        Array.isArray(settings.modes) &&
        settings.modes.every(
          (m, i) =>
            obj(m) &&
            validDay(m.date) &&
            (!i || settings.modes[i - 1].date < m.date) &&
            (m.fixed === null || kcal(m.fixed)),
        ),
    );
  }
  for (const f of s.foods)
    check(
      food(f) &&
        (!f.ingredients ||
          (Array.isArray(f.ingredients) && f.ingredients.every(item))),
    );
  for (const [date, d] of Object.entries(s.days)) {
    check(
      validDay(date) &&
        obj(d) &&
        (d.weight == null || num(d.weight, 1, 700)) &&
        (d.referenceTrend == null || num(d.referenceTrend, 1, 700)) &&
        (d.referenceBurn == null || num(d.referenceBurn)) &&
        (d.referenceGoals == null ||
          (Array.isArray(d.referenceGoals) && d.referenceGoals.every(str))) &&
        (d.healthTime == null ||
          (d.weight != null &&
            Number.isSafeInteger(d.healthTime) &&
            d.healthTime > 0)) &&
        (d.status == null ||
          ["complete", "partial", "fast"].includes(d.status)) &&
        (!d.note || str(d.note)) &&
        (!d.override || values(d.override)) &&
        Array.isArray(d.items) &&
        (d.status !== "fast" || (!d.items.length && !d.override)) &&
        d.items.every(
          (i) => item(i) && /^([01]\d|2[0-3]):[0-5]\d$/.test(i.time),
        ),
    );
  }
  for (const p of s.plans)
    check(
      obj(p) &&
        validDay(p.start) &&
        ["Gain", "Lose", "Maintain"].includes(p.mode) &&
        num(p.weight, 1, 700) &&
        num(p.kcal, 1, 10000) &&
        num(p.target, 1, 700) &&
        num(p.rate, p.mode === "Maintain" ? 0 : 0.05, 1) &&
        (p.source == null || str(p.source)) &&
        (p.manual == null || num(p.manual, 1, 10000)) &&
        (p.age == null || num(p.age, 18, 100)) &&
        (p.height == null || num(p.height, 120, 230)) &&
        num(p.protein, 0, 600) &&
        num(p.split, 0, 100) &&
        num(p.burn, 1, 10000) &&
        Array.isArray(p.offsets) &&
        p.offsets.length === 7 &&
        p.offsets.every((x) => num(x, -10000, 10000)) &&
        p.offsets.reduce((a, b) => a + b, 0) === 0,
    );
  for (const r of s.reviews)
    check(obj(r) && validDay(r.date) && num(r.before) && num(r.after));
  return s;
}
module.exports = { empty, validate };
