import React, { useMemo } from "react";
import { View, FlatList } from "react-native";
import Svg, { Path } from "react-native-svg";
import TrendingUp from "lucide-react-native/icons/trending-up";
import TrendingDown from "lucide-react-native/icons/trending-down";
import ArrowRight from "lucide-react-native/icons/arrow-right";
import GraduationCap from "lucide-react-native/icons/graduation-cap";
import {
  T,
  Row,
  Fill,
  Tap,
  CardTitle,
  useApp,
  C,
  Header,
  H,
  panel,
  Menu,
} from "./kit";
import { ZoomSeries } from "./ChartZoom";
import { TrendChart, mass, num } from "./TrendChart";
import { history, insights } from "../core/weightInsights";
const { purple, card, field: dark, muted: dim } = C;
const heading = { marginTop: 30, marginBottom: 14 };
const title = { fontWeight: "500" };
function ScaleIcon() {
  return (
    <Svg width={22} height={22}>
      <Path
        fill={C.white}
        d="M3 1H19Q21 1 21 3V19Q21 21 19 21H3Q1 21 1 19V3Q1 1 3 1Z"
      />
      <Path d="M7 7a4 4 0 1 0 8 0a4 4 0 1 0-8 0" fill={card} />
      <Path d="M9 7h1m1 0h1m1 0h1" stroke={C.white} />
    </Svg>
  );
}
function Spark({ values, color = purple }) {
  const min = Math.min(...values),
    max = Math.max(...values);
  const path = values
    .map(
      (v, i) =>
        (i ? "L" : "M") +
        (1 + (42 * i) / (values.length - 1)) +
        "," +
        (max === min ? 10 : 18 - (16 * (v - min)) / (max - min)),
    )
    .join("");
  return (
    <Svg width={44} height={20}>
      <Path d={path + "L43 19H1Z"} fill={color} opacity={0.18} />
      <Path d={path} stroke={color} strokeWidth={2} fill="none" />
    </Svg>
  );
}
function Direction({ amount, short = false, color = purple }) {
  if (amount == null) return <T color={dim}>--</T>;
  const Arrow =
    amount > 0 ? TrendingUp : amount < 0 ? TrendingDown : ArrowRight;
  return <Arrow color={color} size={short ? 15 : 21} />;
}
export function Changes({ rows, lbs, unit, energy = false }) {
  const color = energy ? C.red : purple;
  return (
    <View style={{ ...panel, gap: 25, paddingBottom: 23 }}>
      <CardTitle>{energy ? "Expenditure" : "Weight"} Changes</CardTitle>
      {[3, 7, 14, 30, 90].map((n) => {
        const values = rows.slice(-n - 1).map((r) => r.value);
        const amount =
          values.length !== n + 1 || values.some((x) => x == null)
            ? null
            : energy
              ? Math.round(values.at(-1) - values[0])
              : +num(mass(values.at(-1) - values[0], lbs));
        return (
          <Row key={n} gap={6}>
            <T color={dim} style={{ flex: 1 }}>
              {n}-day
            </T>
            <View style={{ width: 44 }}>
              {amount != null && (
                <ZoomSeries values={values}>
                  {(subset) => <Spark color={color} values={subset} />}
                </ZoomSeries>
              )}
            </View>
            <T style={{ flex: 1.1 }} adjustsFontSizeToFit numberOfLines={1}>
              {amount == null
                ? "--"
                : (energy ? amount : num(amount)) + " " + unit}
            </T>
            <Row gap={6} style={{ flex: 1.6 }}>
              <Direction color={color} amount={amount} short />
              <T color={dim} size={13} style={{ flex: 1 }}>
                {amount == null
                  ? "No data"
                  : amount > 0
                    ? "Increase"
                    : amount < 0
                      ? "Decrease"
                      : "No Change"}
              </T>
            </Row>
          </Row>
        );
      })}
    </View>
  );
}
function Details({ rows, lbs, unit, plan }) {
  const { current, weekly, energy, projection } = insights(rows, plan);
  const weight = (x) => (x == null ? "--" : num(mass(x, lbs)));
  const cards = [
    [
      "Current Weight",
      weight(current),
      unit,
      "Your estimated weight after smoothing out day-to-day fluctuations.",
    ],
    [
      "Weekly Weight Change",
      weight(weekly),
      unit + " per week",
      "Based on scale readings from the last seven days including today. Check-ins use only complete food days through yesterday.",
    ],
    [
      "Energy Insight",
      energy == null ? "--" : String(Math.abs(energy)),
      "kcal per day",
      "Your estimated daily energy " +
        (energy == null
          ? "surplus or deficit"
          : energy < 0
            ? "deficit"
            : energy > 0
              ? "surplus"
              : "balance") +
        " based on your recent rate of weight change.",
    ],
    [
      "30-Day Projection",
      weight(projection),
      unit,
      plan
        ? "Your projected weight in 30 days if you follow your current goal rate."
        : "Set a goal to see your 30-day projection.",
    ],
  ];
  return (
    <View style={{ ...panel, gap: 26, marginTop: 10, paddingVertical: 20 }}>
      {cards.map(([name, v, suffix, text]) => (
        <Row key={name} gap={15} style={{ alignItems: "flex-start" }}>
          <View
            style={{
              width: "38%",
              backgroundColor: dark,
              alignItems: "center",
              justifyContent: "center",
              minHeight: 100,
              gap: 6,
            }}
          >
            <T size={24} bold>
              {v}
            </T>
            <T color={dim}>{suffix}</T>
          </View>
          <Fill>
            <CardTitle>{name}</CardTitle>
            <T style={{ lineHeight: 19, marginTop: 8 }} color={dim}>
              {text}
            </T>
          </Fill>
        </Row>
      ))}
    </View>
  );
}
const help =
  "Trend weight smooths daily fluctuations. New weigh-ins can revise earlier estimates. Tap the chart for values or tap a legend item to hide it.\n\nThe shaded band shows the average distance from scale readings to the trend within seven days on either side. Brighter lines mean more nearby readings. Fainter lines across long gaps interpolate between trend estimates. These estimates count in chart averages only. Squares mark a held estimate for up to six days after your latest reading.\n\nWeekly change needs three readings in the last seven days. Energy uses a rough conversion of 7,700 kcal per kg. These estimates do not adjust your targets.";
export function History() {
  const { data, today, open, setDate, notify, plan } = useApp();
  const lbs = data.lbs,
    unit = lbs ? "lb" : "kg";
  const rows = useMemo(() => history(data.days, today), [data.days, today]);
  const list = useMemo(
    () =>
      rows
        .map((row, i) => {
          const prev = rows[i - 1]?.value;
          return {
            ...row,
            delta:
              prev == null || row.value == null
                ? null
                : (Math.round(mass(row.value, lbs) * 10) -
                    Math.round(mass(prev, lbs) * 10)) /
                  10,
          };
        })
        .filter((x) => x.value != null)
        .reverse(),
    [rows, lbs],
  );
  const header = (
    <>
      <TrendChart rows={rows} lbs={lbs} />
      <View style={{ paddingHorizontal: 16 }}>
        <H style={{ ...heading, marginTop: 20 }}>Insights &amp; Data</H>
        <Changes {...{ rows, lbs, unit }} />
        <Details {...{ rows, lbs, unit, plan }} />
        <H style={heading}>Data Sources</H>
        <View style={panel}>
          <Menu
            title="Scale Weight"
            sub="Manage Data"
            icon={ScaleIcon}
            onPress={() => open("ScaleHistory")}
          />
        </View>
      </View>
    </>
  );
  function renderItem({ item, index }) {
    const month = item.date.slice(0, 7);
    const first = list[index - 1]?.date.slice(0, 7) !== month,
      last = list[index + 1]?.date.slice(0, 7) !== month;
    const date = new Date(item.date + "T12:00:00");
    return (
      <View style={{ paddingHorizontal: 16 }}>
        {first && (
          <H style={heading}>
            {date.toLocaleDateString("en-GB", {
              month: "long",
              year: "numeric",
            })}
          </H>
        )}
        <Tap
          onPress={() => {
            setDate(item.date);
            open("Weight");
          }}
          style={{
            backgroundColor: card,
            borderTopLeftRadius: first ? panel.borderRadius : 0,
            borderTopRightRadius: first ? panel.borderRadius : 0,
            borderBottomLeftRadius: last ? panel.borderRadius : 0,
            borderBottomRightRadius: last ? panel.borderRadius : 0,
            paddingLeft: 16,
          }}
        >
          <Row
            style={{
              paddingVertical: 16,
              paddingRight: 16,
              borderTopWidth: first ? 0 : 0.6,
              borderColor: C.border,
            }}
          >
            <Fill>
              <T size={16} style={title}>
                {num(mass(item.value, lbs))} {unit}
              </T>
              <T color={C.secondary} style={{ marginTop: 5 }}>
                {date
                  .toLocaleDateString("en-GB", {
                    weekday: "short",
                    day: "numeric",
                    month: "short",
                  })
                  .replace(",", "")}
              </T>
            </Fill>
            {item.delta != null && (
              <>
                <Direction amount={item.delta} />
                <T color={dim}>
                  {item.delta === 0
                    ? "No Change"
                    : num(item.delta, true) + " " + unit}
                </T>
              </>
            )}
          </Row>
        </Tap>
      </View>
    );
  }
  return (
    <Fill style={{ backgroundColor: C.bg }}>
      <Header
        back
        title="Weight Trend"
        right={
          <Tap
            label="About weight trend"
            onPress={() => notify(help)}
            style={{ padding: 11 }}
          >
            <GraduationCap size={22} color={C.white} />
          </Tap>
        }
      />
      <FlatList
        data={list}
        keyExtractor={(x) => x.date}
        ListHeaderComponent={header}
        contentContainerStyle={{ paddingBottom: 22 }}
        renderItem={renderItem}
        initialNumToRender={8}
        windowSize={5}
      />
    </Fill>
  );
}
