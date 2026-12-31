import { decision, undoAutomatic } from "../core/checkIn";
import { create } from "zustand";
import { load, save } from "./db";
import { validate } from "../core/data";
export const useStore = create((set, get) => ({
  data: null,
  error: null,
  init() {
    try {
      set({ data: load(), error: null });
    } catch (e) {
      set({ error: e.message });
    }
  },
  change(update) {
    const prev = get().data;
    const next = { ...prev, ...update };
    validate(next);
    save(next, prev);
    set({ data: next });
  },
  checkIn(today, accept, automatic = false, expected = null) {
    const current = get().data;
    const update = decision(current, today, accept, automatic);
    if (
      !update ||
      (expected != null && update.reviews.at(-1).evidence.next !== expected)
    ) {
      if (!automatic)
        throw Error("Your data changed. Review the updated proposal first.");
      return null;
    }
    get().change(update);
    return update.reviews.at(-1);
  },
  undoCheckIn(today) {
    const update = undoAutomatic(get().data, today);
    if (!update) throw Error("This check-in can no longer be undone.");
    get().change(update);
  },
  day(date, update) {
    const { days } = get().data;
    get().change({
      days: { ...days, [date]: { items: [], ...days[date], ...update } },
    });
  },
}));
