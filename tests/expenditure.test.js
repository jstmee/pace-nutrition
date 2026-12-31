const { maintenanceHistory, review } = require("../core/coach");
const { expenditure } = require("../core/expenditure");
const { chartData } = require("../core/weightInsights");
const { range, shift } = require("../core/dates");

const end = "2026-04-01";
const day = (kcal = 2400, weight = 80) => ({
  items: [],
  status: "complete",
  override: { kcal },
  weight,
});
function log(n = 35) {
  return Object.fromEntries(
    range(shift(end, -1), n).map((date) => [date, day()]),
  );
}
test("maintenance responds gradually and identically across viewports", () => {
  const days = log();
  for (const k of range(shift(end, -1), 10)) days[k] = day(3000);
  const rows = maintenanceHistory(days, end, 35);
  expect(rows.at(-11).burn).toBe(2400);
  expect(rows.at(-1).burn).toBeGreaterThan(2400);
  expect(rows.at(-1).burn).toBeLessThan(3000);
  expect(rows.at(-1).flux).toBeGreaterThan(0);
  expect(maintenanceHistory(days, end, 7)).toEqual(rows.slice(-7));
  for (let i = 26; i < 35; i++)
    expect(rows[i].burn - rows[i - 1].burn).toBeLessThanOrEqual(20);
  const prior = rows.at(-1);
  days[end] = day(1000, 85);
  days[shift(end, 1)] = day(4400, 60);
  expect(maintenanceHistory(days, end)[0]).toEqual(prior);
});
test("partial days hold and four complete days can resume after a long gap", () => {
  const days = log();
  const later = shift(end, 80);
  for (const d of range(shift(later, -1), 4)) days[d] = day(2600);
  const before = maintenanceHistory(days, later)[0];
  expect(before).toMatchObject({ held: false, logCount: 4, weightCount: 4 });
  expect(before.burn).toBeGreaterThan(2400);
  days[shift(later, -5)] = { ...day(8000, 140), status: "partial" };
  expect(maintenanceHistory(days, later)[0]).toEqual(before);
  expect(maintenanceHistory(days, shift(later, -1))[0]).toMatchObject({
    held: true,
    burn: 2400,
  });
  expect(
    review({ plans: [{ start: end }], days, reviews: [] }, later).next,
  ).toBeUndefined();
});
test("imported rows do not leak into estimates or fill unknown dates", () => {
  const days = log();
  days[shift(end, -4)].referenceBurn = 2000;
  days[shift(end, -2)].referenceBurn = 2200;
  const state = { days, plans: [] };
  const rows = expenditure(state, end, true);
  expect(rows.map((r) => r.value)).toEqual([2000, null, 2200]);
  const chart = chartData(
    rows,
    "All",
    "D",
    false,
    { start: rows[0].date, end: rows[2].date },
    true,
  );
  expect(chart.average).toBe(2100);
  expect(chart.difference).toBe(200);
  expect(chart.points).toHaveLength(2);
  expect(expenditure(state, end).at(-1)).toMatchObject({
    value: 2400,
    status: "Updating",
  });
});
test("no plan, starting value and static mode remain distinguishable", () => {
  expect(expenditure({ days: {}, plans: [] }, end)[0].status).toBe("Waiting");
  const plan = { start: end, burn: 2300 };
  expect(expenditure({ days: {}, plans: [plan] }, end)[0].status).toBe(
    "Starting",
  );
  expect(
    expenditure({ days: log(), plans: [{ ...plan, static: true }] }, end).at(
      -1,
    ),
  ).toMatchObject({ status: "Static", value: 2300 });
});

const { restingEnergy, startBurn, fixedAt, setMode } = require("../core/coach");
const { empty, validate } = require("../core/data");
test("manual fallback works without a plan, adapts and respects a reset", () => {
  const s = empty();
  s.expenditureSettings = { initial: 1900, entered: end, modes: [] };
  expect(expenditure(s, end)[0]).toMatchObject({
    value: 1900,
    status: "Manual",
  });
  s.days = log(7);
  const latest = expenditure(s, end).at(-1);
  expect(latest.status).toBe("Updating");
  expect(latest.value).toBeGreaterThan(1900);
  expect(latest.value).toBeLessThan(2400);
  s.expenditureSettings.start = end;
  expect(expenditure(s, end).at(-1)).toMatchObject({
    status: "Manual",
    value: 1900,
  });
  s.days[end] = { items: [], referenceBurn: 1700 };
  expect(expenditure(s, end, true).at(-1).value).toBe(1700);
});
test("static and dynamic changes preserve earlier dates and pause proposals", () => {
  const s = {
    ...empty(),
    days: log(),
    plans: [{ start: shift(end, -30), burn: 2500 }],
  };
  s.expenditureSettings = setMode(null, end, 2100);
  expect(review(s, end).reason).toMatch(/Static/);
  expect(expenditure(s, end).at(-1)).toMatchObject({
    value: 2100,
    status: "Static",
  });
  const next = shift(end, 1);
  s.expenditureSettings = setMode(s.expenditureSettings, next, null);
  expect(fixedAt(s, end)).toBe(2100);
  expect(fixedAt(s, next)).toBeNull();
  expect(expenditure(s, next).at(-1).value).toBe(2400);
});
test("old backups and new settings validate", () => {
  const s = empty();
  delete s.expenditureSettings;
  expect(validate(s)).toEqual(s);
  s.expenditureSettings = setMode({ initial: 1900 }, end, 2300);
  expect(validate(JSON.parse(JSON.stringify(s)))).toEqual(s);
  s.expenditureSettings.initial = -1;
  expect(() => validate(s)).toThrow();
});
test("published baseline, age after 60 and weight history adjustments", () => {
  const p = { age: 30, height: 180, weight: 80, sex: "Male" };
  expect(restingEnergy(p)).toBeCloseTo(1740.726808, 5);
  expect(restingEnergy({ ...p, age: 64, sex: "Female" })).toBeCloseTo(
    1740.726808 - 213.8 - 30 * 1.96 - 4 * 4.9,
  );
  expect(restingEnergy({ ...p, progress: "Losing", prior: 90 })).toBeCloseTo(
    1740.726808 * 0.92,
  );
  expect(startBurn({ ...p, manual: 1900 })).toBe(1900);
});
test("lean mass alone does not select Cunningham", () => {
  const p = { age: 30, height: 180, weight: 70, sex: "Male", lean: 55 };
  expect(restingEnergy(p)).toBeCloseTo(1597.213708);
  expect(restingEnergy({ ...p, athlete: "Yes" })).toBeCloseTo(1691.99623);
  expect(restingEnergy({ ...p, equation: "Cunningham" })).toBe(1710);
  expect(() =>
    restingEnergy({ ...p, equation: "Cunningham", lean: null }),
  ).toThrow();
});
test("equal gain and loss produce mirrored changes", () => {
  const result = (sign) => {
    const days = log();
    range(shift(end, -1), 35).forEach(
      (d, i) => (days[d].weight += sign * i * 0.03),
    );
    return maintenanceHistory(days, end)[0].burn;
  };
  expect(result(1)).toBe(2169);
  expect(result(-1)).toBe(2631);
});

test("comparison includes held days, excludes seeds and never substitutes imported values", () => {
  const s = { days: log(), plans: [] };
  s.days[shift(end, -1)].status = "partial";
  s.days[shift(end, -1)].referenceBurn = 2200;
  s.days[end] = { items: [], referenceBurn: 2500 };
  const rows = expenditure(s, end);
  const { comparison } = require("../core/expenditure");
  expect(comparison(rows, s.days)).toEqual({
    count: 2,
    meanAbsolute: 150,
    latest: { date: end, pace: 2400, reference: 2500, held: true },
  });
  expect(
    comparison([{ date: end, value: 1900, status: "Manual" }], s.days),
  ).toBeNull();
});

test("resuming after a static week cannot instantly propose a change from paused logs", () => {
  const s = {
    ...empty(),
    days: log(),
    plans: [{ start: shift(end, -30), burn: 2400 }],
  };
  s.expenditureSettings = setMode(
    setMode(null, shift(end, -7), 2100),
    end,
    null,
  );
  expect(review(s, end)).toMatchObject({ logCount: 0, weightCount: 0 });
  expect(review(s, end).next).toBeUndefined();
});
test("a high manual starting estimate still follows the daily step limit", () => {
  const s = {
    ...empty(),
    days: log(6),
    expenditureSettings: { initial: 6000, modes: [] },
  };
  const latest = expenditure(s, end).at(-1);
  expect(latest.value).toBeGreaterThanOrEqual(5980);
  expect(latest.value).toBeLessThan(6000);
});
