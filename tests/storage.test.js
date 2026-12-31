// Run the adapter's SQL against an in-memory SQLite engine. Native device tests are still required.
jest.mock("expo-sqlite", () => {
  const { DatabaseSync } = require("node:sqlite");
  const db = new DatabaseSync(":memory:");
  return {
    db,
    openDatabaseSync: () => ({
      execSync: (sql) => db.exec(sql),
      getAllSync: (sql) => db.prepare(sql).all(),
      runSync: (sql, ...params) => db.prepare(sql).run(...params),
      withTransactionSync: (fn) => {
        db.exec("BEGIN");
        try {
          fn();
          db.exec("COMMIT");
        } catch (error) {
          db.exec("ROLLBACK");
          throw error;
        }
      },
    }),
  };
});
const { load, save } = require("../storage/db");
const { db } = require("expo-sqlite");
const { empty } = require("../core/data");
const { importWeights } = require("../core/importWeights");
const { useStore } = require("../storage/store");
test("Health Connect ranges persist exactly once and preserve manual readings", async () => {
  const store = useStore.getState;
  store().init();
  store().day("2025-01-01", { weight: 75, note: "manual" });
  const bridge = {
    status: async () => "ready",
    readWeightRange: jest.fn(),
  };
  const run = () => {
    bridge.readWeightRange
      .mockResolvedValueOnce(
        JSON.stringify([
          { date: "2025-01-02", time: 1735808400000, kg: 70 },
          { date: "2025-01-02", time: 1735808500000, kg: 71 },
        ]),
      )
      .mockResolvedValueOnce(
        JSON.stringify([{ date: "2025-01-01", time: 1735722000000, kg: 74 }]),
      )
      .mockResolvedValue("[]");
    return importWeights(bridge, store, () => true);
  };
  expect((await run()).message).toContain("1 added");
  store().init();
  expect((await run()).message).toContain("0 added");
  expect(load().days).toEqual({
    "2025-01-01": { weight: 75, note: "manual", items: [] },
    "2025-01-02": { weight: 71, healthTime: 1735808500000, items: [] },
  });
});
afterEach(() => db.exec("DELETE FROM records"));
test("SQL persistence, changes and removal across opens", () => {
  const initial = load();
  const state = {
    ...initial,
    lbs: true,
    days: { "2026-01-31": { items: [], weight: 81, note: "It's a test" } },
  };
  save(state, initial);
  expect(load()).toEqual(state);
  const next = {
    ...state,
    days: { ...state.days, "2026-02-01": { items: [], weight: 80 } },
  };
  save(next, state);
  expect(load()).toEqual(next);
  save(empty(), next);
  expect(load()).toEqual(empty());
});
test("failed multi-record writes roll back", () => {
  const prev = load();
  db.exec(
    "CREATE TRIGGER refuse BEFORE INSERT ON records WHEN NEW.id LIKE 'day:%' BEGIN SELECT RAISE(ABORT,'full'); END;",
  );
  expect(() =>
    save({ ...prev, lbs: true, days: { "2026-01-01": { items: [] } } }, prev),
  ).toThrow();
  expect(load()).toEqual(prev);
  db.exec("DROP TRIGGER refuse");
});

test("upgrading pre-settings SQLite records preserves logs and restores expenditure settings", () => {
  const prev = load();
  const original = {
    ...prev,
    days: { "2026-04-03": { items: [], weight: 80 } },
  };
  save(original, prev);
  expect(load().expenditureSettings).toBeNull();
  const settings = {
    initial: 1900,
    start: "2026-04-03",
    modes: [{ date: "2026-04-04", fixed: 2050 }],
  };
  save({ ...original, expenditureSettings: settings }, original);
  expect(load()).toEqual({ ...original, expenditureSettings: settings });
  save(original, load());
  expect(load()).toEqual(original);
});
