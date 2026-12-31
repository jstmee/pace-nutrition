import React, { useMemo, useState } from "react";
import { Switch, FlatList, View } from "react-native";
import {
  Page,
  Seg,
  Header,
  fmt,
  Card,
  CardTitle,
  T,
  Btn,
  Row,
  Fill,
  H,
  Hint,
  C,
  useApp,
} from "./kit";
import { complete, intake } from "../core/food";
import { useStore } from "../storage/store";
import { pickWorkbook } from "../storage/pickWorkbook";
import { backup } from "../storage/backup";
import { parseExport, preview, defaults } from "../core/migration";
import { label } from "../core/dates";

export function ImportData() {
  const { data, today, close, confirm, notify } = useApp();
  const [source, load] = useState(null),
    [busy, setBusy] = useState(false),
    [options, setOptions] = useState(defaults);
  const result = useMemo(
    () => (source ? preview(data, source, options, today) : null),
    [source, data, options, today],
  );
  const stats = result?.stats;
  async function choose() {
    setBusy(true);
    try {
      const bytes = await pickWorkbook();
      if (!bytes) return;
      const parsed = parseExport(bytes, today);
      preview(data, parsed, defaults, today);
      setOptions(defaults);
      load(parsed);
    } catch {
      notify(
        "Could not read this workbook. Choose an original MacroFactor .xlsx export up to 16 MB with valid dates and values. Nothing was saved.",
      );
    } finally {
      setBusy(false);
    }
  }
  function apply() {
    confirm(
      "Import the selected data? " +
        (options.replace
          ? "Matching weights, daily totals, notes and references can be replaced. "
          : "Existing records will be kept. ") +
        "Your active goal and saved check-ins stay unchanged.",
      () => {
        const store = useStore.getState();
        if (store.data !== data)
          throw Error(
            "Pace data changed. Check the refreshed preview before importing.",
          );
        store.change(result.update);
        close();
        notify(
          "Import saved. " +
            (stats.complete + stats.partial) +
            " nutrition days, " +
            stats.weights +
            " weigh-ins and " +
            stats.foods +
            " foods. Review incomplete days in Food Log.",
        );
      },
    );
  }
  function option(key, name, detail) {
    return (
      <Row>
        <Fill>
          <T bold>{name}</T>
          {detail && <Hint>{detail}</Hint>}
        </Fill>
        <Switch
          accessibilityLabel={name}
          trackColor={{ true: C.green, false: C.field }}
          value={options[key]}
          onValueChange={(v) => setOptions((old) => ({ ...old, [key]: v }))}
        />
      </Row>
    );
  }
  return (
    <Page
      title="Import from Excel"
      back
      footer={
        result && (
          <Btn primary disabled={busy || !stats.changes} onPress={apply}>
            Import selected data
          </Btn>
        )
      }
    >
      <Card>
        <CardTitle>MacroFactor export</CardTitle>
        <Hint>
          Choose an .xlsx file. Pace reads it on this device. Daily totals do
          not create individual meals.
        </Hint>
        <Btn primary={!source} disabled={busy} onPress={choose}>
          {busy
            ? "Reading workbook…"
            : source
              ? "Choose another file"
              : "Choose Excel file"}
        </Btn>
        <Btn disabled={busy} onPress={() => backup(data)}>
          Back up Pace first
        </Btn>
      </Card>
      {source && (
        <>
          <H>Choose data</H>
          <Card>
            {source.dates.length > 0 && (
              <Hint>
                {label(source.dates[0], true)} –{" "}
                {label(source.dates.at(-1), true)}
              </Hint>
            )}
            {option(
              "nutrition",
              "Calories and nutrients",
              "Includes macros and available micronutrients.",
            )}
            {option(
              "weights",
              "Scale weights",
              "Existing manual and Health Connect readings are kept by default.",
            )}
            {option("notes", "Food log notes")}
            {option(
              "foods",
              "Custom foods",
              "Only foods with serving and nutrition details.",
            )}
            {option(
              "references",
              "Historical estimates and goals",
              "View imported trends, expenditure and goals under Energy balance. They never drive coaching.",
            )}
          </Card>
          {options.nutrition && (
            <Card>
              <CardTitle>Logging completeness</CardTitle>
              <Hint>
                {stats.unmarked} incoming nutrition days have no completeness
                flag. They stay excluded unless you confirm them here or finish
                them individually later.
              </Hint>
              {option(
                "confirmUnmarked",
                "I confirm unmarked days were fully logged",
                "Explicit partial days and today remain incomplete. Blank days are never counted as fasts.",
              )}
            </Card>
          )}
          <Card>
            {option(
              "replace",
              "Replace matching entries",
              "Only selected fields are replaced. Itemized meals, fasts and existing custom foods are always protected.",
            )}
          </Card>
          <H>Import preview</H>
          <Card>
            <T>
              {stats.complete} complete days · {stats.partial} incomplete days
            </T>
            <T>
              {stats.weights} weights · {stats.notes} notes · {stats.foods}{" "}
              foods
            </T>
            <T>{stats.references} historical reference fields</T>
            <Hint>
              {stats.conflicts} matching fields found.{" "}
              {options.replace
                ? "Replacement enabled."
                : "Keeping existing data."}
            </Hint>
            {options.nutrition && (
              <Hint>
                {source.blank} partial dates without totals stay blank.
              </Hint>
            )}
            {options.foods && (
              <Hint>
                {source.skippedFoods} foods missing required details skipped.
              </Hint>
            )}
            {!!source.future && (
              <Hint>{source.future} future rows skipped.</Hint>
            )}
            {!stats.changes && <Hint>No new data to import.</Hint>}
          </Card>
        </>
      )}
    </Page>
  );
}

export function ReferenceHistory() {
  const { data } = useApp();
  const dates = Object.keys(data.days)
    .filter((date) => {
      const day = data.days[date];
      return (
        day.referenceTrend != null ||
        day.referenceBurn != null ||
        day.referenceGoals
      );
    })
    .sort()
    .reverse();
  return (
    <Fill style={{ backgroundColor: C.bg }}>
      <Header back title="MacroFactor history" />
      <FlatList
        data={dates}
        keyExtractor={(d) => d}
        contentContainerStyle={{ padding: 16, gap: 10 }}
        ListHeaderComponent={
          <Hint>
            Imported estimates and goals for comparison only. Pace calculates
            maintenance independently.
          </Hint>
        }
        renderItem={({ item: date }) => {
          const day = data.days[date];
          return (
            <Card>
              <T bold>{label(date, true)}</T>
              {day.referenceBurn != null && (
                <T>Expenditure · {day.referenceBurn} kcal/day</T>
              )}
              {day.referenceTrend != null && (
                <T>Trend · {fmt(day.referenceTrend, data.lbs, true)}</T>
              )}
              {day.referenceGoals?.map((g, i) => (
                <Hint key={i}>{g}</Hint>
              ))}
            </Card>
          );
        }}
      />
    </Fill>
  );
}
export function NutrientSummary() {
  const { log, date } = useApp();
  return (
    <Page back title="Daily nutrients">
      <CardTitle>{label(date, true)}</CardTitle>
      <Card>
        {Object.entries(log.override ?? {}).map(([key, value]) => (
          <Row key={key}>
            <Fill>
              <T>{key}</T>
            </Fill>
            <T bold>{value}</T>
          </Row>
        ))}
      </Card>
    </Page>
  );
}

export function NutritionHistory() {
  const { data, today, setDate, home } = useApp();
  const [filter, choose] = useState("All");
  const dates = useMemo(
    () =>
      Object.keys(data.days)
        .filter((date) => {
          const day = data.days[date];
          if (
            date > today ||
            (!day.items.length && !day.override && day.status !== "fast")
          )
            return false;
          return filter === "All" || complete(day) === (filter === "Complete");
        })
        .sort()
        .reverse(),
    [data.days, today, filter],
  );
  return (
    <Fill style={{ backgroundColor: C.bg }}>
      <Header back title="Nutrition history" />
      <View style={{ padding: 16, gap: 10 }}>
        <Seg
          options={["All", "Incomplete", "Complete"]}
          value={filter}
          set={choose}
        />
        <Hint>
          {dates.length} logged days. Tap a date to review it in Food Log. Only
          finish a day if its total is complete.
        </Hint>
      </View>
      <FlatList
        key={filter}
        data={dates}
        keyExtractor={(date) => date}
        contentContainerStyle={{
          paddingHorizontal: 16,
          paddingBottom: 24,
          gap: 9,
        }}
        renderItem={({ item: date }) => {
          const day = data.days[date];
          return (
            <Card
              onPress={() => {
                setDate(date);
                home(1);
              }}
            >
              <Row>
                <Fill>
                  <T bold>{label(date, true)}</T>
                  <Hint>
                    {day.status === "fast"
                      ? "Confirmed fast"
                      : complete(day)
                        ? "Complete"
                        : "Incomplete · excluded"}
                  </Hint>
                </Fill>
                <T color={complete(day) ? C.green : C.muted}>
                  {Math.round(intake(day).kcal)} kcal
                </T>
              </Row>
            </Card>
          );
        }}
      />
    </Fill>
  );
}
