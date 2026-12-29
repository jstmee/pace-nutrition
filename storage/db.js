import { openDatabaseSync } from "expo-sqlite";
import { empty, validate } from "../core/data";
let db;
export function load() {
  db = openDatabaseSync("pace.db");
  db.execSync(
    "PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS records (id TEXT PRIMARY KEY, data TEXT NOT NULL)",
  );
  const state = empty();
  for (const { id, data } of db.getAllSync("SELECT id,data FROM records")) {
    if (id.startsWith("day:")) state.days[id.slice(4)] = JSON.parse(data);
    else state[id] = JSON.parse(data);
  }
  return validate(state);
}
export function save(state, prev) {
  // Only rewrite changed days. A failed transaction leaves the prior view intact.
  db.withTransactionSync(() => {
    const write = (id, value) =>
      db.runSync(
        "INSERT OR REPLACE INTO records(id,data) VALUES (?,?)",
        id,
        JSON.stringify(value),
      );
    for (const key of Object.keys(empty()))
      if (key !== "days" && state[key] !== prev[key]) write(key, state[key]);
    if (state.days !== prev.days) {
      for (const [date, day] of Object.entries(state.days))
        if (day !== prev.days[date]) write("day:" + date, day);
      for (const date of Object.keys(prev.days))
        if (!state.days[date])
          db.runSync("DELETE FROM records WHERE id=?", "day:" + date);
    }
  });
}
