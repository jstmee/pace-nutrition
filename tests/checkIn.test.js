const { empty, validate } = require("../core/data");
const { range, shift } = require("../core/dates");
const { daily, planAt, review } = require("../core/coach");
const {
  checkInStatus,
  automaticCheck,
  decision,
  undoAutomatic,
} = require("../core/checkIn");
const { repeatFoods, plateTotal, portion } = require("../core/food");
const today = "2026-04-01",
  yesterday = shift(today, -1);
function fixture(slope = 0) {
  const s = empty();
  s.autoReview = true;
  s.plans = [
    {
      mode: "Gain",
      target: 85,
      weight: 80,
      rate: 0.25,
      kcal: 2400,
      burn: 2200,
      start: shift(today, -7),
      height: 180,
      protein: 140,
      split: 60,
      offsets: [-40, -40, -40, -40, -40, 100, 100],
    },
  ];
  range(yesterday, 7).forEach(
    (d, i) =>
      (s.days[d] = {
        weight: 80 + (slope * i) / 7,
        items: [],
        override: { kcal: 2400, protein: 140, carbs: 280, fat: 80 },
        status: "complete",
      }),
  );
  return validate(s);
}
test.each([
  ["Gain", 85, 0, 2500],
  ["Gain", 85, 0.5, 2300],
  ["Lose", 75, 0, 2300],
  ["Lose", 75, -0.5, 2500],
  ["Maintain", 80, 0, 2400],
])(
  "one automatic %s decision after a week at %s and %s",
  (mode, target, rate, expected) => {
    const s = fixture(rate);
    Object.assign(s.plans[0], { mode, target });
    expect(decision(s, yesterday, true, true)).toBeNull();
    const next = validate({ ...s, ...decision(s, today, true, true) });
    expect(planAt(next, today).kcal).toBe(expected);
    expect(planAt(next, yesterday).kcal).toBe(2400);
    expect(next.reviews).toHaveLength(1);
    expect(next.reviews[0].evidence.confidence).toBe("Higher");
    expect(decision(next, today, true, true)).toBeNull();
    expect(checkInStatus(next, today)).toMatchObject({
      wait: 7,
      logged: 7,
      weighed: 7,
    });
    const totals = range(shift(today, 6), 7).map((d) =>
      daily(planAt(next, d), d),
    );
    expect(totals.reduce((v, r) => v + r.kcal, 0)).toBe(expected * 7);
    expect(totals.every((r) => r.protein === 140)).toBe(true);
  },
);
test("undo restores only the active automatic plan, is idempotent and holds the week", () => {
  const s = fixture();
  const next = { ...s, ...decision(s, today, true, true) };
  expect(undoAutomatic(next, shift(today, 1))).toBeNull();
  const restored = validate({ ...next, ...undoAutomatic(next, today) });
  expect(restored.autoReview).toBe(false);
  expect(restored.plans).toEqual(s.plans);
  expect(undoAutomatic(restored, today)).toBeNull();
  expect(decision(restored, today, true)).toBeNull();
});
test("off, static, partial, incomplete, outliers, and conflicting intake never auto apply", () => {
  for (const change of [
    (s) => (s.autoReview = false),
    (s) => (s.plans[0].static = true),
    (s) => (s.days[yesterday].status = "partial"),
    (s) => delete s.days[yesterday],
    (s) => (s.days[yesterday].weight = 95),
    (s) => (s.plans[0].kcal = 2800),
    (s) => (s.plans[0].target = 80),
  ]) {
    const s = fixture();
    change(s);
    expect(decision(s, today, true, true)).toBeNull();
  }
});
test("lower confidence still permits a manual decision", () => {
  const s = fixture();
  for (const d of range(shift(yesterday, -1), 3)) delete s.days[d].weight;
  expect(automaticCheck(s, today).reason).toMatch(/well-spaced/);
  expect(decision(s, today, true).reviews[0].after).toBeGreaterThan(2400);
});
test("previous maintenance can veto conflicting automation without altering manual review", () => {
  const s = fixture();
  const before = review(s, today);
  for (const d of range(shift(today, -8), 35))
    s.days[d] = {
      ...s.days[yesterday],
      override: { ...s.days[yesterday].override, kcal: 1700 },
    };
  expect(review(s, today)).toEqual(before);
  expect(automaticCheck(s, today).reason).toMatch(/opposite/);
});
test("repeat portions keep amounts, times and new ids, and replace overridden intake in preview", () => {
  const item = {
    ...portion(
      {
        id: "oats",
        name: "Oats",
        base: 100,
        unit: "g",
        values: { kcal: 380, protein: 15, carbs: 60, fat: 5 },
      },
      50,
    ),
    time: "08:00",
  };
  const day = { items: [item] };
  const copy = repeatFoods(day);
  expect(copy[0].id).not.toBe(item.id);
  expect(copy[0].time).toBe(item.time);
  expect(plateTotal({ ...day, override: { kcal: 2000 } }, copy).kcal).toBe(380);
  expect(repeatFoods({ ...day, override: { kcal: 2000 } })).toEqual([]);
  expect(repeatFoods({ status: "fast", items: [] })).toEqual([]);
});
