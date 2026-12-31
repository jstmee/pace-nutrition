import React, { useState } from "react";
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
import { shift, week, weekday, range, label, validDay } from "../core/dates";
import { trend, analyze, planAt, daily, eta, pace } from "../core/coach";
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
          style={{ borderRadius: 28, backgroundColor: C.field, padding: 14 }}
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
        style={{ padding: 12 }}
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
      <Graph values={values} height={48} color={color} />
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
  const values = intake(log),
    curve = trend(data.days, today, 14),
    current = curve.at(-1).value;
  const info = analyze(data.days, shift(today, -1));
  const energy =
    info.reason || plan?.static ? plan?.burn : Math.round(info.burn);
  const days = week(date),
    recent = range(today, 7);
  return (
    <Page
      title="DASHBOARD"
      right={
        <Tap label="Log weight" onPress={() => open("Weight")}>
          <Row>
            <Scale size={18} color={C.green} />
            <T color={C.green} bold>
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
            <T size={19} bold>
              Set your pace
            </T>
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
            <T bold size={18}>
              Weekly nutrition
            </T>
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
          title="Expenditure"
          subtitle={
            plan?.static
              ? "Static"
              : info.reason
                ? "Holding · estimate"
                : "21-day estimate"
          }
          values={recent.map((d) => {
            const e = analyze(data.days, shift(d, -1));
            return plan?.static ? plan.burn : e.reason ? null : e.burn;
          })}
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
          subtitle="Last 14 days"
          values={curve.map((t) => t.raw)}
          value={fmt(data.days[today]?.weight, data.lbs, true)}
          action={() => {
            selectDate(today);
            open("Weight");
          }}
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
export function Weight() {
  const { day, data, date, today, close, setDate, confirm } = useApp();
  const [d, select] = useState(date > today ? today : date);
  const factor = data.lbs ? 2.20462262 : 1;
  const [value, edit] = useState(
    data.days[d]?.weight ? String(round(data.days[d].weight * factor)) : "",
  );
  function pick(key) {
    select(key);
    edit(
      data.days[key]?.weight
        ? String(round(data.days[key].weight * factor))
        : "",
    );
  }
  function commit(weight) {
    day(d, { weight, healthTime: null });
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
      <H>Recent readings</H>
      {Object.keys(data.days)
        .filter((k) => data.days[k].weight)
        .sort()
        .reverse()
        .slice(0, 12)
        .map((k) => (
          <Card key={k} onPress={() => pick(k)}>
            <Row>
              <Fill>
                <T>{label(k, true)}</T>
                {!!data.days[k].healthTime && <Hint>Health Connect</Hint>}
              </Fill>
              <T bold>{fmt(data.days[k].weight, data.lbs)}</T>
            </Row>
          </Card>
        ))}
    </Page>
  );
}
export function Energy() {
  const { today, data, open } = useApp();
  const [period, select] = useState("30D"),
    [view, set] = useState("Burn");
  const rows = range(today, parseInt(period, 10)).map((date) => {
    const p = planAt(data, date),
      day = data.days[date];
    const estimate = analyze(data.days, shift(date, -1));
    const burn = p?.static ? p.burn : estimate.reason ? p?.burn : estimate.burn;
    const ref = view === "vs target" ? (p ? daily(p, date).kcal : null) : burn;
    const calories = complete(day) ? intake(day).kcal : null;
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
        : estimate.reason
          ? "Starting estimate"
          : "Adaptive",
    };
  });
  const usable = rows.filter((x) => Number.isFinite(x.value));
  const avg = usable.length
    ? Math.round(usable.reduce((s, r) => s + r.value, 0) / usable.length)
    : null;
  return (
    <Page back title="Energy balance">
      <Seg options={["Burn", "vs burn", "vs target"]} value={view} set={set} />
      <Card>
        <Hint>
          {view === "Burn"
            ? "Estimated daily expenditure"
            : "Mean daily intake difference"}
        </Hint>
        <T bold size={28}>
          {avg == null
            ? "—"
            : (avg > 0 && view !== "Burn" ? "+" : "") + avg + " kcal"}
        </T>
        <Graph
          values={rows.map((r) => r.value)}
          height={150}
          color={view === "Burn" ? C.red : C.blue}
        />
        <Row>
          <Fill>
            <Hint>{label(rows[0].date)}</Hint>
          </Fill>
          <Hint>Today</Hint>
        </Row>
      </Card>
      <Seg options={["7D", "30D", "90D"]} value={period} set={select} />
      <Hint>
        Differences use complete days only. Positive values mean above the
        selected reference. When there is insufficient history, the program
        estimate is shown.
      </Hint>
      <Btn onPress={() => open("Review")}>Review weekly targets</Btn>
      {usable.reverse().map((r) => (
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
export function ScaleHistory() {
  const { today, data, open, setDate } = useApp();
  const [period, choose] = useState("30D");
  const [endDate, setEndDate] = useState(null);
  const end = endDate || today;
  const length = Number(period.slice(0, -1));
  const curve = trend(data.days, end, length, today);
  const readings = Object.keys(data.days)
    .filter((date) => data.days[date].weight && date <= today)
    .sort();
  const older = readings.filter((date) => date < curve[0].date).at(-1);
  const newer = readings.find((date) => date > end);
  function showFrom(start) {
    const last = shift(start, length - 1);
    setEndDate(last >= today ? null : last);
  }
  return (
    <Page
      title="Scale Weight"
      back
      right={
        <Btn
          small
          onPress={() => {
            setDate(today);
            open("Weight");
          }}
        >
          + Weight
        </Btn>
      }
    >
      <Seg options={["7D", "30D", "90D", "365D"]} value={period} set={choose} />
      <Card>
        <Hint>{endDate ? label(end, true) : "Current trend"}</Hint>
        <T size={32} bold>
          {fmt(curve.at(-1).value, data.lbs, true)}
        </T>
        <Row>
          <T color={C.green} size={13}>
            ● Scale weight
          </T>
          <T color={C.purple} size={13}>
            ━ Weight trend
          </T>
        </Row>
        <Graph
          height={180}
          measurements={curve.map((x) => x.raw)}
          values={curve.map((x) => x.value)}
          color={C.purple}
        />
        <Row>
          <Fill>
            <Hint>{label(curve[0].date, true)}</Hint>
          </Fill>
          <Hint>{endDate ? label(end, true) : "Today"}</Hint>
        </Row>
      </Card>
      {(older || endDate) && (
        <Row>
          <Btn small disabled={!older} onPress={() => showFrom(readings[0])}>
            First
          </Btn>
          <Btn small disabled={!older} onPress={() => setEndDate(older)}>
            Older
          </Btn>
          <Btn small disabled={!newer} onPress={() => showFrom(newer)}>
            Newer
          </Btn>
          <Btn small disabled={!endDate} onPress={() => setEndDate(null)}>
            Today
          </Btn>
        </Row>
      )}
      <Hint>
        New weigh-ins can refine earlier trend estimates. Long gaps break the
        line. Tap a recorded day to edit it.
      </Hint>
      <Row>
        <Fill>
          <Hint>Date</Hint>
        </Fill>
        <Fill>
          <Hint>Scale</Hint>
        </Fill>
        <Fill>
          <Hint>Trend</Hint>
        </Fill>
      </Row>
      {curve
        .reverse()
        .filter((x) => x.raw)
        .map((x) => (
          <Card
            key={x.date}
            onPress={() => {
              setDate(x.date);
              open("Weight");
            }}
          >
            <Row>
              <Fill>
                <T>{label(x.date, true)}</T>
              </Fill>
              <Fill>
                <T>{fmt(x.raw, data.lbs, true)}</T>
              </Fill>
              <Fill>
                <T color={C.purple}>{fmt(x.value, data.lbs, true)}</T>
              </Fill>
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
    <Page title="MORE">
      <Card>
        <Row>
          <Ring size={62} value={1}>
            <T bold size={22}>
              P
            </T>
          </Ring>
          <Fill>
            <T size={20} bold>
              Pace Nutrition
            </T>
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
          icon={Activity}
          title="Weight history"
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
      <H>Data management</H>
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
