import React, { useState } from "react";
import { View } from "react-native";
import { ZoomSeries } from "./ChartZoom";
import Target from "lucide-react-native/icons/goal";
import Activity from "lucide-react-native/icons/activity";
import CheckCircle2 from "lucide-react-native/icons/check-circle-2";
import {
  Page,
  CardTitle,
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
  Field,
  Seg,
  Bar,
  Ring,
  fmt,
  round,
  useApp,
} from "./kit";
import { shift, label, week, range } from "../core/dates";
import {
  startBurn,
  maintenanceHistory,
  fixedAt,
  setMode,
  pace,
  budget,
  eta,
  trend,
  review,
  daily,
  macroTargets,
} from "../core/coach";
import { checkInStatus, automaticCheck, undoAutomatic } from "../core/checkIn";
import { expenditure } from "../core/expenditure";
import { number } from "../core/food";
const weekdays = ["M", "T", "W", "T", "F", "S", "S"];
function Program({ p }) {
  return (
    <ZoomSeries controls values={week(p.start)}>
      {(dates, offset) => (
        <Row gap={5}>
          {dates.map((d, i) => {
            const m = daily(p, d);
            return (
              <Fill key={d} style={{ gap: 4, alignItems: "center" }}>
                <View
                  style={{
                    backgroundColor: C.blue,
                    borderRadius: 16,
                    width: "100%",
                    paddingVertical: 5,
                  }}
                >
                  <T
                    size={11}
                    color={C.bg}
                    style={{ textAlign: "center" }}
                    bold
                  >
                    {m.kcal}
                  </T>
                </View>
                <View style={{ width: "100%", height: 154, gap: 3 }}>
                  {[
                    [m.protein, C.red, "P", 4],
                    [m.fat, C.yellow, "F", 9],
                    [m.carbs, C.green, "C", 4],
                  ].map(([v, color, k, mul]) => (
                    <View
                      key={k}
                      style={{
                        backgroundColor: color,
                        flex: v * mul,
                        minHeight: 23,
                        justifyContent: "center",
                        alignItems: "center",
                        borderRadius: 5,
                      }}
                    >
                      <T size={10} color={C.bg} bold>
                        {v}
                        {k}
                      </T>
                    </View>
                  ))}
                </View>
                <Hint>{weekdays[i + offset]}</Hint>
              </Fill>
            );
          })}
        </Row>
      )}
    </ZoomSeries>
  );
}
export function Strategy() {
  const {
    plan: p,
    data,
    open,
    today,
    change,
    confirm,
    undoCheckIn,
    home,
    setDate,
  } = useApp();
  const kg = trend(data.days, today, 1)[0].value || p?.weight;
  const status = checkInStatus(data, today);
  const { wait } = status;
  const fixed = fixedAt(data, today) != null;
  const maintenance = React.useMemo(
    () => expenditure(data, today, false, 1)[0],
    [data.days, data.plans, data.expenditureSettings, today],
  );
  const pending = React.useMemo(
    () => (data.autoReview ? automaticCheck(data, today) : null),
    [data, today],
  );
  const previous = data.reviews.at(-1);
  const missing = status.incomplete?.at(-1);
  function toggleAuto() {
    if (data.autoReview) change({ autoReview: false });
    else
      confirm(
        "Allow Pace to apply eligible weekly proposals while the app is open? Your daily average can change by up to 100 kcal each week, starting today if due. You can undo a change the same day in Strategy.",
        () => change({ autoReview: true }),
      );
  }
  const days = p ? eta(kg, p) : null;
  return (
    <Page title="Strategy">
      <Card>
        <Ring size={152} value={(7 - wait) / 7}>
          <T bold size={24}>
            {p
              ? wait
                ? wait + (wait === 1 ? " day" : " days")
                : "Review"
              : "Start"}
          </T>
          <Hint>{p ? "weekly check-in" : "your plan"}</Hint>
        </Ring>
        <Btn primary onPress={() => open(p ? "Review" : "Goal")}>
          {p ? "Weekly check-in" : "Set up my plan"}
        </Btn>
      </Card>
      {p && (
        <>
          <Card>
            <Row>
              <Fill>
                <CardTitle>Weekly adjustments</CardTitle>
              </Fill>
              <Btn
                small
                onPress={toggleAuto}
                disabled={fixed && !data.autoReview}
              >
                {data.autoReview ? "Turn off" : "Enable auto"}
              </Btn>
            </Row>
            <T bold>
              {fixed
                ? "Paused · Static mode"
                : data.autoReview
                  ? "Automatic"
                  : "Manual approval"}
            </T>
            <Hint>
              {fixed
                ? "Switch to Dynamic under Expenditure settings to resume."
                : data.autoReview
                  ? pending.reason ||
                    "Ready to apply when you return to a main tab."
                  : "Check-ins are available every seven days. Enable auto to apply high-confidence changes when Pace is open."}
            </Hint>
            <Hint>
              {status.logged}/7 complete days · {status.weighed} paired weights
              through yesterday
            </Hint>
            {missing && !fixed && (
              <Btn
                small
                onPress={() => {
                  setDate(missing);
                  home(1);
                }}
              >
                Review food log · {label(missing)}
              </Btn>
            )}
            {previous?.automatic && (
              <>
                <T bold>
                  {previous.undone ? "Undone" : "Automatic check-in"} ·{" "}
                  {label(previous.date)}
                </T>
                <Hint>
                  {previous.before} → {previous.after} kcal/day
                </Hint>
              </>
            )}
            {undoAutomatic(data, today) && (
              <Btn
                onPress={() =>
                  confirm(
                    "Restore your previous targets and turn off automatic changes?",
                    () => undoCheckIn(today),
                  )
                }
              >
                Undo today's change
              </Btn>
            )}
          </Card>
          <Card onPress={() => open("Energy")}>
            <CardTitle>Estimated maintenance</CardTitle>
            <T bold size={24}>
              {maintenance.value == null
                ? "Waiting for data"
                : Math.round(maintenance.value) + " kcal/day"}
            </T>
            <Hint>
              {maintenance.status}
              {maintenance.asOf && !fixed
                ? " · Logs through " + label(maintenance.asOf, true)
                : ""}
            </Hint>
            <Hint>
              Daily target · {daily(p, today).kcal} kcal today · {p.kcal} kcal
              on average
            </Hint>
          </Card>
          <H>In progress</H>
          <Card>
            <CardTitle>Weekly program</CardTitle>
            <Hint>
              {label(p.start, true)} – Now · {p.kcal * 7} kcal / week
            </Hint>
            <Program p={p} />
            <Btn onPress={() => open("Goal", { edit: true })}>Edit program</Btn>
          </Card>
          <Card>
            <CardTitle>{p.mode} weight</CardTitle>
            <Row>
              <Fill>
                <Hint>Goal weight</Hint>
                <T bold size={20}>
                  {fmt(p.target, data.lbs)}
                </T>
              </Fill>
              <Fill>
                <Hint>Weekly pace</Hint>
                <T bold size={20}>
                  {p.mode === "Maintain" ? "Maintain" : p.rate + "%"}
                </T>
              </Fill>
              <Fill>
                <Hint>Per week</Hint>
                <T bold size={17}>
                  {fmt(pace(kg, p), data.lbs)}
                </T>
              </Fill>
            </Row>
            <Hint>
              {days == null
                ? "Maintenance band · ±0.7 kg"
                : days === 0
                  ? "Goal reached · review your plan"
                  : "At planned pace · " + label(shift(today, days), true)}
            </Hint>
            <Bar
              value={
                p.target === p.weight
                  ? 1
                  : (kg - p.weight) / (p.target - p.weight)
              }
              color={C.green}
            />
            <Btn onPress={() => open("Goal")}>New goal</Btn>
          </Card>
          <H>Program history</H>
          {[...data.plans].reverse().map((x, i) => (
            <Card key={i}>
              <T bold>
                {x.mode} · {fmt(x.target, data.lbs)} · {x.kcal} kcal/day
              </T>
              <Hint>
                {label(x.start, true)} · {x.source || "Set manually"}
              </Hint>
            </Card>
          ))}
        </>
      )}
    </Page>
  );
}
export function Goal({ edit }) {
  const { data, plan, today, change, home } = useApp();
  const latest = React.useMemo(
    () => maintenanceHistory(data.days, today, 1, data)[0],
    [data.days, data.plans, data.expenditureSettings, today],
  );
  const fixed = fixedAt(data, today);
  const w = trend(data.days, today, 1)[0].value || plan?.weight;
  const [step, next] = useState(edit ? 1 : 0);
  const [form, set] = useState({
    mode: plan?.mode || "Maintain",
    weight: w ? round(w) : "",
    age: plan?.age || "",
    height: plan?.height || "",
    sex: plan?.sex || "Female",
    activity: data.expenditureSettings?.bmr?.activity ?? plan?.activity ?? 1.4,
    manual:
      fixed ??
      (!latest.burn ? data.expenditureSettings?.initial : null) ??
      plan?.manual ??
      "",
    target: plan?.target || "",
    rate: plan?.rate || 0.25,
    protein: plan?.protein || "",
    split: plan?.split || 60,
    custom: edit ? plan.kcal : "",
    extra: edit ? plan.offsets[5] : 0,
    method: fixed != null ? "Static" : "Adaptive",
    eligible: !!plan,
  });
  const update = (k, v) => set((f) => ({ ...f, [k]: v }));
  const field = (k, title, placeholder) => (
    <Field
      title={title}
      placeholder={placeholder}
      value={form[k]}
      num
      set={(v) => update(k, v)}
    />
  );
  function make() {
    if (!form.eligible)
      throw Error("Confirm eligibility before using coaching.");
    const weight = number(form.weight, 35, 300),
      age = number(form.age, 18, 100),
      height = number(form.height, 120, 230);
    const { mode, sex, activity } = form;
    const manual = form.manual ? number(form.manual, 1200, 6000) : null;
    const useHistory =
      !manual && form.method === "Adaptive" && latest.burn && !latest.held;
    const burn = useHistory
      ? latest.burn
      : startBurn({
          ...data.expenditureSettings?.bmr,
          weight,
          age,
          height,
          sex,
          activity,
          manual,
        });
    const target =
      mode === "Maintain"
        ? number(form.target || weight, 35, 300)
        : number(form.target, 35, 300);
    if (
      (mode === "Gain" && target <= weight) ||
      (mode === "Lose" && target >= weight)
    )
      throw Error("Check that your target matches the goal direction.");
    if (Math.min(target, weight) / (height / 100) ** 2 < 18.5)
      throw Error(
        "Coaching unavailable for this weight and height. Seek individual guidance.",
      );
    const rate =
      mode === "Maintain"
        ? 0
        : number(form.rate, 0.05, mode === "Gain" ? 0.5 : 0.75);
    const kcal = form.custom
      ? number(form.custom, 1500, 5000)
      : budget(burn, weight, { target, mode, rate });
    const protein = Math.round(
      form.protein ? number(form.protein, 1, 400) : weight * 1.6,
    );
    const split = number(form.split, 20, 75);
    const bonus = number(form.extra || 0, 0, 1000);
    if (!Number.isInteger(bonus) || bonus % 5 !== 0)
      throw Error("Use a weekend increase in multiples of 5.");
    const offsets = [
      (-2 * bonus) / 5,
      (-2 * bonus) / 5,
      (-2 * bonus) / 5,
      (-2 * bonus) / 5,
      (-2 * bonus) / 5,
      bonus,
      bonus,
    ];
    if (
      kcal - (bonus * 2) / 5 < 1500 ||
      kcal + bonus > 5000 ||
      protein * 4 > (kcal - (bonus * 2) / 5) * 0.45
    )
      throw Error(
        "Outside preview limits. Check your energy, protein and weekend settings.",
      );
    return {
      start: today,
      mode,
      weight,
      age,
      height,
      sex,
      activity,
      manual,
      burn,
      target,
      rate,
      kcal: Math.round(kcal),
      protein,
      split,
      offsets,
      static: form.method === "Static",
      source: edit ? "Program edit" : "New goal",
    };
  }
  let result = null;
  try {
    result = make();
  } catch {}
  function proceed() {
    if (step === 0) {
      number(form.weight, 35, 300);
      number(form.age, 18, 100);
      number(form.height, 120, 230);
      if (!form.eligible) throw Error("Confirm eligibility to continue.");
      next(1);
      return;
    }
    const p = make();
    if (step === 1) {
      next(2);
      return;
    }
    const days = { ...data.days };
    if (!days[today]?.weight && !w)
      days[today] = { items: [], ...days[today], weight: p.weight };
    change({
      plans: [...data.plans, p],
      autoReview: false,
      days,
      ...(data.expenditureSettings?.modes?.length
        ? {
            expenditureSettings: setMode(
              data.expenditureSettings,
              today,
              p.static ? Math.round(p.burn) : null,
            ),
          }
        : {}),
    });
    home(2);
  }
  const days = result ? eta(result.weight, result) : null;
  return (
    <Page
      key={step}
      back={step ? () => next(step - 1) : true}
      title={edit ? "Edit program" : "Set your goal"}
      footer={
        <Btn primary onPress={proceed}>
          {step === 2 ? "Save program" : "Next"}
        </Btn>
      }
    >
      <Bar color={C.green} value={(step + 1) / 3} />
      {step === 0 && (
        <>
          <H>What is your goal?</H>
          <Seg
            options={["Lose", "Maintain", "Gain"]}
            value={form.mode}
            set={(v) => {
              update("mode", v);
              update("target", "");
            }}
          />
          <Card>
            {field("weight", "Starting weight (kg)")}
            {field("height", "Height (cm)")}
            {field("age", "Age in years")}
            <Hint>Sex coefficient for the initial estimate</Hint>
            <Seg
              options={["Female", "Male"]}
              value={form.sex}
              set={(v) => update("sex", v)}
            />
          </Card>
          <H>Usual activity</H>
          <Seg
            options={["Low", "Light", "Active", "High"]}
            value={
              ["Low", "Light", "Active", "High"][
                [1.2, 1.4, 1.6, 1.8].indexOf(form.activity)
              ]
            }
            set={(v) =>
              update(
                "activity",
                [1.2, 1.4, 1.6, 1.8][
                  ["Low", "Light", "Active", "High"].indexOf(v)
                ],
              )
            }
          />
          <Hint>
            Experimental estimates for adults only. Avoid automated coaching
            during pregnancy, breastfeeding, eating disorder recovery or
            medically managed diets. Ask a qualified clinician for individual
            guidance.
          </Hint>
          <Btn
            primary={form.eligible}
            onPress={() => update("eligible", !form.eligible)}
          >
            {form.eligible
              ? "✓ Eligible for this preview"
              : "I am 18+ and these exclusions do not apply"}
          </Btn>
        </>
      )}
      {step === 1 && (
        <>
          <H>{form.mode} weight</H>
          {field(
            "target",
            "Target weight (kg)",
            form.mode === "Maintain" ? String(form.weight) : "",
          )}
          {form.mode !== "Maintain" &&
            field("rate", "Weekly pace (% body weight)")}
          {result && (
            <Card>
              <Hint>Daily budget · initial estimate</Hint>
              <T bold color={C.green} size={28}>
                {result.kcal} kcal
              </T>
              <Hint>
                {days == null
                  ? "Maintenance band · ±0.7 kg"
                  : Math.round(pace(result.weight, result) * 100) / 100 +
                    " kg / week · projected " +
                    label(shift(today, days), true)}
              </Hint>
            </Card>
          )}
          <Seg
            options={["Adaptive", "Static"]}
            value={form.method}
            set={(v) => update("method", v)}
          />
          <Hint>
            Adaptive offers weekly proposals. Static holds your budget. Blank
            expenditure uses fresh logs when available, otherwise your{" "}
            {data.expenditureSettings?.bmr?.equation ?? "MacroFactor Equation"}{" "}
            estimate and selected activity.
          </Hint>
          {field("manual", "Starting expenditure (optional kcal/day)")}
          {field("custom", "Budget override (optional kcal/day)")}
          {field(
            "protein",
            "Protein (g/day)",
            Math.round(Number(form.weight) * 1.6) + "",
          )}
          {field("split", "Carb share of remaining energy (%)")}
          {field("extra", "Extra kcal per weekend day")}
          <Hint>
            Weekend increases are balanced across Monday to Friday. These are
            experimental planning settings.
          </Hint>
        </>
      )}
      {step === 2 && result && (
        <>
          <H>Review your plan</H>
          <Card>
            <T bold size={22}>
              {result.mode} · {result.target} kg
            </T>
            <T>
              {result.rate}% per week · {result.kcal} kcal daily average
            </T>
            <Hint>
              Estimated maintenance {result.burn} kcal/day · {form.method}
              {!result.manual && !result.static && latest.burn && !latest.held
                ? " · From complete days"
                : ""}
            </Hint>
            <Program p={result} />
          </Card>
          <Hint>
            This replaces your active program from today. Automatic changes
            start off. Enable them in Strategy after saving.
          </Hint>
        </>
      )}
    </Page>
  );
}
export function Review() {
  const { data, plan, today, checkIn, close, open, confirm } = useApp();
  const r = review(data, today);
  function decide(accept) {
    checkIn(today, accept, false, r.next);
    close();
  }
  return (
    <Page back title="Weekly check-in">
      <Card>
        <Hint>Last 7 days · through yesterday</Hint>
        <T bold size={24}>
          {r.reason ? "Holding" : "Ready to review"}
        </T>
        <Hint>
          {r.reason || "Compare your recent pace and intake with your plan."}
        </Hint>
        <Row>
          <Fill>
            <T>
              {label(r.start)} to {label(r.end)}
            </T>
          </Fill>
          <Hint>{r.weightCount} paired weights</Hint>
        </Row>
        <Hint>
          {r.logCount} of 7 food days complete. Partial and missing days are
          excluded.
        </Hint>
      </Card>
      {!!r.average && (
        <Card>
          <T bold>Average intake · {Math.round(r.average)} kcal</T>
          <T>Observed pace · {Math.round(r.rate * 100) / 100} kg/week</T>
          {!r.reason && (
            <>
              <T>Planned pace · {Math.round(r.desired * 100) / 100} kg/week</T>
              <T>Weighted intake · {Math.round(r.weightedIntake)} kcal/day</T>
              <Hint>
                Recent complete days count more. Yesterday has twice the weight
                of the first day. Pace uses smoothed weight change to estimate
                maintenance.
              </Hint>
              <Hint>
                The Expenditure chart adapts over time. This check-in uses only
                the last seven days.
              </Hint>
              <T>7-day expenditure · {Math.round(r.burn)} kcal/day</T>
            </>
          )}
        </Card>
      )}
      {!plan && (
        <Btn primary onPress={() => open("Goal")}>
          Set up a goal
        </Btn>
      )}
      {!r.reason && (
        <>
          <Card>
            <Hint>Daily average · current → proposed</Hint>
            <T size={26} bold>
              {plan.kcal} → {r.next} kcal
            </T>
            <Hint>
              {r.next * 7} kcal per week · {r.delta > 0 ? "+" : ""}
              {r.delta} kcal/day.
            </Hint>
            <Hint>
              {Math.abs(r.rate - r.desired) < 0.005
                ? "Your weight change matches your goal."
                : plan.mode === "Gain"
                  ? r.rate < r.desired
                    ? "You gained less than planned."
                    : "You gained faster than planned."
                  : plan.mode === "Lose"
                    ? r.rate > r.desired
                      ? "You lost less than planned."
                      : "You lost faster than planned."
                    : "Your weight is drifting from the planned pace."}{" "}
              {Math.abs(r.average - plan.kcal) >= 40 &&
                "Your logged intake averaged " +
                  Math.round(Math.abs(r.average - plan.kcal)) +
                  " kcal/day " +
                  (r.average > plan.kcal ? "above" : "below") +
                  " your target. "}
              Your estimated maintenance and goal pace give a budget of{" "}
              {r.proposal} kcal/day.
            </Hint>
            <Hint>
              {r.confidence} confidence based on logging coverage, weigh-in
              spacing and sensitivity to individual readings.{" "}
              {r.conflict
                ? "Your logged intake suggests a target change opposite to what your progress needs. Keep your current target and check your logs before the next review."
                : r.delta === 0
                  ? "The budget is within 40 kcal of your target, so it stays the same."
                  : "Pace applies " +
                    r.fraction * 100 +
                    "% of the difference between your target and this budget, capped at 100 kcal/day."}
            </Hint>
            <Hint>
              A single week can reflect temporary fluctuations. Review the
              estimate before accepting.
            </Hint>
            <Macros values={macroTargets(r.next, plan)} />
          </Card>
          <Hint>
            Experimental estimate. Review with care. Decisions apply from today
            and remain in history.
          </Hint>
          <Btn
            primary
            onPress={() =>
              confirm("Apply this proposed program today?", () => decide(true))
            }
          >
            Accept targets
          </Btn>
          <Btn
            onPress={() =>
              confirm("Keep this budget for another week?", () => decide(false))
            }
          >
            Keep current
          </Btn>
        </>
      )}
      <H>Past decisions</H>
      {!data.reviews.length && <Hint>No reviews yet</Hint>}
      {[...data.reviews].reverse().map((x) => (
        <Card key={x.date}>
          <T bold>
            {label(x.date, true)} ·{" "}
            {x.undone
              ? "Undone"
              : x.automatic
                ? "Automatic"
                : x.accepted
                  ? "Accepted"
                  : "Kept current"}
          </T>
          <Hint>
            {x.before} → {x.after} kcal/day
          </Hint>
          {x.automatic && x.evidence && (
            <Hint>
              {x.evidence.logCount} complete days · {x.evidence.weightCount}{" "}
              weights · {Math.round(x.evidence.rate * 100) / 100} kg/week vs{" "}
              {Math.round(x.evidence.desired * 100) / 100} planned · weekly
              expenditure {Math.round(x.evidence.burn)} kcal/day · longer
              estimate {x.evidence.maintenance} kcal/day
            </Hint>
          )}
        </Card>
      ))}
    </Page>
  );
}
