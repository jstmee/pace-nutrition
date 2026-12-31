const nutrients = ["kcal", "protein", "fat", "carbs"];
const uid = () =>
  Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
const number = (value, min = 0, max = 100000) => {
  const s = String(value ?? "")
    .trim()
    .replace(",", ".");
  if (!/^(?:\d+\.?\d*|\.\d+)$/.test(s) || Number(s) < min || Number(s) > max)
    throw Error("Enter a number between " + min + " and " + max + ".");
  return Number(s);
};
const scale = (values, factor) =>
  Object.fromEntries(Object.entries(values).map(([k, v]) => [k, v * factor]));
function sum(rows) {
  const total = { kcal: 0, protein: 0, fat: 0, carbs: 0 };
  for (const row of rows)
    for (const [k, v] of Object.entries(row)) total[k] = (total[k] ?? 0) + v;
  return total;
}
function portion(food, quantity, unit = food.unit) {
  const amount = number(quantity, 0.001);
  const equivalent =
    unit === food.unit ? 1 : unit === food.serving ? food.size : 0;
  if (!equivalent) throw Error("Missing unit conversion");
  const values = scale(food.values, (amount * equivalent) / food.base);
  return {
    id: uid(),
    food: { ...food, ingredients: undefined },
    quantity: amount,
    unit,
    values,
  };
}
function intake(day = {}) {
  if (day.status === "fast") return sum([]);
  return day.override ?? sum((day.items || []).map((i) => i.values));
}
function complete(day) {
  return (
    day?.status === "fast" ||
    (day?.status === "complete" && intake(day).kcal > 0)
  );
}
// Preserve the logged serving snapshot even if the library entry has changed.
function repeatFoods(day) {
  if (!day?.items?.length || day.override || day.status === "fast") return [];
  return day.items.map((item) => ({ ...item, id: uid() }));
}
function plateTotal(day, plate) {
  return sum([
    sum((day?.items || []).map((i) => i.values)),
    ...plate.map((i) => i.values),
  ]);
}
function recipe(name, ingredients, servings, grams) {
  if (!ingredients.length) throw Error("Add an ingredient first.");
  const count = number(servings, 0.01);
  const weight = grams ? number(grams, 0.01) : null;
  return {
    id: uid(),
    name,
    brand: "Recipe",
    unit: weight ? "g" : "serving",
    base: weight || count,
    serving: weight ? "serving" : undefined,
    size: weight ? weight / count : undefined,
    values: sum(ingredients.map((i) => i.values)),
    ingredients,
  };
}
module.exports = {
  uid,
  number,
  nutrients,
  scale,
  sum,
  portion,
  intake,
  complete,
  recipe,
  repeatFoods,
  plateTotal,
};
