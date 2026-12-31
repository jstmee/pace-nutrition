const { trend } = require("../core/coach");
const { range, shift } = require("../core/dates");
const end = "2024-03-15";
const days = range(end, 41);
function logs(weights) {
  return Object.fromEntries(weights.map((weight, i) => [days[i], { weight }]));
}
test("interpolates across a leap day without inserting scale records", () => {
  const data = logs([72, ...Array(28).fill(undefined), 74]);
  const before = JSON.stringify(data);
  const curve = trend(data, days[29], 30);
  expect(curve[14].raw).toBeUndefined();
  expect(curve[14].value).toBeGreaterThan(72);
  expect(curve[14].value).toBeLessThan(curve[15].value);
  expect(curve[29].raw).toBe(74);
  expect(JSON.stringify(data)).toBe(before);
});
test("changing chart range keeps historical values consistent with the same cutoff", () => {
  const data = logs(days.map((_, i) => 70 + i / 20));
  const full = trend(data, end, 41);
  expect(trend(data, days[20], 7, end)).toEqual(full.slice(14, 21));
  expect(trend(data, end, 1)[0]).toEqual(full.at(-1));
  expect(trend(data, days[20], 1)[0].value).toBeLessThan(full[20].value);
});
test("a lone measurement expires and a long break restarts the trend", () => {
  const data = { [days[0]]: { weight: 81.23 }, [end]: { weight: 75 } };
  const curve = trend(data, end, 42);
  expect(curve[0].value).toBeNull();
  expect(curve[7].value).toBe(81.23);
  expect(curve[8].value).toBeNull();
  expect(curve.at(-1).value).toBe(75);
  expect(trend({}, end, 1)[0].value).toBeNull();
});
test("isolated spikes remain visible as scale readings", () => {
  const data = logs(Array(41).fill(70));
  data[end].weight = 90;
  expect(trend(data, end, 1)[0]).toEqual({ date: end, raw: 90, value: 70 });
  data[shift(end, -1)].weight = 90;
  expect(trend(data, end, 1)[0].value).toBeGreaterThan(70);
});
test("two measurements produce symmetric, rounded estimates", () => {
  const curve = trend(logs([70, 72]), days[1], 2);
  expect(curve.map((x) => x.value)).toEqual([70.99, 71.01]);
});
