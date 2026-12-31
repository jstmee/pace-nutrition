const { sampleExport } = require("./sampleExport");
const { parseExport, preview } = require("../core/migration");
const { empty, validate } = require("../core/data");
const { complete, intake } = require("../core/food");
const { maintenanceHistory, analyze, review } = require("../core/coach");
const { range, shift } = require("../core/dates");
const today = "2025-05-23";
const source = parseExport(sampleExport(), today);
test("import distinguishes complete, partial, unspecified, and absent calories", () => {
  const state = empty();
  const { update, stats } = preview(state, source, {}, today);
  expect(stats).toMatchObject({
    complete: 1,
    partial: 2,
    unmarked: 1,
    weights: 2,
    foods: 1,
    notes: 1,
  });
  expect(source.blank).toBe(1);
  expect(source.skippedFoods).toBe(1);
  expect(state.days).toEqual({});
  const days = update.days;
  expect(intake(days["2025-05-17"])).toEqual({
    kcal: 2100,
    fat: 70,
    protein: 130,
    carbs: 230,
    "Sodium mg": 1200,
  });
  expect(days["2025-05-17"]).toMatchObject({
    weight: 77.2,
    referenceBurn: 2500,
    referenceTrend: 77.12,
    note: "Example",
  });
  expect(complete(days["2025-05-18"])).toBe(false);
  expect(days["2025-05-20"]?.status).toBeUndefined();
  expect(days["2025-05-21"]).toBeUndefined();
  const again = preview(validate({ ...state, ...update }), source, {}, today);
  expect(again.stats.changes).toBe(0);
  const confirmed = preview(state, source, { confirmUnmarked: true }, today);
  expect(confirmed.stats.complete).toBe(2);
  expect(confirmed.update.days["2025-05-18"].status).toBe("partial");
});
test("existing weights, notes and fasts survive by default and replacement is selective", () => {
  const s = empty();
  s.days["2025-05-17"] = {
    items: [],
    weight: 74,
    healthTime: 123,
    note: "Keep",
    status: "fast",
  };
  expect(preview(s, source, {}, today).update.days["2025-05-17"]).toMatchObject(
    s.days["2025-05-17"],
  );
  const { update } = preview(
    s,
    source,
    { replace: true, notes: false, foods: false, references: false },
    today,
  );
  expect(update.days["2025-05-17"]).toEqual({
    items: [],
    weight: 77.2,
    healthTime: null,
    weightSource: "MacroFactor",
    note: "Keep",
    status: "fast",
  });
  expect(update.foods).toHaveLength(0);
});
test("ignore future rows, keep today incomplete, and reject non-Excel input", () => {
  const date = "2025-05-17";
  const p = preview(empty(), parseExport(sampleExport(), date), {}, date);
  expect(Object.keys(p.update.days)).toEqual([date]);
  expect(p.update.days[date].status).toBe("partial");
  expect(() => parseExport(new Uint8Array([0, 1, 2]), date)).toThrow();
});
test("partial and missing days cannot move maintenance or trigger a new review", () => {
  const end = shift(today, -1);
  const days = Object.fromEntries(
    range(end, 21).map((d) => [
      d,
      { status: "complete", weight: 80, override: { kcal: 2400 } },
    ]),
  );
  const partial = {
    status: "partial",
    weight: 130,
    override: { kcal: 9500 },
    referenceBurn: 3000,
  };
  days[shift(end, -4)] = partial;
  delete days[shift(end, -3)];
  expect(analyze(days, end).burn).toBe(2400);
  days[today] = partial;
  const next = shift(today, 1);
  expect(maintenanceHistory(days, next)[0]).toMatchObject({
    burn: 2400,
    asOf: end,
    held: true,
  });
  expect(maintenanceHistory(days, shift(today, 80))[0]).toMatchObject({
    burn: 2400,
    asOf: end,
    held: true,
  });
  expect(
    review({ days, plans: [{ start: shift(today, -30) }], reviews: [] }, next)
      .next,
  ).toBeUndefined();
  expect(maintenanceHistory({}, today)[0].burn).toBeUndefined();
});
