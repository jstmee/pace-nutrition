import React, { useMemo, useState } from "react";
import { FlatList, View } from "react-native";
import GraduationCap from "lucide-react-native/icons/graduation-cap";
import Database from "lucide-react-native/icons/database";
import Scale from "lucide-react-native/icons/scale";
import {
  useApp,
  Fill,
  Row,
  Header,
  Tap,
  C,
  T,
  Hint,
  Seg,
  Card,
  CardTitle,
  H,
  Menu,
  Btn,
} from "./kit";
import { label } from "../core/dates";
import { expenditure, comparison } from "../core/expenditure";
import { TrendChart } from "./TrendChart";
import { Changes } from "./History";

const help =
  "Pace uses complete intake days and the direction of your smoothed weight change. Each update includes the previous day. The shaded flux band shows the recent average size of daily updates, not a confidence interval. Dim segments and squares indicate held values. Tap a legend item to toggle it. Range averages include held days. Changes compare today with the estimate the stated number of calendar days ago.";
const explanations = {
  Updating:
    "Pace adjusts gradually as new complete food logs and weigh-ins arrive.",
  Holding:
    "Pace kept the last estimate. Recent logs or weigh-ins are too sparse or the estimate is outside the update limits.",
  Waiting:
    "More data is needed for the first estimate. Log complete days and weigh-ins across the week.",
  Manual:
    "Your manual starting estimate applies until Pace has enough complete logs and weigh-ins to update it.",
  Starting:
    "Your plan supplies a starting estimate until enough observations are available.",
  Static: "Your program uses a fixed expenditure.",
  Imported:
    "This history comes directly from your file. It ends on the last exported date and never sets your targets.",
};
function Detail({ value, title, children, unit }) {
  return (
    <Row gap={14}>
      <View
        style={{
          width: "35%",
          minHeight: 100,
          backgroundColor: C.field,
          justifyContent: "center",
          alignItems: "center",
          padding: 7,
        }}
      >
        <T bold size={unit ? 24 : 18} numberOfLines={1} adjustsFontSizeToFit>
          {value}
        </T>
        {unit && <Hint>{unit}</Hint>}
      </View>
      <Fill>
        <CardTitle>{title}</CardTitle>
        <Hint>{children}</Hint>
      </Fill>
    </Row>
  );
}
export function Energy() {
  const { data, today, open, notify } = useApp();
  const [source, setSource] = useState("Pace");
  const imported = source === "Imported";
  const paceRows = useMemo(
    () => expenditure(data, today),
    [today, data.days, data.plans, data.expenditureSettings],
  );
  const rows = useMemo(
    () => (imported ? expenditure(data, today, true) : paceRows),
    [imported, paceRows],
  );
  const match = useMemo(
    () => comparison(paceRows, data.days),
    [paceRows, data.days],
  );
  const latest = rows.at(-1);
  const list = useMemo(
    () =>
      rows
        .map((r, i) => ({
          ...r,
          delta:
            rows[i - 1]?.value != null && r.value != null
              ? r.value - rows[i - 1].value
              : null,
        }))
        .filter((r) => r.value != null)
        .reverse(),
    [rows],
  );
  const records = Object.values(data.days);
  const hasExport = records.some((d) => d.referenceBurn > 0);
  const header = (
    <>
      {hasExport && (
        <View style={{ paddingHorizontal: 16, backgroundColor: C.card }}>
          <Seg options={["Pace", "Imported"]} value={source} set={setSource} />
        </View>
      )}
      {!imported && latest.value == null && (
        <View style={{ padding: 16, gap: 10 }}>
          <Hint>
            No estimate yet. Enter a starting value to use while you collect
            data.
          </Hint>
          <Btn
            primary
            onPress={() =>
              open("ExpenditureSettings", {
                initialEditor: "Estimation Method",
              })
            }
          >
            Add starting expenditure
          </Btn>
        </View>
      )}
      <TrendChart key={source} rows={rows} energy />
      <View style={{ paddingHorizontal: 16, gap: 14 }}>
        <H style={{ marginTop: 14 }}>Insights &amp; Data</H>
        <Changes rows={rows} unit="kcal" energy />
        <Card>
          <Detail
            value={latest.value == null ? "—" : Math.round(latest.value)}
            unit="kcal/day"
            title="Current Expenditure"
          >
            {imported
              ? "Exported estimate for " + label(latest.date, true)
              : latest.asOf && latest.status !== "Static"
                ? "Based on logs through " + label(latest.asOf, true)
                : "Daily maintenance estimate for " + label(today, true)}
          </Detail>
          <Detail value={latest.status} title="Current Strategy">
            {explanations[latest.status]}
          </Detail>
        </Card>
        {!imported && latest.status !== "Static" && (
          <Hint>
            Updates need at least four complete food days in seven, including
            yesterday, and a recent paired weight. Pace uses up to four weeks of
            paired weights to smooth the estimate. Weekly check-ins assess the
            last seven days separately.
          </Hint>
        )}
        {imported && (
          <Hint>
            Imported days have no flux or strategy metadata. Missing dates stay
            blank.
          </Hint>
        )}
        {!imported && (
          <Btn onPress={() => open("ExpenditureSettings")}>
            Expenditure settings
          </Btn>
        )}
        {match && (
          <Card>
            <CardTitle>Compare with import</CardTitle>
            <Hint>Latest shared date · {label(match.latest.date, true)}</Hint>
            <Row>
              <Fill>
                <Hint>Pace{match.latest.held ? " · Held" : ""}</Hint>
                <T size={19} bold>
                  {match.latest.pace} kcal
                </T>
              </Fill>
              <Fill>
                <Hint>Imported</Hint>
                <T size={19} bold>
                  {match.latest.reference} kcal
                </T>
              </Fill>
            </Row>
            <Hint>
              Average absolute difference of {Math.round(match.meanAbsolute)}{" "}
              kcal/day across {match.count} matching dates in all history.
              Includes held estimates. Imported values never set targets.
            </Hint>
          </Card>
        )}
        <H style={{ marginTop: 12 }}>Data Sources</H>
        <Card>
          <Menu
            icon={Database}
            title="Nutrition Data Manager"
            sub="Manage Data"
            onPress={() => open("NutritionHistory")}
          />
          <View style={{ height: 1, backgroundColor: C.border }} />
          <Menu
            icon={Scale}
            title="Scale Weight"
            sub="Manage Data"
            onPress={() => open("ScaleHistory")}
          />
        </Card>
        {records.some(
          (d) =>
            d.referenceBurn != null ||
            d.referenceTrend != null ||
            d.referenceGoals,
        ) && (
          <Btn onPress={() => open("ReferenceHistory")}>
            MacroFactor history
          </Btn>
        )}
        <Btn onPress={() => open("Balance")}>Energy balance</Btn>
        <Btn onPress={() => open("Review")}>Review weekly targets</Btn>
      </View>
    </>
  );
  return (
    <Fill style={{ backgroundColor: C.bg }}>
      <Header
        back
        title="Expenditure"
        right={
          <Tap
            label="About expenditure"
            onPress={() => notify(help)}
            style={{ padding: 11 }}
          >
            <GraduationCap size={22} color={C.white} />
          </Tap>
        }
      />
      <FlatList
        data={list}
        keyExtractor={(r) => r.date}
        ListHeaderComponent={header}
        initialNumToRender={8}
        windowSize={5}
        contentContainerStyle={{ paddingBottom: 24 }}
        renderItem={({ item, index }) => {
          const month = item.date.slice(0, 7);
          const first = month !== list[index - 1]?.date.slice(0, 7);
          const last = month !== list[index + 1]?.date.slice(0, 7);
          return (
            <View style={{ paddingHorizontal: 16 }}>
              {first && (
                <H style={{ marginTop: 28, marginBottom: 12 }}>
                  {new Date(item.date + "T12:00:00").toLocaleDateString(
                    "en-GB",
                    { month: "long", year: "numeric" },
                  )}
                </H>
              )}
              <Row
                style={{
                  backgroundColor: C.card,
                  padding: 16,
                  borderTopLeftRadius: first ? 12 : 0,
                  borderTopRightRadius: first ? 12 : 0,
                  borderBottomLeftRadius: last ? 12 : 0,
                  borderBottomRightRadius: last ? 12 : 0,
                  borderBottomWidth: last ? 0 : 1,
                  borderColor: C.border,
                }}
              >
                <Fill>
                  <T bold>{Math.round(item.value)} kcal</T>
                  <Hint>
                    {label(item.date)} · {item.status}
                  </Hint>
                </Fill>
                {item.delta != null && (
                  <T color={C.red}>
                    {item.delta === 0
                      ? "No change"
                      : (item.delta > 0 ? "+" : "") +
                        Math.round(item.delta) +
                        " kcal"}
                  </T>
                )}
              </Row>
            </View>
          );
        }}
      />
    </Fill>
  );
}
