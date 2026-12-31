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
  expect(insights(sample.slice(-2), null).weekly).toBeNull();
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

test("scale history includes older measurements without held or interpolated days", () => {
  const days = {
    "2021-01-10": { weight: 60 },
    "2024-03-28": { weight: 70 },
    "2024-03-30": { weight: 72 },
    "2024-04-01": { weight: 98 },
  };
  const full = history(days, end);
  const all = chartData(full, "All", "D", true);
  expect(all.points.map((x) => x.value)).toEqual([60, 70, 72]);
  expect(all.average).toBeCloseTo(202 / 3);
  expect(all.difference).toBe(12);
  expect(all.points.at(-1).trend).toBe(full.at(-2).value);
  const week = chartData(full, "1W", "D", true);
  expect(week.points.map((p) => p.date)).toEqual(["2024-03-28", "2024-03-30"]);
  expect(week.average).toBe(71);
  expect(week.difference).toBe(2);
  for (const interval of ["W", "M"]) {
    const grouped = chartData(full, "All", interval, true);
    expect(grouped.points.map((p) => p.value)).toEqual([60, 71]);
    expect(grouped.average).toBe(all.average);
  }
});
test("scale charts leave absent data empty and show one valid weight without a change", () => {
  const empty = chartData(history({}, end), "All", "D", true);
  expect(empty.points).toEqual([]);
  expect(empty.average).toBeNull();
  const lone = chartData(
    history({ [end]: { weight: 72.35 } }, end),
    "All",
    "D",
    true,
  );
  expect(lone.average).toBe(72.35);
  expect(lone.difference).toBeNull();
});

test("long gaps in sparse manual and synced history stay connected at every zoom", () => {
  const days = {
    [dates[0]]: { weight: 72 },
    [dates[42]]: { weight: 68, healthTime: 123 },
    [dates[92]]: { weight: 70 },
  };
  const full = history(days, end);
  const before = JSON.stringify(full);
  const daily = chartData(full, "All", "D");
  expect(daily.points).toHaveLength(99);
  expect(daily.points[21]).toMatchObject({
    value: 70,
    raw: null,
    quality: 0,
    interpolated: true,
    holding: false,
  });
  expect(daily.points[67].value).toBeCloseTo(69);
  expect(daily.points.filter((p) => p.holding)).toHaveLength(6);
  expect(daily.points.at(-1).date).toBe(dates[98]);
  const zoom = chartData(full, "All", "D", false, {
    start: dates[14],
    end: dates[28],
  });
  expect(zoom.points).toEqual(daily.points.slice(14, 29));
  for (const interval of ["D", "W", "M"]) {
    const model = chartData(full, "All", interval);
    expect(model.average).toBeCloseTo(daily.average);
    model.points
      .slice(1)
      .forEach((p, i) => expect(p.first).toBe(shift(model.points[i].date, 1)));
  }
  expect(chartData(full, "All", "D", true).points.map((p) => p.value)).toEqual([
    72, 68, 70,
  ]);
  expect(JSON.stringify(full)).toBe(before);
  expect(insights(full, null).current).toBeNull();
});
