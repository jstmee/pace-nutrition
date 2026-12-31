const { history, chartData, insights } = require("../core/weightInsights");
const { range, shift } = require("../core/dates");
const end = "2024-03-31";
const dates = range(end, 100);
const rows = history(
  Object.fromEntries(dates.map((d, i) => [d, { weight: 70 + i / 20 }])),
  end,
);
test("calendar windows start after the prior month cutoff and preserve daily summaries", () => {
  const daily = chartData(rows, "1M", "D");
  expect(daily.start).toBe("2024-03-01");
  expect(daily.points).toHaveLength(31);
  expect(chartData(rows.slice(0, -31), "1M", "D").points).toHaveLength(31);
  expect(chartData(rows.slice(0, -31), "1M", "D").end).toBe("2024-02-29");
  for (const grouping of ["W", "M"]) {
    const grouped = chartData(rows, "1M", grouping);
    expect(grouped.points.length).toBeLessThan(32);
    expect(grouped.average).toBe(daily.average);
    expect(grouped.difference).toBe(daily.difference);
  }
  expect(chartData(rows, "1W", "D").points).toHaveLength(7);
  expect(chartData(rows, "All", "D").start).toBe("2023-12-01");
  expect(chartData(rows, "1Y", "D").start).toBe("2023-04-01");
});
test("missing and stale data never produce a current rate or projection", () => {
  const blank = history({}, end);
  expect(chartData(blank, "All", "D").average).toBeNull();
  expect(insights(blank, null)).toEqual({
    current: null,
    weekly: null,
    energy: null,
    projection: null,
  });
  const sparse = history(
    { [shift(end, -8)]: { weight: 80 }, [shift(end, 1)]: { weight: 84 } },
    end,
  );
  expect(sparse.at(-1).value).toBeNull();
  expect(sparse.filter((x) => x.holding)).toHaveLength(6);
  expect(insights(sparse, null).weekly).toBeNull();
});
test("rate, energy and projection use different inputs", () => {
  const sample = dates.map((date, i) => ({
    date,
    value: 80 - i / 10,
    raw: 80 - i / 10,
  }));
  const result = insights(sample, { mode: "Gain", rate: 0.5 });
  expect(result.weekly).toBeCloseTo(-0.7);
  expect(result.energy).toBe(-770);
  expect(result.projection).toBeCloseTo(
    result.current * (1 + (0.005 * 30) / 7),
  );
  expect(insights(sample.slice(-10), null).weekly).toBeNull();
});
test("gaps have no fake measurements and carry lower confidence", () => {
  const curve = history(
    { [dates[80]]: { weight: 80 }, [end]: { weight: 81 } },
    end,
  );
  expect(curve.at(-10).raw).toBeUndefined();
  expect(curve.at(-10).quality).toBeLessThan(rows.at(-10).quality);
  expect(curve.at(-10).holding).toBe(false);
});
