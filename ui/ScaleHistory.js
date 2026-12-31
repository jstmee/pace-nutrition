import React, { useMemo, useState } from "react";
import { View, FlatList, ScrollView } from "react-native";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import {
  C,
  T,
  H,
  Header,
  Fill,
  Row,
  Tap,
  Btn,
  Hint,
  fmt,
  panel,
  pill,
  useApp,
} from "./kit";
import { TrendChart } from "./TrendChart";
import { history } from "../core/weightInsights";
import { label } from "../core/dates";

export function ScaleHistory() {
  const { data, today, setDate, open } = useApp();
  const [year, choose] = useState(null);
  const rows = useMemo(() => history(data.days, today), [data.days, today]);
  const readings = useMemo(
    () => rows.filter((row) => row.raw != null).reverse(),
    [rows],
  );
  const years = useMemo(
    () => Array.from(new Set(readings.map((r) => r.date.slice(0, 4)))),
    [readings],
  );
  const filter = years.includes(year) ? year : null;
  const list = filter
    ? readings.filter((r) => r.date.startsWith(filter))
    : readings;
  function edit(date) {
    setDate(date);
    open("Weight", { fromHistory: true });
  }
  const header = (
    <>
      <TrendChart rows={rows} lbs={data.lbs} scaleOnly />
      <View style={{ paddingHorizontal: 16, gap: 12 }}>
        <Row>
          <Fill>
            <H style={{ marginTop: 0 }}>Reading history</H>
          </Fill>
          <T color={C.muted}>
            {list.length} {list.length === 1 ? "reading" : "readings"}
          </T>
        </Row>
        {years.length > 1 && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 8 }}
          >
            {[null, ...years].map((y) => (
              <Tap
                key={y ?? "all"}
                selected={filter === y}
                onPress={() => choose(y)}
                style={{
                  ...pill,
                  paddingHorizontal: 17,
                  backgroundColor: filter === y ? C.white : C.field,
                }}
              >
                <T color={filter === y ? C.bg : C.white}>{y || "All years"}</T>
              </Tap>
            ))}
          </ScrollView>
        )}
        {list.length > 0 ? (
          <Hint>
            Tap a reading to edit it. The chart range only changes the graph
            above.
          </Hint>
        ) : (
          <Btn primary onPress={() => edit(today)}>
            Add your first weigh-in
          </Btn>
        )}
      </View>
    </>
  );
  function renderItem({ item, index }) {
    const month = item.date.slice(0, 7);
    const first = list[index - 1]?.date.slice(0, 7) !== month,
      last = list[index + 1]?.date.slice(0, 7) !== month;
    const radius = panel.borderRadius;
    return (
      <View style={{ paddingHorizontal: 16 }}>
        {first && (
          <H style={{ marginBottom: 12 }}>
            {new Date(item.date + "T12:00:00").toLocaleDateString("en-GB", {
              month: "long",
              year: "numeric",
            })}
          </H>
        )}
        <Tap
          onPress={() => edit(item.date)}
          style={{
            backgroundColor: C.card,
            paddingLeft: 14,
            borderTopLeftRadius: first ? radius : 0,
            borderTopRightRadius: first ? radius : 0,
            borderBottomLeftRadius: last ? radius : 0,
            borderBottomRightRadius: last ? radius : 0,
          }}
        >
          <Row
            style={{
              borderTopWidth: first ? 0 : 1,
              borderColor: C.border,
              paddingVertical: 14,
              paddingRight: 12,
            }}
          >
            <Fill style={{ gap: 4 }}>
              <T size={16} bold>
                {label(item.date, true)}
              </T>
              <T color={C.muted} size={12}>
                {data.days[item.date].healthTime
                  ? "Health Connect"
                  : data.days[item.date].weightSource === "MacroFactor"
                    ? "MacroFactor"
                    : "Manual"}
              </T>
            </Fill>
            <View style={{ alignItems: "flex-end", gap: 4 }}>
              <T color={C.green} bold size={17}>
                {fmt(item.raw, data.lbs, true)}
              </T>
              <T color={C.purple} size={12}>
                Trend {fmt(item.value, data.lbs, true)}
              </T>
            </View>
            <ChevronRight size={17} color={C.muted} />
          </Row>
        </Tap>
      </View>
    );
  }
  return (
    <Fill style={{ backgroundColor: C.bg }}>
      <Header
        title="Scale Weight"
        back
        right={
          <Btn small onPress={() => edit(today)}>
            + Weight
          </Btn>
        }
      />
      <FlatList
        data={list}
        keyExtractor={(item) => item.date}
        renderItem={renderItem}
        ListHeaderComponent={header}
        initialNumToRender={10}
        windowSize={5}
        contentContainerStyle={{ paddingBottom: 28 }}
      />
    </Fill>
  );
}
