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
  day(date, update) {
    const { days } = get().data;
    get().change({
      days: { ...days, [date]: { items: [], ...days[date], ...update } },
    });
  },
}));
