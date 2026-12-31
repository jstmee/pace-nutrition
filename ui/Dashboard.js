import React, { useState } from "react";
import {
  useChartWindow,
  ChartTouch,
  ZoomControls,
  ZoomSeries,
} from "./ChartZoom";
import { HealthMenu } from "./Health";
import { autoSync } from "../storage/autoSync";
import { View, ScrollView } from "react-native";
import Scale from "lucide-react-native/icons/scale";
import Activity from "lucide-react-native/icons/activity";
import Goal from "lucide-react-native/icons/goal";
import Flame from "lucide-react-native/icons/flame";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import Download from "lucide-react-native/icons/download";
import Upload from "lucide-react-native/icons/upload";
import Trash2 from "lucide-react-native/icons/trash-2";
import NotebookPen from "lucide-react-native/icons/notebook-pen";
import CalendarDays from "lucide-react-native/icons/calendar-days";
import Plus from "lucide-react-native/icons/plus";
import Settings2 from "lucide-react-native/icons/settings-2";
import ChefHat from "lucide-react-native/icons/chef-hat";
import Search from "lucide-react-native/icons/search";
import ScanBarcode from "lucide-react-native/icons/scan-barcode";
import {
  Page,
  CardTitle,
  pill,
  C,
  Tap,
  Btn,
  Card,
  T,
  H,
  Hint,
  Fill,
  Row,
  Menu,
  Macros,
  Dates,
  Graph,
  Field,
  Seg,
  Bar,
  Ring,
  fmt,
  round,
  useApp,
  palette,
  keys,
} from "./kit";
import {
  shift,
  week,
  weekday,
  range,
  label,
  validDay,
  distance,
} from "../core/dates";
import {
  trend,
  maintenanceHistory,
  planAt,
  daily,
  eta,
  pace,
} from "../core/coach";
import { intake, complete, number } from "../core/food";
import { validate, empty } from "../core/data";
import { backup, readBackup } from "../storage/backup";
export function SearchBar() {
  const { open, plate } = useApp();
  return (
    <Row>
      <Fill>
        <Tap
          onPress={() => open(plate.length ? "Plate" : "Library")}
          style={{ ...pill, alignItems: "flex-start", padding: 14 }}
        >
          <Row>
            <Search size={18} color={C.white} />
            <T color={C.white}>
              {plate.length
                ? "Review plate · " + plate.length
                : "Search for a food"}
            </T>
          </Row>
        </Tap>
      </Fill>
      <Tap
        label="Scan barcode"
        onPress={() => open("Scanner")}
        style={{ ...pill, width: 46, height: 46 }}
      >
        <ScanBarcode color={C.white} />
      </Tap>
    </Row>
  );
}
export function WeekStrip() {
  const { date, setDate, data, today } = useApp();
  return (
    <Row gap={5}>
      {week(date).map((d, i) => (
        <Tap
          key={d}
          onPress={() => setDate(d)}
          style={{
            flex: 1,
            alignItems: "center",
            paddingVertical: 9,
            borderRadius: 30,
            gap: 4,
            backgroundColor: d === date ? C.white : C.card,
            borderColor: d === today ? C.green : C.field,
            borderWidth: 1,
          }}
        >
          <T color={d === date ? C.bg : C.muted} size={11}>
            {["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"][i]}
          </T>
          <T color={d === date ? C.bg : C.white} bold>
            {Number(d.slice(-2))}
          </T>
          <View
            style={{
              width: 5,
              height: 5,
              borderRadius: 5,
              backgroundColor: complete(data.days[d])
                ? C.green
                : data.days[d]?.items.length
                  ? C.blue
                  : "transparent",
            }}
          />
        </Tap>
      ))}
    </Row>
  );
}
function Tile({ title, subtitle, icon: Icon, color, values, value, action }) {
  return (
    <Card style={{ flex: 1, padding: 13 }} onPress={action}>
      <Row>
        <Icon color={color} size={17} />
        <Fill>
          <T bold size={14}>
            {title}
          </T>
        </Fill>
      </Row>
      <T size={12} color={C.muted}>
        {subtitle}
      </T>
      <ZoomSeries values={values}>
        {(subset) => <Graph values={subset} height={48} color={color} />}
      </ZoomSeries>
      <T size={19} bold>
        {value}
      </T>
    </Card>
  );
}
export function Dashboard() {
  const {
    setDate: selectDate,
    data,
    today,
    date,
    log,
    plan,
    targets,
    open,
    home,
  } = useApp();
  const [mode, set] = useState("Consumed");
  const recentWeights = Object.keys(data.days)
    .filter((k) => k <= today && data.days[k]?.weight)
    .sort()
    .slice(-14);
  const latestWeight = recentWeights.at(-1);
  const values = intake(log),
    curve = trend(data.days, today, 14),
    current = curve.at(-1).value;
  const estimates = React.useMemo(
    () => maintenanceHistory(data.days, today, 7),
    [data.days, today],
  );
  const latest = estimates.at(-1);
  const energy = plan?.static ? plan.burn : (latest.burn ?? plan?.burn);
  const days = week(date),
    recent = range(today, 7);
  return (
    <Page
      title="Dashboard"
      right={
        <Tap
          label="Log weight"
          onPress={() => open("Weight")}
          style={{ ...pill, paddingHorizontal: 11 }}
        >
          <Row gap={5}>
            <Scale size={16} color={C.green} />
            <T size={13} color={C.green} style={{ fontWeight: "500" }}>
              Weigh in
            </T>
          </Row>
        </Tap>
      }
      footer={<SearchBar />}
    >
      {!plan && (
        <Card style={{ backgroundColor: "#19372e" }}>
          <Row>
            <Goal color={C.green} />
            <CardTitle>Set your pace</CardTitle>
          </Row>
          <Hint>
            Choose a goal and get a starting calorie budget. Your food library
            stays on this device.
          </Hint>
          <Btn primary onPress={() => open("Goal")}>
            Set up my plan
          </Btn>
        </Card>
      )}
      <Card>
        <Row>
          <Fill>
            <CardTitle>Weekly nutrition</CardTitle>
          </Fill>
          <T size={12} color={C.muted}>
            {label(date)}
          </T>
        </Row>
        <Row gap={5}>
          {days.map((d, i) => {
            const vals = intake(data.days[d]),
              p = planAt(data, d),
              target = p ? daily(p, d) : null;
            return (
              <Tap
                key={d}
                label={label(d)}
                onPress={() => selectDate(d)}
                style={{
                  flex: 1,
                  gap: 7,
                  alignItems: "center",
                  paddingVertical: 9,
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: d === date ? C.white : "transparent",
                  backgroundColor: d === date ? C.field : "transparent",
                }}
              >
                {keys.map((k, j) => (
                  <View
                    key={k}
                    style={{
                      height: 21,
                      width: 11,
                      justifyContent: "flex-end",
                      backgroundColor: C.border,
                      borderRadius: 3,
                      overflow: "hidden",
                    }}
                  >
                    <View
                      style={{
                        height:
                          Math.min(
                            100,
                            (100 * vals[k]) /
                              (target?.[k] || Math.max(1, vals[k])),
                          ) + "%",
                        backgroundColor: palette[j],
                      }}
                    />
                  </View>
                ))}
                <T size={12} color={d === today ? C.green : C.white}>
                  {"MTWTFSS"[i]}
                </T>
              </Tap>
            );
          })}
        </Row>
        {targets && (
          <Seg options={["Consumed", "Remaining"]} value={mode} set={set} />
        )}
        <Macros
          values={
            mode === "Remaining" && targets
              ? Object.fromEntries(keys.map((k) => [k, targets[k] - values[k]]))
              : values
          }
          targets={targets}
        />
      </Card>
      <H>Insights & Analytics</H>
      <Row style={{ alignItems: "stretch" }}>
        <Tile
          icon={Flame}
          color={C.red}
          title="Maintenance"
          subtitle={
            plan?.static
              ? "Static"
              : latest.held
                ? "Held · " + label(latest.asOf)
                : latest.burn
                  ? "7-day estimate"
                  : plan
                    ? "Starting estimate"
                    : "Needs complete days"
          }
          values={estimates.map((e) =>
            plan?.static ? plan.burn : (e.burn ?? null),
          )}
          value={energy ? energy + " kcal" : "—"}
          action={() => open("Energy")}
        />
        <Tile
          icon={Activity}
          color={C.purple}
          title="Weight Trend"
          subtitle="Smoothed · 14 days"
          values={curve.map((t) => t.value)}
          value={fmt(current, data.lbs, true)}
          action={() => open("History")}
        />
      </Row>
      <Row style={{ alignItems: "stretch" }}>
        <Tile
          icon={Scale}
          color={C.green}
          title="Scale Weight"
          subtitle={
            latestWeight ? "Latest · " + label(latestWeight) : "No readings"
          }
          values={recentWeights.map((d) => data.days[d].weight)}
          value={fmt(data.days[latestWeight]?.weight, data.lbs, true)}
          action={() => open("ScaleHistory")}
        />
        <Tile
          icon={Goal}
          color={C.blue}
          title="Daily intake"
          subtitle="Last 7 days"
          values={recent.map((d) =>
            data.days[d]?.items.length || complete(data.days[d])
              ? intake(data.days[d]).kcal
              : null,
          )}
          value={round(intake(data.days[today]).kcal) + " kcal"}
          action={() => home(1)}
        />
      </Row>
      {plan && (
        <Card onPress={() => home(2)}>
          <Row>
            <Fill>
              <T bold>Goal progress · {plan.mode}</T>
            </Fill>
            <T color={C.green} bold>
              {fmt(plan.target, data.lbs)}
            </T>
          </Row>
          <Bar
            color={C.green}
            value={
              plan.mode === "Maintain"
                ? Number(
                    Math.abs((current ?? plan.weight) - plan.target) <= 0.7,
                  )
                : ((current ?? plan.weight) - plan.weight) /
                  (plan.target - plan.weight)
            }
          />
          <Hint>
            {current == null
              ? "Weigh in to update progress"
              : fmt(Math.abs(plan.target - current), data.lbs) +
                " from target · " +
                Math.round(pace(current, plan) * 100) / 100 +
                " kg/week planned"}
          </Hint>
        </Card>
      )}
      <H>Habits</H>
      <Card>
        {["Weigh-in", "Food logging"].map((name, i) => (
          <Row key={name}>
            <Fill>
              <T bold>{name}</T>
            </Fill>
            {recent.map((d) => (
              <View
                key={d}
                style={{
                  width: 17,
                  height: 17,
                  borderRadius: 5,
                  backgroundColor: (
                    i ? complete(data.days[d]) : data.days[d]?.weight
                  )
                    ? i
                      ? C.blue
                      : C.green
                    : C.border,
                }}
              />
            ))}
          </Row>
        ))}
        <Hint>Last 7 days · marked when weighed or complete</Hint>
      </Card>
      <Btn onPress={() => open("Review")}>Review weekly targets</Btn>
    </Page>
  );
}
export function Weight({ fromHistory = false }) {
  const { open, day, data, date, today, close, setDate, confirm } = useApp();
  const [d, select] = useState(date > today ? today : date);
  const factor = data.lbs ? 2.20462262 : 1;
  function displayWeight(key) {
    const kg = data.days[key]?.weight;
    return kg == null ? "" : String(Number((kg * factor).toFixed(2)));
  }
  const [value, edit] = useState(() => displayWeight(d));
  function pick(key) {
    select(key);
    edit(displayWeight(key));
  }
  function commit(weight) {
    if (weight != null && value === displayWeight(d)) {
      close();
      return;
    }
    day(d, { weight, healthTime: null, weightSource: null });
    setDate(d);
    close();
  }
  return (
    <Page
      back
      title="Weigh-in"
      footer={
        <Btn
          primary
          onPress={() =>
            commit(number(value, 20 * factor, 500 * factor) / factor)
          }
        >
          Save weight
        </Btn>
      }
    >
      <Row>
        <Btn small onPress={() => pick(shift(d, -1))}>
          ‹ Day
        </Btn>
        <Fill>
          <T bold style={{ textAlign: "center" }}>
            {label(d, true)}
          </T>
        </Fill>
        <Btn small disabled={d >= today} onPress={() => pick(shift(d, 1))}>
          Day ›
        </Btn>
      </Row>
      <Card>
        <Field
          title={data.lbs ? "Scale weight (lb)" : "Scale weight (kg)"}
          num
          value={value}
          set={edit}
          placeholder="0.0"
        />
        <Hint>
          Saving a second reading for this date replaces the previous one.
        </Hint>
      </Card>
      {data.days[d]?.weight && (
        <Btn
          danger
          onPress={() => confirm("Delete this weigh-in?", () => commit(null))}
        >
          Delete reading
        </Btn>
      )}
      <HealthMenu />
      {!fromHistory && (
        <Card>
          <Menu
            title="All scale readings"
            sub="Chart and full history"
            icon={Scale}
            onPress={() => open("ScaleHistory", {}, true)}
          />
        </Card>
      )}
    </Page>
  );
}
export function Energy() {
  const { today, data, open } = useApp();
  const [period, select] = useState("30D"),
    [view, set] = useState("Burn");
  const initial =
    period === "All" ? 1 : period === "1Y" ? 365 : parseInt(period, 10);
  const estimates = React.useMemo(() => {
    const start =
      Object.keys(data.days)
        .filter((d) => d <= today && complete(data.days[d]))
        .sort()[0] ?? today;
    return maintenanceHistory(
      data.days,
      today,
      Math.max(initial, distance(start, today) + 1),
    );
  }, [data.days, today, initial]);
  const zoom = useChartWindow(
    estimates.length,
    period === "All" ? estimates.length : initial,
    period,
  );
  const latest = estimates.at(-1);
  const plan = planAt(data, today);
  const current = plan?.static ? plan.burn : (latest.burn ?? plan?.burn);
  const rows = estimates
    .slice(zoom.start, zoom.start + zoom.count)
    .map((estimate) => {
      const date = estimate.date;
      const p = planAt(data, date),
        day = data.days[date];
      const burn = p?.static ? p.burn : (estimate.burn ?? p?.burn);
      const ref =
        view === "vs target" ? (p ? daily(p, date).kcal : null) : burn;
      const calories = date < today && complete(day) ? intake(day).kcal : null;
      return {
        date,
        calories,
        value:
          view === "Burn"
            ? burn
            : ref != null && calories != null
              ? calories - ref
              : null,
        holding: p?.static
          ? "Static"
          : estimate.held
            ? "Held"
            : estimate.burn
              ? "Adaptive"
              : "Starting estimate",
      };
    });
  const usable = rows.filter((x) => Number.isFinite(x.value));
  const observations =
    view === "Burn"
      ? usable.filter((r) => r.holding === "Adaptive" || r.holding === "Static")
      : usable;
  const avg = observations.length
    ? Math.round(
        observations.reduce((s, r) => s + r.value, 0) / observations.length,
      )
    : null;
  return (
    <Page back title="Energy balance">
      <Card>
        <CardTitle>Estimated maintenance</CardTitle>
        <T size={28} bold>
          {current ? Math.round(current) + " kcal/day" : "Waiting for data"}
        </T>
        <Hint>
          {plan?.static
            ? "Static program estimate"
            : latest.burn
              ? (latest.held
                  ? "Last reliable estimate · "
                  : "Updated through ") +
                label(latest.asOf, true) +
                " · " +
                latest.logCount +
                " complete days · " +
                latest.weightCount +
                " paired weigh-ins"
              : plan
                ? "Starting estimate from your plan"
                : "Set a goal for a starting estimate."}
        </Hint>
        {latest.held && !plan?.static && (
          <Hint>
            Held for reference. This may no longer reflect current maintenance.
            Weekly adjustments wait for fresh data.
          </Hint>
        )}
        {plan && (
          <T>
            {plan.mode} · {plan.kcal} kcal/day planned
            {plan.mode !== "Maintain" ? " · " + plan.rate + "% per week" : ""}
          </T>
        )}
        <Hint>
          The last seven days through yesterday need five complete days,
          including yesterday, and three with weigh-ins. Missing and partial
          days are excluded. A confirmed fast counts as zero.
        </Hint>
      </Card>
      {Object.values(data.days).some(
        (d) =>
          d.referenceBurn != null ||
          d.referenceTrend != null ||
          d.referenceGoals,
      ) && (
        <Btn onPress={() => open("ReferenceHistory")}>MacroFactor history</Btn>
      )}
      <Seg options={["Burn", "vs burn", "vs target"]} value={view} set={set} />
      <Card>
        <Hint>
          {view === "Burn"
            ? "Average maintenance for this range"
            : "Mean daily intake difference"}
        </Hint>
        <T bold size={28}>
          {avg == null
            ? "—"
            : (avg > 0 && view !== "Burn" ? "+" : "") + avg + " kcal"}
        </T>
        <ChartTouch zoom={zoom}>
          <Graph
            values={rows.map((r) => r.value)}
            height={150}
            color={view === "Burn" ? C.red : C.blue}
          />
        </ChartTouch>
        <Row>
          <Fill>
            <Hint>{label(rows[0].date, true)}</Hint>
          </Fill>
          <Hint>
            {rows.at(-1).date === today
              ? "Today"
              : label(rows.at(-1).date, true)}
          </Hint>
        </Row>
        <ZoomControls zoom={zoom} />
      </Card>
      <Seg
        options={["7D", "30D", "90D", "1Y", "All"]}
        value={period}
        set={(p) => {
          if (p === period) zoom.reset();
          select(p);
        }}
      />
      <Hint>
        Averages exclude held and starting estimates. Intake comparisons use
        completed days through yesterday. The list shows up to 90 recent
        entries.
      </Hint>
      <Btn onPress={() => open("Review")}>Review weekly targets</Btn>
      {usable
        .slice(-90)
        .reverse()
        .map((r) => (
          <Card key={r.date}>
            <Row>
              <Fill>
                <T bold>{label(r.date)}</T>
              </Fill>
              <Hint>
                {view === "Burn" ? r.holding : round(r.calories) + " eaten"}
              </Hint>
              <T bold>{Math.round(r.value)} kcal</T>
            </Row>
          </Card>
        ))}
    </Page>
  );
}
export function More() {
  const {
    data,
    change,
    open,
    confirm,
    home,
    setPlate,
    setDate,
    today,
    notify,
  } = useApp();
  async function replace(s) {
    validate(s);
    await autoSync.disable();
    change(s);
    setPlate([]);
    setDate(today);
    home(0);
  }
  return (
    <Page title="More">
      <Card>
        <Row>
          <Ring size={62} value={1}>
            <T bold size={22}>
              P
            </T>
          </Ring>
          <Fill>
            <CardTitle>Pace Nutrition</CardTitle>
            <Hint>Personal · local storage</Hint>
          </Fill>
        </Row>
      </Card>
      <H>Preferences</H>
      <Card>
        <T bold>Weight display</T>
        <Seg
          options={["Kilograms", "Pounds"]}
          value={data.lbs ? "Pounds" : "Kilograms"}
          set={(x) => change({ lbs: x === "Pounds" })}
        />
        <Hint>
          Goal setup uses kilograms and centimeters. Weigh-ins use your
          selection.
        </Hint>
      </Card>
      <Card>
        <Menu icon={Goal} title="Goal & program" onPress={() => open("Goal")} />
        <HealthMenu />
        <Menu
          icon={Scale}
          title="Scale Weight"
          sub="Chart and full history"
          onPress={() => open("ScaleHistory")}
        />
        <Menu
          icon={Activity}
          title="Weight Trend"
          onPress={() => open("History")}
        />
        <Menu
          icon={ChefHat}
          title="My food library"
          sub={data.foods.length + " foods and recipes"}
          onPress={() => open("Library")}
        />
        <Menu
          icon={CalendarDays}
          title="Weekly reviews"
          onPress={() => open("Review")}
        />
      </Card>
      <Card>
        <Menu
          icon={NotebookPen}
          title="Nutrition history"
          sub="Review complete and incomplete days"
          onPress={() => open("NutritionHistory")}
        />
      </Card>
      <H>Data management</H>
      <Card>
        <Menu
          icon={Upload}
          title="Import from Excel"
          sub="MacroFactor nutrition and weight history"
          onPress={() => open("ImportData")}
        />
      </Card>
      <Card>
        <Hint>
          Your backup contains private health data in plain JSON. Store it
          somewhere private. Uninstalling or clearing storage can erase local
          data.
        </Hint>
        <Menu
          icon={Download}
          title="Export backup"
          onPress={() => backup(data)}
        />
        <Menu
          icon={Upload}
          title="Restore backup"
          onPress={async () => {
            const s = await readBackup();
            if (s) {
              validate(s);
              confirm(
                "Turn off auto-sync and replace all local data with " +
                  s.foods.length +
                  " foods and " +
                  Object.keys(s.days).length +
                  " days?",
                () => replace(s),
              );
            }
          }}
        />
        <Menu
          icon={Trash2}
          color={C.red}
          title="Erase local data"
          onPress={() =>
            confirm(
              "Turn off auto-sync and permanently delete all entries, goals and foods on this device?",
              () => replace(empty()),
            )
          }
        />
      </Card>
      <Hint>
        Pace · Personal testing build. Coaching estimates are experimental. This
        app does not diagnose or treat medical conditions.
      </Hint>
    </Page>
  );
}
