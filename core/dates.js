// Store local calendar dates. Use UTC only for arithmetic across daylight saving changes.
const pad = (n) => String(n).padStart(2, "0");
const today = (date = new Date()) =>
  [date.getFullYear(), pad(date.getMonth() + 1), pad(date.getDate())].join("-");
const now = () => {
  const d = new Date();
  return pad(d.getHours()) + ":" + pad(d.getMinutes());
};
const shift = (day, n) =>
  new Date(Date.parse(day) + n * 86400000).toISOString().slice(0, 10);
const distance = (a, b) =>
  Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
const weekday = (d) => (new Date(d).getUTCDay() + 6) % 7;
const week = (day) =>
  Array.from({ length: 7 }, (_, i) => shift(day, i - weekday(day)));
const range = (day, n) =>
  Array.from({ length: n }, (_, i) => shift(day, 1 - n + i));
const label = (day, year = false) =>
  new Date(day + "T12:00:00").toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    ...(year ? { year: "numeric" } : {}),
  });
const validDay = (d) =>
  typeof d === "string" &&
  /^\d{4}-\d\d-\d\d$/.test(d) &&
  Number.isFinite(Date.parse(d)) &&
  shift(d, 0) === d;
module.exports = {
  today,
  now,
  shift,
  distance,
  weekday,
  week,
  range,
  label,
  validDay,
};
