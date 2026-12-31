import React, { useMemo } from "react";
import { View, FlatList } from "react-native";
import Svg, { Path } from "react-native-svg";
import TrendingUp from "lucide-react-native/icons/trending-up";
import TrendingDown from "lucide-react-native/icons/trending-down";
import ArrowRight from "lucide-react-native/icons/arrow-right";
import GraduationCap from "lucide-react-native/icons/graduation-cap";
import ChevronLeft from "lucide-react-native/icons/chevron-left";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import { T, Row, Fill, Tap, useApp } from "./kit";
import { TrendChart, purple, card, dark, dim, mass, num } from "./TrendChart";
import { history, insights } from "../core/weightInsights";
const panel = { backgroundColor: card, borderRadius: 12, padding: 15 };
const heading = { fontWeight: "600", marginTop: 30, marginBottom: 14 };
const title = { fontWeight: "500" };
function Spark({ values }) {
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
      <Path d={path + "L43 19H1Z"} fill="#38294b" />
      <Path d={path} stroke={purple} strokeWidth={2} fill="none" />
    </Svg>
  );
}
function Direction({ amount, short = false }) {
  if (amount == null) return <T color={dim}>--</T>;
  const Arrow =
    amount > 0 ? TrendingUp : amount < 0 ? TrendingDown : ArrowRight;
  return <Arrow color={purple} size={short ? 15 : 21} />;
}
function Changes({ rows, lbs, unit }) {
  return (
    <View style={{ ...panel, gap: 25, paddingBottom: 23 }}>
      <T size={18} style={title}>
        Weight Changes
      </T>
      {[3, 7, 14, 30, 90].map((n) => {
        const values = rows.slice(-n - 1).map((r) => r.value);
        const amount = values.some((x) => x == null)
          ? null
          : +num(mass(values.at(-1) - values[0], lbs));
        return (
          <Row key={n} gap={6}>
            <T color={dim} style={{ flex: 1 }}>
              {n}-day
            </T>
            <View style={{ width: 44 }}>
              {amount != null && <Spark values={values} />}
            </View>
            <T style={{ flex: 1.1 }} adjustsFontSizeToFit numberOfLines={1}>
              {amount == null ? "--" : num(amount) + " " + unit}
            </T>
            <Row gap={6} style={{ flex: 1.6 }}>
              <Direction amount={amount} short />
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
      "Your weekly rate of change over the past three weeks, with more weight given to recent weigh-ins.",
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
            <T size={18} style={title}>
              {name}
            </T>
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
  "Trend weight smooths daily fluctuations. New weigh-ins can revise earlier estimates. Tap the chart for values or tap a legend item to hide it.\n\nThe shaded band shows the average distance from scale readings to the trend within seven days on either side. Brighter lines mean more nearby readings. Squares mark a held estimate for up to six days.\n\nWeekly change needs six readings spanning at least two weeks in the last 21 days. Energy uses a rough conversion of 7,700 kcal per kg. These estimates do not adjust your targets.";
export function History() {
  const { data, today, close, open, setDate, notify, plan } = useApp();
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
        <T size={20} style={{ ...heading, marginTop: 20 }}>
          Insights &amp; Data
        </T>
        <Changes {...{ rows, lbs, unit }} />
        <Details {...{ rows, lbs, unit, plan }} />
        <T size={20} style={heading}>
          Data Sources
        </T>
        <Tap
          onPress={() => open("ScaleHistory")}
          style={{ ...panel, padding: 20 }}
        >
          <Row gap={20}>
            <Svg width={22} height={22}>
              <Path
                fill="white"
                d="M3 1H19Q21 1 21 3V19Q21 21 19 21H3Q1 21 1 19V3Q1 1 3 1Z"
              />
              <Path d="M7 7a4 4 0 1 0 8 0a4 4 0 1 0-8 0" fill={card} />
              <Path d="M9 7h1m1 0h1m1 0h1" stroke="white" />
            </Svg>
            <Fill>
              <T size={16} style={title}>
                Scale Weight
              </T>
              <T color="#ddd" style={{ marginTop: 5 }}>
                Manage Data
              </T>
            </Fill>
            <ChevronRight color="#555" size={20} />
          </Row>
        </Tap>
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
          <T size={20} style={heading}>
            {date.toLocaleDateString("en-GB", {
              month: "long",
              year: "numeric",
            })}
          </T>
        )}
        <Tap
          onPress={() => {
            setDate(item.date);
            open("Weight");
          }}
          style={{
            backgroundColor: card,
            borderTopLeftRadius: first ? 12 : 0,
            borderTopRightRadius: first ? 12 : 0,
            borderBottomLeftRadius: last ? 12 : 0,
            borderBottomRightRadius: last ? 12 : 0,
            paddingLeft: 16,
          }}
        >
          <Row
            style={{
              paddingVertical: 16,
              paddingRight: 16,
              borderTopWidth: first ? 0 : 0.6,
              borderColor: "#515151",
            }}
          >
            <Fill>
              <T size={16} style={title}>
                {num(mass(item.value, lbs))} {unit}
              </T>
              <T color="#ddd" style={{ marginTop: 5 }}>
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
    <Fill style={{ backgroundColor: "#141414" }}>
      <Row style={{ backgroundColor: card, paddingHorizontal: 6, height: 46 }}>
        <Tap label="Back" onPress={close} style={{ padding: 10 }}>
          <ChevronLeft size={22} color="white" strokeWidth={3} />
        </Tap>
        <Fill>
          <T style={{ ...title, textAlign: "center" }} size={18}>
            Weight Trend
          </T>
        </Fill>
        <Tap
          label="About weight trend"
          onPress={() => notify(help)}
          style={{ padding: 10 }}
        >
          <GraduationCap size={22} color="white" />
        </Tap>
      </Row>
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
