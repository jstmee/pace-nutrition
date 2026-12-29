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
