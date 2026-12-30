const { mergeWeights, removeImports } = require("../core/health");
const { validate, empty } = require("../core/data");
const date = "2025-01-10";
const time = Date.parse(date + "T09:00Z");
const row = { date, time, kg: 80.15 };
const now = time + 86400000;
test("latest reading per date, preserve food state and skip duplicate writes", () => {
  const day = { items: [], status: "partial", note: "dinner" };
  const result = mergeWeights(
    { [date]: day },
    [row, { ...row, time: time - 1, kg: 81 }],
    now,
  );
  expect(result.added).toBe(1);
  expect(result.days[date]).toEqual({
    ...day,
    weight: row.kg,
    healthTime: time,
  });
  expect(mergeWeights(result.days, [row], now).days).toBe(result.days);
  expect(day.weight).toBeUndefined();
});
test("manual and legacy readings take priority", () => {
  for (const day of [{ weight: 75 }, { weight: 75, healthTime: null }]) {
    const result = mergeWeights({ [date]: day }, [row], now);
    expect(result.manual).toBe(1);
    expect(removeImports(result.days)[date]).toBe(day);
  }
});
test("never roll back to older data, accept corrected readings", () => {
  const { days } = mergeWeights({}, [row], now);
  expect(
    mergeWeights(days, [{ ...row, time: time - 1, kg: 70 }], now).days,
  ).toBe(days);
  expect(mergeWeights(days, [{ ...row, kg: 79 }], now).days[date].weight).toBe(
    79,
  );
});
test("invalid and future records do not affect coaching", () => {
  const bad = [
    null,
    { ...row, kg: NaN },
    { ...row, kg: 0 },
    { ...row, kg: 600 },
    { ...row, date: "2025-02-30" },
    { ...row, time: now + 1 },
  ];
  const result = mergeWeights({}, bad, now);
  expect(result.skipped).toBe(bad.length);
  expect(result.days).toEqual({});
});
test("backup preserves provenance and removal preserves notes", () => {
  const { days } = mergeWeights(
    { [date]: { items: [], note: "keep" } },
    [row],
    now,
  );
  const saved = validate(JSON.parse(JSON.stringify({ ...empty(), days })));
  const cleared = removeImports(saved.days);
  expect(cleared[date]).toMatchObject({
    note: "keep",
    weight: null,
    healthTime: null,
  });
  expect(() => validate({ ...empty(), days: cleared })).not.toThrow();
  expect(() =>
    validate({ ...empty(), days: { [date]: { items: [], healthTime: time } } }),
  ).toThrow();
});
