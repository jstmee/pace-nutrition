// Integer positions represent calendar days (or sample indices for small charts).
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
function viewport(total, initial = total) {
  const count = clamp(initial, 1, Math.max(1, total));
  return { start: Math.max(0, total - count), count };
}
function moveWindow(total, base, factor = 1, anchor = 0.5, drag = 0) {
  if (
    total < 2 ||
    ![factor, anchor, drag].every(Number.isFinite) ||
    factor <= 0
  )
    return base;
  const count = clamp(1 + Math.round((base.count - 1) / factor), 2, total);
  const start =
    base.start +
    clamp(anchor, 0, 1) * (base.count - count) -
    drag * (count - 1);
  return { start: clamp(Math.round(start), 0, total - count), count };
}
module.exports = { viewport, moveWindow };
