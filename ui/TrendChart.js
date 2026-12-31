import React, { useState, useMemo } from "react";
import { View, Pressable, useWindowDimensions } from "react-native";
import Svg, {
  Line,
  Path,
  Rect,
  Circle,
  Text as Label,
  Defs,
  LinearGradient,
  Stop,
} from "react-native-svg";
import ChevronDown from "lucide-react-native/icons/chevron-down";
import { T, Row, Tap, Fill, C, Seg, pill, panel } from "./kit";
import { shift, distance, label } from "../core/dates";
import { ChartTouch, ZoomControls, useChartWindow } from "./ChartZoom";
import { chartData, windowStart } from "../core/weightInsights";

const { purple, card, muted: dim, field: dark } = C;
const low = "#665793";
export const mass = (kg, lbs) => kg * (lbs ? 2.20462262 : 1);
export const num = (n, sign = false) =>
  n == null
    ? "--"
    : (sign && n >= 0.05 ? "+" : "") + (Math.abs(n) < 0.05 ? 0 : n).toFixed(1);
const center = { justifyContent: "center", alignItems: "center" };
const weightKeys = [
  "Noise Range",
  "Trend Weight",
  "Holding",
  "Scale Weight",
  "Data Quality",
];
function Key({ index, on, toggle, energy }) {
  const keys = energy ? ["Flux Range", "Expenditure", "Holding"] : weightKeys;
  const purple = energy ? C.red : C.purple;
  const low = energy ? "#b96147" : "#665793";
  return (
    <Tap label={keys[index]} onPress={toggle} style={{ opacity: on ? 1 : 0.4 }}>
      <Row gap={5}>
        <Svg width={index === 4 ? 78 : 17} height={16}>
          {index === 0 && <Path d="M0 14L5 2L10 11L14 5L17 14Z" fill={low} />}
          {index === 1 && (
            <>
              <Line
                x1={0}
                x2={17}
                y1={8}
                y2={8}
                stroke={purple}
                strokeWidth={2}
              />
              <Circle
                cx={8.5}
                cy={8}
                r={3.5}
                stroke={purple}
                strokeWidth={2}
                fill={card}
              />
            </>
          )}
          {index === 2 && (
            <Rect
              x={5}
              y={4}
              width={7}
              height={7}
              stroke={low}
              strokeWidth={2}
              fill="none"
            />
          )}
          {index === 3 && <Circle cx={8} cy={8} r={4.5} fill={C.green} />}
          {index === 4 && (
            <>
              <Defs>
                <LinearGradient id="quality">
                  <Stop offset="0" stopColor={purple} />
                  <Stop offset="1" stopColor={low} />
                </LinearGradient>
              </Defs>
              <Rect
                x={0}
                y={6}
                width={78}
                height={3}
                rx={1.5}
                fill="url(#quality)"
              />
            </>
          )}
        </Svg>
        <T size={13} style={{ fontWeight: "500" }}>
          {keys[index]}
        </T>
      </Row>
    </Tap>
  );
}
function scale(min, max) {
  const target = Math.max(0.1, (max - min) / 3);
  const power = 10 ** Math.floor(Math.log10(target));
  const step = [1, 2, 2.5, 5, 10]
    .map((x) => x * power)
    .find((x) => x >= target);
  let bottom = Math.floor(min / step) * step,
    top = Math.ceil(max / step) * step;
  if (top - bottom < 2.5 * step) {
    bottom -= step;
    top += step;
  }
  return { bottom, top, step };
}
function Plot({
  energy,
  scaleOnly,
  model,
  lbs,
  active,
  wide,
  selected,
  setSelected,
}) {
  const { width, height } = useWindowDimensions();
  const w = Math.min(width, 560),
    right = w - (energy ? 49 : 38),
    h = Math.max(190, Math.min(380, height * 0.355)),
    span = Math.max(1, distance(model.start, model.end));
  const x = (date) => (right * distance(model.start, date)) / span;
  const points = model.points;
  const ink = energy ? C.red : scaleOnly ? C.green : purple;
  const low = energy ? "#ba624b" : "#665793";
  if (!points.length)
    return (
      <View style={{ ...center, height: h + 46 }}>
        <T color={dim}>
          {energy ? "No estimates in this range" : "No weights in this range"}
        </T>
      </View>
    );
  let min = Infinity,
    max = -Infinity;
  for (const p of points) {
    const spread = active[0] ? p.noise : 0;
    min = Math.min(
      min,
      p.value - spread,
      active[3] && p.raw != null ? p.raw : Infinity,
    );
    max = Math.max(
      max,
      p.value + spread,
      active[3] && p.raw != null ? p.raw : -Infinity,
    );
  }
  const pad = energy
    ? wide
      ? Math.max(100, (max - min) * 0.4)
      : 5
    : wide
      ? Math.max(1, (max - min) * 0.4)
      : 0.04;
  const { bottom, top, step } = scale(
    mass(min - pad, lbs),
    mass(max + pad, lbs),
  );
  const y = (kg) => 10 + (h * (top - mass(kg, lbs))) / (top - bottom);
  const count = span === 6 ? 7 : Math.min(7, span);
  const lines = [],
    dots = [],
    holds = [],
    bands = [];
  let band = [];
  function flush() {
    if (active[0] && band.length > 1)
      bands.push(
        "M" +
          band.map((p) => x(p.date) + "," + y(p.value + p.noise)).join("L") +
          "L" +
          band
            .reverse()
            .map((p) => x(p.date) + "," + y(p.value - p.noise))
            .join("L") +
          "Z",
      );
    band = [];
  }
  let last;
  points.forEach((p, i) => {
    const a = x(p.date),
      b = y(p.value);
    // Scale points are actual observations, spaced by calendar date.
    // Connect them across missed days without generating extra data.
    if (scaleOnly) {
      if (points.length > 1)
        lines[4] = (lines[4] || "") + (i ? "L" : "M") + a + "," + b;
    } else {
      if (last && distance(last.date, p.first) > 1) flush();
      if (band.length) {
        const quality = energy
          ? active[2] && p.holding
            ? 0
            : 4
          : active[4]
            ? Math.round(p.quality * 4)
            : 4;
        lines[quality] =
          (lines[quality] || "") +
          "M" +
          x(last.date) +
          "," +
          y(last.value) +
          "L" +
          a +
          "," +
          b;
      }
      band.push(p);
    }
    if (active[3] && p.raw != null) {
      const r = points.length > 180 ? 0.85 : points.length > 50 ? 1.6 : 3;
      dots.push(
        "M" +
          (a - r) +
          "," +
          y(p.raw) +
          "a" +
          r +
          "," +
          r +
          " 0 1,0 " +
          2 * r +
          ",0a" +
          r +
          "," +
          r +
          " 0 1,0 " +
          -2 * r +
          ",0",
      );
    }
    if (p.holding && (!energy || points.length <= 31 || !last?.holding))
      holds.push("M" + (a - 3) + "," + (b - 3) + "h6v6h-6Z");
    last = p;
  });
  flush();
  function pick(e) {
    const pos = e.nativeEvent.locationX;
    const next = points.reduce((best, p) =>
      Math.abs(x(p.date) - pos) < Math.abs(x(best.date) - pos) ? p : best,
    );
    setSelected(next === selected ? null : next);
  }
  return (
    <Pressable
      accessibilityLabel={
        energy ? "Inspect expenditure chart" : "Inspect weight chart"
      }
      onPress={pick}
    >
      <View pointerEvents="none">
        <Svg width={w} height={h + 46}>
          {Array.from(
            { length: 1 + Math.round((top - bottom) / step) },
            (_, i) => {
              const v = bottom + i * step,
                b = 10 + (h * (top - v)) / (top - bottom);
              return (
                <React.Fragment key={i}>
                  <Line
                    x1={0}
                    x2={right}
                    y1={b}
                    y2={b}
                    stroke={C.border}
                    strokeWidth={0.6}
                    strokeDasharray={i ? "4 2" : undefined}
                  />
                  <Label
                    x={right + 6}
                    y={b + 5}
                    fontSize={13}
                    fill={C.secondary}
                  >
                    {String(+v.toFixed(2))}
                  </Label>
                </React.Fragment>
              );
            },
          )}
          {Array.from({ length: count }, (_, i) => {
            const date = shift(
                model.start,
                span === 6 ? i : Math.round((i * span) / count),
              ),
              a = x(date);
            const text =
              span > 150
                ? new Date(date + "T12:00:00").toLocaleString("en-GB", {
                    month: "short",
                  })
                : span > 31
                  ? label(date)
                  : String(+date.slice(-2));
            return (
              <React.Fragment key={date}>
                <Line x1={a} x2={a} y1={h + 10} y2={h + 15} stroke={C.border} />
                <Label
                  x={i ? a : 2}
                  y={h + 33}
                  textAnchor={i ? "middle" : "start"}
                  fontSize={span > 31 && span <= 150 ? 11 : 13}
                  fill={C.secondary}
                >
                  {text}
                </Label>
              </React.Fragment>
            );
          })}
          {active[0] && bands.length > 0 && (
            <Path d={bands.join("")} fill={low} opacity={0.29} />
          )}
          {active[3] && dots.length > 0 && (
            <Path
              d={dots.join("")}
              fill={C.green}
              opacity={scaleOnly ? 1 : points.length > 180 ? 0.42 : 1}
            />
          )}
          {active[1] &&
            lines.map((d, i) => (
              <Path
                key={i}
                d={d}
                stroke={ink}
                opacity={0.58 + i * 0.105}
                strokeWidth={scaleOnly ? 1.5 : 2.2}
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="none"
              />
            ))}
          {active[1] &&
            points.map(
              (p, i) =>
                ((!p.interpolated && points.length <= 31) ||
                  (!scaleOnly &&
                    (!i || distance(points[i - 1].date, p.first) > 1) &&
                    (!points[i + 1] ||
                      distance(p.date, points[i + 1].first) > 1))) && (
                  <Circle
                    key={p.date}
                    cx={x(p.date)}
                    cy={y(p.value)}
                    r={3}
                    fill={card}
                    stroke={ink}
                    strokeWidth={1.7}
                  />
                ),
            )}
          {active[2] && !!holds.length && (
            <Path d={holds.join("")} fill={card} stroke={low} strokeWidth={2} />
          )}
          {selected && (
            <>
              <Line
                x1={x(selected.date)}
                x2={x(selected.date)}
                y1={10}
                y2={h + 10}
                stroke={C.muted}
              />
              <Circle
                cx={x(selected.date)}
                cy={y(selected.value)}
                r={4}
                fill={ink}
              />
            </>
          )}
        </Svg>
      </View>
    </Pressable>
  );
}
export function TrendChart({ rows, lbs, scaleOnly = false, energy = false }) {
  const [period, setPeriod] = useState("All"),
    [interval, setInterval] = useState("D"),
    [menu, setMenu] = useState(false),
    [wide, setWide] = useState(false),
    [active, toggle] = useState(
      scaleOnly
        ? [false, true, false, true, false]
        : energy
          ? [true, true, true, false, false]
          : weightKeys.map(() => true),
    ),
    [date, select] = useState(null);
  const end = rows.at(-1).date;
  const first = energy
    ? (rows.find((r) => r.value != null)?.date ?? end)
    : (rows.find((r) => r.raw != null)?.date ?? end);
  const start =
    energy && period === "All" ? first : windowStart(end, period, first);
  const earliest = energy ? first : windowStart(end, "All", first);
  const origin = earliest < start ? earliest : start;
  const zoom = useChartWindow(
    distance(origin, end) + 1,
    distance(start, end) + 1,
    period + interval,
    () => select(null),
  );
  const model = useMemo(() => {
    const left = shift(origin, zoom.start);
    return chartData(
      rows,
      period,
      interval,
      scaleOnly,
      {
        start: left,
        end: shift(left, zoom.count - 1),
      },
      energy,
    );
  }, [
    rows,
    period,
    interval,
    scaleOnly,
    energy,
    origin,
    zoom.start,
    zoom.count,
  ]);
  const selected = model.points.find((p) => p.date === date);
  const unit = energy ? "kcal" : lbs ? "lb" : "kg";
  function stat(title, value, sign) {
    return (
      <Fill>
        <T color={dim}>{title}</T>
        <T
          size={28}
          adjustsFontSizeToFit
          numberOfLines={1}
          style={{ marginTop: 5, fontWeight: "500" }}
        >
          {energy && value != null
            ? (sign && Math.round(value) > 0 ? "+" : "") + Math.round(value)
            : num(value == null ? null : mass(value, lbs), sign)}
          <T color={C.secondary}> {unit}</T>
        </T>
      </Fill>
    );
  }
  return (
    <>
      <View style={{ backgroundColor: card, paddingBottom: 16 }}>
        <View style={{ padding: 16, paddingBottom: 6 }}>
          <Row>
            {stat(
              selected
                ? energy
                  ? selected.status
                  : scaleOnly
                    ? interval === "D"
                      ? "Scale Weight"
                      : "Scale average"
                    : selected.interpolated
                      ? "Interpolated"
                      : "Trend Weight"
                : "Average",
              selected ? selected.value : model.average,
            )}
            {stat(
              selected && !energy
                ? scaleOnly
                  ? "Trend Weight"
                  : "Scale Weight"
                : "Difference",
              selected && !energy
                ? scaleOnly
                  ? selected.trend
                  : selected.raw
                : model.difference,
              !selected || energy,
            )}
            <Tap
              label="Toggle chart scale"
              onPress={() => setWide(!wide)}
              style={{
                ...pill,
                width: 48,
                height: 48,
                backgroundColor: wide ? C.green : dark,
              }}
            >
              <Svg width={20} height={20}>
                <Path
                  d="M3 2H17M3 18H17M10 5V15M7 8L10 5L13 8M7 12L10 15L13 12"
                  fill="none"
                  stroke={wide ? C.bg : C.white}
                  strokeWidth={1.8}
                />
              </Svg>
            </Tap>
          </Row>
          <T size={16} color={C.secondary} style={{ marginTop: 4 }}>
            {selected
              ? (selected.first !== selected.date
                  ? label(selected.first, true) + " – "
                  : "") + label(selected.date, true)
              : label(model.start, true) + " – " + label(model.end, true)}
          </T>
        </View>
        <ChartTouch zoom={zoom} inset={energy ? 49 : 38}>
          <Plot
            {...{ model, active, lbs, wide, selected, scaleOnly, energy }}
            setSelected={(p) => select(p?.date)}
          />
        </ChartTouch>
        <View style={{ marginHorizontal: 16 }}>
          <ZoomControls zoom={zoom} />
        </View>
        <Row style={{ marginHorizontal: 16, marginTop: 13 }}>
          <Seg
            style={{ flex: 1 }}
            options={["1W", "1M", "3M", "6M", "1Y", "All"]}
            value={period}
            set={(p) => {
              if (p === period) zoom.reset();
              setPeriod(p);
              select(null);
              setMenu(false);
            }}
          />
          <Tap
            label="Chart interval"
            onPress={() => setMenu(!menu)}
            style={{ ...pill, width: 66 }}
          >
            <Row>
              <T>{interval}</T>
              <ChevronDown color={C.white} size={18} />
            </Row>
          </Tap>
        </Row>
        {menu && (
          <Row style={{ marginHorizontal: 16, marginTop: 10 }}>
            {["Daily", "Weekly", "Monthly"].map((name) => (
              <Tap
                key={name}
                style={{ ...pill, flex: 1 }}
                onPress={() => {
                  setInterval(name[0]);
                  select(null);
                  setMenu(false);
                }}
              >
                <T>{name}</T>
              </Tap>
            ))}
          </Row>
        )}
      </View>
      {scaleOnly ? (
        <Row style={{ paddingHorizontal: 16, marginTop: 16 }}>
          <T color={C.green}>
            ●{" "}
            {interval === "D"
              ? "Scale Weight"
              : interval === "W"
                ? "Weekly average"
                : "Monthly average"}
          </T>
          <Fill />
          <T color={dim} size={13}>
            Tap chart for details
          </T>
        </Row>
      ) : (
        <View
          style={{
            margin: 16,
            paddingVertical: 19,
            paddingHorizontal: 6,
            gap: 16,
            borderRadius: panel.borderRadius,
            backgroundColor: card,
          }}
        >
          {(energy
            ? rows.at(-1).status === "Imported"
              ? [[1]]
              : [[0, 1, 2]]
            : [
                [0, 1, 2],
                [3, 4],
              ]
          ).map((indices) => (
            <Row
              key={indices[0]}
              gap={3}
              style={{ justifyContent: "space-around", flexWrap: "wrap" }}
            >
              {indices.map((i) => (
                <Key
                  key={i}
                  energy={energy}
                  index={i}
                  on={active[i]}
                  toggle={() =>
                    toggle(active.map((v, j) => (i === j ? !v : v)))
                  }
                />
              ))}
            </Row>
          ))}
        </View>
      )}
    </>
  );
}
