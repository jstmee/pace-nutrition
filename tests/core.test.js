const { range, week, shift, distance, validDay } = require("../core/dates");
const {
  sum,
  portion,
  intake,
  recipe,
  complete,
  number,
} = require("../core/food");
const { validate, empty } = require("../core/data");
const {
  trend,
  analyze,
  review,
  pace,
  eta,
  daily,
  budget,
  startBurn,
  planAt,
} = require("../core/coach");
const food = {
  id: "1",
  name: "Demo",
  base: 100,
  unit: "g",
  size: 50,
  serving: "slice",
  values: { kcal: 161, protein: 10, fat: 5, carbs: 40 },
};
const date = "2026-04-01",
  end = shift(date, -1);
const plan = {
  mode: "Gain",
  rate: 0.25,
  start: "2026-01-01",
  weight: 80,
  target: 85,
  kcal: 2400,
  protein: 140,
  split: 60,
  burn: 2400,
  offsets: [-40, -40, -40, -40, -40, 100, 100],
};
function history(rate = 0) {
  const s = empty();
  s.plans = [{ ...plan }];
  range(end, 21).forEach(
    (d, i) =>
      (s.days[d] = {
        items: [],
        status: "complete",
        weight: 80 + (i * rate) / 7,
        override: { kcal: 2400, protein: 100, carbs: 320, fat: 80 },
      }),
  );
  return s;
}
test("calendar arithmetic across leap years and DST", () => {
  expect(shift("2024-02-28", 1)).toBe("2024-02-29");
  expect(distance("2025-03-01", "2025-04-01")).toBe(31);
  expect(week("2026-01-01")[0]).toBe("2025-12-29");
  expect(validDay("2025-02-29")).toBe(false);
});
test.each(["", "-1", "1e4", "NaN", "Infinity", ".."])(
  "reject invalid quantity %s",
  (v) => expect(() => number(v)).toThrow(),
);
test("label energy is independent and scales before rounding", () => {
  const entry = portion(food, 1, "slice");
  expect(entry.values.kcal).toBe(80.5);
  expect(sum([entry.values, entry.values])).toEqual(food.values);
  expect(portion(food, 150).values.kcal).toBe(241.5);
  expect(() => portion(food, 10, "ml")).toThrow();
});
test("cooked yield and serving count agree", () => {
  const r = recipe("test", [portion(food, 800)], 4, 600);
  expect(portion(r, 150).values).toEqual(portion(r, 1, "serving").values);
});
test("overrides, fasts and incomplete logs are distinct", () => {
  const day = { items: [portion(food, 100)], override: { kcal: 820 } };
  expect(intake(day).kcal).toBe(820);
  expect(complete(day)).toBe(false);
  expect(complete({ status: "fast" })).toBe(true);
  expect(intake({ status: "fast" }).kcal).toBe(0);
});
test("goal pace scales with reference mass", () => {
  expect(pace(80, { ...plan, rate: 0.5 })).toBe(0.4);
  expect(pace(78, { ...plan, mode: "Lose", rate: 0.5 })).toBe(-0.39);
  expect(eta(86, plan)).toBe(0);
  expect(eta(80, plan)).toBeGreaterThan(100);
});
test("maintenance deadband and correction direction", () => {
  const p = { mode: "Maintain", target: 80 };
  expect(pace(80.2, p)).toBe(0);
  expect(pace(81, p)).toBeLessThan(0);
  expect(pace(79, p)).toBeGreaterThan(0);
});
test("initial estimate supports manual override", () => {
  expect(
    startBurn({ age: 30, height: 180, weight: 80, sex: "Male", activity: 1.4 }),
  ).toBe(2492);
  expect(startBurn({ manual: 2100 })).toBe(2100);
});
test("week totals and plan dates", () => {
  expect(week(date).reduce((s, d) => s + daily(plan, d).kcal, 0)).toBe(16800);
  expect(planAt(history(), "2025-01-01")).toBeNull();
});
test("stable energy, one-day outlier and future data", () => {
  const s = history();
  s.days[end].weight = 95;
  s.days[date] = { weight: 93, override: { kcal: 6000 }, status: "complete" };
  expect(trend(s.days, end, 1)[0].value).toBe(80);
  expect(review(s, date).burn).toBe(2400);
  expect(review(s, date).next).toBe(2500);
});
test.each([
  ["Lose", 75, 0, -100],
  ["Gain", 85, 0, 100],
  ["Gain", 85, 0.5, -100],
  ["Lose", 75, -0.5, 100],
  ["Maintain", 80, 0, 0],
])("review %s at %s and %s kg/wk", (mode, target, rate, delta) => {
  const s = history(rate);
  Object.assign(s.plans[0], { mode, target });
  expect(review(s, date).delta).toBe(delta);
});
test("sparse, unstable, paused and repeated decisions hold", () => {
  const s = history();
  for (const d of range(end, 3)) s.days[d].status = "partial";
  expect(review(s, date).next).toBeUndefined();
  expect(review(history(2), date).next).toBeUndefined();
  const paused = history();
  paused.plans[0].static = true;
  expect(review(paused, date).next).toBeUndefined();
  const done = history();
  done.reviews.push({ date });
  expect(review(done, date).next).toBeUndefined();
});
test("valid backup roundtrip and malformed backup rejection", () => {
  const s = history();
  s.foods.push(food);
  s.days[end].items = [{ ...portion(food, 50), time: "09:35" }];
  expect(validate(JSON.parse(JSON.stringify(s)))).toEqual(s);
  expect(() => validate({ ...s, version: 3 })).toThrow();
  expect(() => validate({ ...s, days: { invalid: {} } })).toThrow();
});
test("rolling histories cannot see the future", () => {
  const s = history(0.12);
  const first = review(s, date);
  for (const d of range(shift(date, 90), 90)) s.days[d] = { weight: 100 };
  expect(review(s, date)).toEqual(first);
});

test("irregular weigh-ins use actual center dates", () => {
  const s = history(0.35);
  const dates = range(end, 21);
  for (const i of [0, 1, 2, 3, 17, 18, 19, 20]) delete s.days[dates[i]].weight;
  expect(review(s, date).rate).toBeCloseTo(0.35, 7);
});
test("sparse weights and safe re-entry", () => {
  const s = history();
  for (const d of range(end, 5)) delete s.days[d].weight;
  expect(review(s, date).next).toBeUndefined();
  s.days[end].weight = 80;
  expect(review(s, date).next).toBe(2500);
});
test("the maintenance boundary includes 0.7 kg", () => {
  expect(pace(80.7, { mode: "Maintain", target: 80 })).toBe(0);
});
test("reject invalid and conflicting imported data", () => {
  expect(() =>
    validate({
      ...empty(),
      days: { [date]: { items: [], status: "fast", override: food.values } },
    }),
  ).toThrow();
  expect(() => validate({ ...empty(), unknown: true })).toThrow();
});
test("static and unstable evidence do not propose targets", () => {
  const s = history();
  s.plans[0].static = true;
  expect(review(s, date).reason).toMatch(/Static/);
  s.plans[0].static = false;
  for (const d of range(end, 7)) s.days[d].weight = 85;
  expect(review(s, date).reason).toMatch(/Unstable/);
});
test("goal completion and individual-day bounds hold", () => {
  const s = history();
  s.plans[0].target = 80;
  expect(review(s, date).reason).toMatch(/reached/);
  s.plans[0].target = 75;
  s.plans[0].mode = "Lose";
  s.plans[0].offsets = [-900, 150, 150, 150, 150, 150, 150];
  expect(review(s, date).next).toBeUndefined();
});
