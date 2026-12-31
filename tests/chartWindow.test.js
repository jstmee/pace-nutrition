const { viewport, moveWindow } = require("../core/chartWindow");
const { chartData } = require("../core/weightInsights");
const { range } = require("../core/dates");
test("zoom stays anchored and scrolling stops at both ends", () => {
  const full = viewport(101);
  const zoom = moveWindow(101, full, 2, 0.2);
  expect(zoom).toEqual({ start: 10, count: 51 });
  expect(moveWindow(101, zoom, 1, 0, 0.5).start).toBe(0);
  expect(moveWindow(101, zoom, 1, 0, -2).start).toBe(50);
  expect(moveWindow(101, zoom, 0.5, 0.2)).toEqual(full);
  expect(moveWindow(101, zoom, 100).count).toBe(2);
  expect(moveWindow(1, viewport(1), 2)).toEqual(viewport(1));
});
test("recent presets can pan into older history and only summarize visible readings", () => {
  const rows = range("2025-03-01", 30).map((date, i) => ({
    date,
    value: 60 + i,
    raw: 70 + i,
    quality: 1,
    noise: 0,
  }));
  const recent = viewport(30, 7);
  expect(recent.start).toBe(23);
  const earlier = moveWindow(30, recent, 1, 0, 1);
  expect(earlier.start).toBe(17);
  const bounds = { start: rows[17].date, end: rows[23].date };
  for (const interval of ["D", "W", "M"]) {
    const model = chartData(rows, "1W", interval, true, bounds);
    expect(model.average).toBe(90);
    expect(model.difference).toBe(6);
    expect(model.points.at(-1).date).toBe(bounds.end);
  }
  expect(chartData(rows, "1W", "D", false, bounds).average).toBe(80);
});
