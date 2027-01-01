const { empty, validate } = require("../core/data");
const { portion, intake } = require("../core/food");
const {
  history,
  searchFoods,
  usual,
  suggestions,
  energy,
  describe,
  cloneMeal,
  shopping,
  patterns,
  logPlate,
} = require("../core/mealTools");
const today = "2026-04-10";
const oats = {
  id: "1",
  name: "Oats",
  brand: "Farm",
  unit: "g",
  base: 100,
  values: { kcal: 400, protein: 12, fat: 8, carbs: 70 },
};
const milk = {
  ...oats,
  id: "2",
  name: "Milk",
  unit: "ml",
  serving: "cup",
  size: 250,
  values: { kcal: 60, protein: 4, fat: 3, carbs: 5 },
};
const eggs = { ...oats, id: "3", name: "Egg", unit: "egg", base: 1 };
const foods = [oats, milk, eggs];
const items = [
  { ...portion(oats, 50), time: "08:20" },
  { ...portion(milk, 1, "cup"), time: "08:35" },
];
const day = { items, status: "complete", weight: 81 };
const days = { "2026-04-09": day, [today]: day };
const journal = {
  planned: { [today]: items },
  meals: [{ id: "m", name: "Breakfast", items }],
  water: { [today]: 250 },
  goal: 2000,
  supplements: [{ id: "a", name: "Sample", label: "", taken: [today] }],
};
test("decimal, metric, count and named portions use the saved food basis", () => {
  const rows = describe(
    "0.05 kg oats, 250ml milk and 2 eggs\n1,5 cups milk; an egg",
    foods,
  );
  expect(rows.map((r) => r.item?.values.kcal)).toEqual([
    200, 150, 800, 225, 400,
  ]);
  expect(describe("milk", foods)[0].item.quantity).toBe(1);
});
test("ambiguous, unsupported or missing amounts cannot become guessed portions", () => {
  const both = [...foods, { ...oats, id: "4", brand: "Local" }];
  for (const line of [
    "1 oats",
    "2 cups oats",
    "0 g oats",
    "-2 g oats",
    "200 g oats",
    "1 banana",
    "g oats",
  ])
    expect(describe(line, both)[0].error).toBeTruthy();
  expect(describe("25g Local oats", both)[0].item.food.id).toBe("4");
});
test("protein density, exact matches and token search", () => {
  const stats = history(days, today);
  expect(searchFoods(foods, "", stats.usage, "Protein")[0]).toBe(milk);
  expect(searchFoods(foods, "farm oa", stats.usage, "Usual")).toEqual([oats]);
  expect(
    searchFoods(
      [{ ...oats, name: "Oats bar", favorite: true }, oats],
      "oats",
      stats.usage,
    )[0],
  ).toBe(oats);
  expect(energy({ protein: 10, carbs: "2,5", fat: 5 })).toBe(95);
});
test("usual portions update from current labels while saved meals keep snapshots", () => {
  const stats = history(days, today);
  const updated = { ...oats, values: { ...oats.values, kcal: 300 } };
  expect(usual(updated, stats.usage).values.kcal).toBe(150);
  const copy = cloneMeal(items, "12:30");
  expect(copy[0].values.kcal).toBe(200);
  expect(copy[0].id).not.toBe(items[0].id);
  expect(items[0].time).toBe("08:20");
});
test("co-occurrence requires repeated meals and fit uses remaining energy", () => {
  const stats = history(days, today);
  expect(
    suggestions(foods, stats, [items[0]], day, { kcal: 800 }).together[0].food
      .id,
  ).toBe("2");
  expect(
    suggestions(foods, stats, [], day, { kcal: 500 }).fits.map(
      (x) => x.food.id,
    ),
  ).toEqual(["2"]);
  expect(
    history({ [today]: { ...day, override: oats.values } }, today).usage.size,
  ).toBe(0);
});
test("the shopping window combines units and excludes the eighth day", () => {
  expect(
    shopping(
      {
        [today]: items,
        "2026-04-11": [portion(milk, 50)],
        "2026-04-17": items,
      },
      today,
    ).map((g) => g.quantity),
  ).toEqual([300, 50]);
});
test("logging a subset consumes only the matching planned row and reopens the day", () => {
  const state = validate({
    ...empty(),
    days: { [today]: { ...day, items: cloneMeal(items) } },
    journal,
  });
  const next = validate({ ...state, ...logPlate(state, today, [items[1]]) });
  expect(next.journal.planned[today]).toEqual([items[0]]);
  expect(next.days[today].weight).toBe(81);
  expect(next.days[today].status).toBe("partial");
  expect(intake(next.days[today]).kcal).toBe(500);
  expect(intake(state.days[today]).kcal).toBe(350);
  expect(logPlate(next, today, [items[0]]).journal.planned).toEqual({});
  expect(logPlate(next, "2026-04-11", [items[0]]).journal).toBeUndefined();
});
test("food insights only include completed itemized days", () => {
  const report = patterns(
    {
      ...days,
      "2026-04-08": { ...day, status: "partial" },
      "2026-04-06": { ...day, override: oats.values },
    },
    today,
  );
  expect(report.logged).toBe(2);
  expect(report.calories[0][1].kcal).toBe(400);
});
test("backup validation permits legacy data and rejects corrupt journal rows", () => {
  const old = empty();
  delete old.journal;
  expect(validate(old)).toEqual(old);
  expect(validate({ ...old, journal }).journal).toEqual(journal);
  for (const broken of [
    { goal: -1 },
    { water: { bad: 2 } },
    { planned: { [today]: [{}] } },
    { meals: [{}] },
    { supplements: [{ taken: [false] }] },
  ])
    expect(() =>
      validate({ ...old, journal: { ...journal, ...broken } }),
    ).toThrow();
});

test("day drafts respect existing meals, completed days, and the remaining budget", () => {
  const { draftDay } = require("../core/mealTools");
  const target = { kcal: 600, protein: 35 };
  const past = {
    ...days,
    [today]: { items: [{ ...items[0], time: "15:00" }] },
  };
  expect(draftDay(days, today, today, target)).toEqual([]);
  expect(draftDay(past, today, today, target)).toEqual(items);
  expect(draftDay(past, today, today, { ...target, kcal: 500 })).toEqual([]);
  expect(
    draftDay({ ...past, [today]: { items: [items[0]] } }, today, today, target),
  ).toEqual([]);
});
