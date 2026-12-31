const { range, distance } = require("./dates");

// Daily grid, weights in kg. Penalize both speed and changes in speed.
// The symmetric system W + speed D1' D1 + bend D2' D2 has only five bands.
const speed = 40,
  bend = 10000;
function smooth(values, weights) {
  const n = values.length;
  const diagonal = weights.slice();
  const upper = new Float64Array(n);
  const rhs = values.map((x, i) => x * weights[i]);
  for (let i = 0; i < n - 1; i++) {
    diagonal[i] += speed;
    diagonal[i + 1] += speed;
    upper[i] -= speed;
  }
  for (let i = 0; i < n - 2; i++) {
    diagonal[i] += bend;
    diagonal[i + 1] += 4 * bend;
    diagonal[i + 2] += bend;
    upper[i] -= 2 * bend;
    upper[i + 1] -= 2 * bend;
  }
  // Eliminate only the two adjacent bands for linear time and memory.
  for (let i = 0; i < n - 1; i++) {
    const a = upper[i] / diagonal[i];
    diagonal[i + 1] -= a * upper[i];
    rhs[i + 1] -= a * rhs[i];
    if (i < n - 2) {
      const b = bend / diagonal[i];
      diagonal[i + 2] -= b * bend;
      rhs[i + 2] -= b * rhs[i];
      upper[i + 1] -= a * bend;
    }
  }
  for (let i = n - 1; i >= 0; i--) {
    if (i < n - 1) rhs[i] -= upper[i] * rhs[i + 1];
    if (i < n - 2) rhs[i] -= bend * rhs[i + 2];
    rhs[i] /= diagonal[i];
  }
  return rhs;
}

// Guard against an isolated extreme entry even at the current endpoint.
function cleaned({ day, kg }, index, points) {
  const neighbors = points
    .slice(Math.max(0, index - 7), index + 8)
    .filter((p) => p.day !== day && Math.abs(p.day - day) <= 7)
    .map((p) => p.kg);
  if (neighbors.length < 5) return kg;
  neighbors.sort((a, b) => a - b);
  const center = neighbors[Math.floor(neighbors.length / 2)];
  return neighbors.every((x) => Math.abs(x - kg) > Math.max(4, center * 0.06))
    ? center
    : kg;
}

function estimate(points) {
  const start = points[0].day;
  const n = points.at(-1).day - start + 1;
  if (n === 1) return [points[0].kg];
  const values = new Float64Array(n),
    confidence = new Float64Array(n);
  const kg = points.map(cleaned);
  // Interpolated days carry progressively less weight away from a reading.
  function interpolate(samples, write) {
    for (let i = 1; i < points.length; i++) {
      const left = points[i - 1].day - start,
        right = points[i].day - start;
      for (let j = left + (i === 1 ? 0 : 1); j <= right; j++) {
        const fraction = (j - left) / (right - left);
        write(
          j,
          samples[i - 1] + fraction * (samples[i] - samples[i - 1]),
          Math.min(j - left, right - j),
        );
      }
    }
  }
  interpolate(kg, (j, x, gap) => {
    values[j] = x;
    confidence[j] = Math.exp(-gap / 2.5);
  });
  const initial = smooth(values, confidence);
  // One Huber reweighting step with a 1 kg residual threshold.
  const reliability = points.map(
    ({ day }, i) => 1 / Math.max(1, Math.abs(kg[i] - initial[day - start])),
  );
  interpolate(reliability, (j, r) => {
    confidence[j] *= r;
  });
  return smooth(values, confidence);
}

// History supplies today's cutoff even when viewing an older page.
function trend(days, end, length = 30, asOf = end) {
  const rows = range(end, length).map((date) => ({
    date,
    raw: date <= asOf ? days[date]?.weight : undefined,
    value: null,
  }));
  if (!rows.length) return rows;
  const cutoff = distance(rows[0].date, asOf);
  const groups = [];
  for (const date of Object.keys(days).sort()) {
    const kg = days[date]?.weight;
    if (date > asOf || !Number.isFinite(kg) || kg <= 0) continue;
    const day = distance(rows[0].date, date);
    if (!Number.isFinite(day)) continue;
    if (!groups.length || day - groups.at(-1).at(-1).day > 35) groups.push([]);
    groups.at(-1).push({ day, kg });
  }
  for (const group of groups) {
    const start = group[0].day;
    // Expire a current estimate after six days without new data.
    const last = Math.min(group.at(-1).day + 6, rows.length - 1, cutoff);
    if (last < 0 || start >= rows.length) continue;
    const curve = estimate(group);
    for (let i = Math.max(0, start); i <= last; i++) {
      rows[i].value =
        Math.round(100 * curve[Math.min(i - start, curve.length - 1)]) / 100;
    }
  }
  return rows;
}
// Smooth departures from a robust straight line. Applying the speed penalty
// directly to a seven-day series would flatten even a steady linear gain.
function smoothedRate(points, baseline) {
  const samples = points.map(({ date, raw }) => {
    const day = distance(points[0].date, date);
    return { day, kg: raw - (baseline * day) / 7 };
  });
  const residual = estimate(samples);
  const correction =
    ((residual.at(-1) - residual[0]) * 7) / (residual.length - 1);
  return baseline + (Math.abs(correction) < 1e-8 ? 0 : correction);
}
module.exports = { trend, smoothedRate };
