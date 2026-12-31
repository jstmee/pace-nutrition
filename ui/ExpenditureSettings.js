import React, { useState } from "react";
import {
  View,
  Modal,
  KeyboardAvoidingView,
  ScrollView,
  Platform,
} from "react-native";
import X from "lucide-react-native/icons/x";
import {
  Seg,
  Menu,
  Page,
  Card,
  Row,
  T,
  Fill,
  Hint,
  Btn,
  H,
  Field,
  Tap,
  C,
  useApp,
} from "./kit";
import { fixedAt, setMode, restingEnergy, startBurn } from "../core/coach";
import { validDay, label } from "../core/dates";

const method = "Estimation Method",
  start = "Calculation Start Date",
  mode = "Calculation Mode";
function Setting({ name, value, edit }) {
  return (
    <Row>
      <Fill>
        <T size={17}>{name}</T>
        <Hint>{value}</Hint>
      </Fill>
      <Tap
        label={"Edit " + name}
        onPress={() => edit(name)}
        style={{
          paddingVertical: 10,
          paddingHorizontal: 18,
          borderRadius: 26,
          backgroundColor: C.field,
        }}
      >
        <T bold>Edit</T>
      </Tap>
    </Row>
  );
}
function Choice({ name, description, onPress, active }) {
  return (
    <Tap
      label={name}
      onPress={onPress}
      selected={active}
      style={{ paddingVertical: 10 }}
    >
      <Row>
        <Fill>
          <T size={17}>{name}</T>
          <Hint>{description}</Hint>
        </Fill>
        <View
          style={{
            height: 23,
            width: 23,
            borderRadius: 12,
            borderWidth: active ? 8 : 2,
            borderColor: active ? C.white : C.muted,
          }}
        />
      </Row>
    </Tap>
  );
}
export function ExpenditureSettings({ initialEditor = null }) {
  const { data, change, today, close, open } = useApp();
  const config = data.expenditureSettings ?? { modes: [] };
  const fixed = fixedAt(data, today);
  const [editor, setEditor] = useState(initialEditor);
  const [custom, select] = useState(!!initialEditor);
  const [input, setInput] = useState("");
  function edit(name) {
    const value =
      name === mode ? fixed : name === start ? config.start : config.initial;
    setInput(String(value ?? ""));
    select(value != null);
    setEditor(name);
  }
  function dismiss() {
    if (initialEditor) close();
    else setEditor(null);
  }
  const date = editor === start;
  const valid =
    !custom ||
    (date
      ? validDay(input) && input >= "1900-01-01" && input <= today
      : /^[0-9]{4}$/.test(input) && +input >= 1200 && +input <= 6000);
  function save() {
    if (!valid) return;
    const value = custom ? +input : null;
    const next =
      editor === mode
        ? setMode(config, today, value)
        : date
          ? { ...config, start: custom ? input : null }
          : {
              ...config,
              initial: value,
              entered: custom ? (config.entered ?? today) : null,
            };
    change({ expenditureSettings: next });
    dismiss();
  }
  const choices =
    editor === mode
      ? [
          [
            "Dynamic (Recommended)",
            "Update expenditure from complete food logs and weigh-ins. Weekly proposals require your approval.",
          ],
          [
            "Static",
            "Use a fixed value from today. Pause expenditure updates and weekly proposals until you return to Dynamic.",
          ],
        ]
      : date
        ? [
            ["Default", "Use all available history."],
            [
              "Custom date",
              "Restart calculations on this date. Earlier logs stay saved.",
            ],
          ]
        : [
            [
              "Automatic",
              "Use your program estimate when available, or wait for sufficient logs.",
            ],
            [
              "Manual",
              "Start with your own estimate. Pace adapts it as you log food and weight.",
            ],
          ];
  return (
    <Page back title="Expenditure">
      <H>Initial Expenditure</H>
      <Card>
        <Setting
          name={method}
          edit={edit}
          value={config.initial ? config.initial + " kcal/day" : "Automatic"}
        />
        <View style={{ height: 1, backgroundColor: C.border }} />
        <Setting
          name={start}
          edit={edit}
          value={config.start ? label(config.start, true) : "Default"}
        />
        <Hint>
          Changing the starting value recalculates dynamic estimates from the
          start date. To restart from a held estimate, choose a more recent
          date.
        </Hint>
      </Card>
      <Card>
        <Menu
          title="BMR Equation"
          sub={config.bmr?.equation ?? "MacroFactor Equation"}
          onPress={() => open("BMREquation")}
        />
      </Card>
      <H>Expenditure Calculation</H>
      <Card>
        <Setting
          name={mode}
          edit={edit}
          value={fixed == null ? "Dynamic" : "Static · " + fixed + " kcal/day"}
        />
        <Hint>
          These settings do not change your saved calorie targets or imported
          history.
        </Hint>
      </Card>
      {!!editor && (
        <Modal
          visible
          transparent
          animationType="slide"
          onRequestClose={dismiss}
        >
          <KeyboardAvoidingView
            behavior={Platform.OS === "ios" ? "padding" : "height"}
            style={{
              flex: 1,
              justifyContent: "flex-end",
              backgroundColor: "#0009",
            }}
          >
            <View
              style={{
                backgroundColor: C.card,
                borderTopLeftRadius: 20,
                borderTopRightRadius: 20,
                maxHeight: "90%",
                padding: 16,
                paddingBottom: 32,
              }}
            >
              <View
                style={{
                  alignSelf: "center",
                  height: 4,
                  width: 48,
                  borderRadius: 3,
                  backgroundColor: C.border,
                  marginBottom: 16,
                }}
              />
              <Row>
                <Tap label="Cancel" style={{ padding: 8 }} onPress={dismiss}>
                  <X color={C.white} size={22} />
                </Tap>
                <Fill>
                  <T bold size={19} style={{ textAlign: "center" }}>
                    {editor}
                  </T>
                </Fill>
                <View style={{ width: 38 }} />
              </Row>
              <ScrollView
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{ gap: 12, paddingTop: 12 }}
              >
                {choices.map(([name, description], i) => (
                  <Choice
                    key={name}
                    name={name}
                    description={description}
                    onPress={() => select(!!i)}
                    active={custom === !!i}
                  />
                ))}
                {custom && (
                  <Field
                    title={
                      date
                        ? "Start date (YYYY-MM-DD)"
                        : editor === mode
                          ? "Static expenditure (kcal/day)"
                          : "Starting expenditure (kcal/day)"
                    }
                    num={!date}
                    placeholder={date ? today : "Enter kcal/day"}
                    value={input}
                    set={setInput}
                  />
                )}
                {!valid && (
                  <Hint>
                    {date
                      ? "Enter a valid date from 1900 through today."
                      : "Enter a whole number from 1,200 to 6,000 kcal/day."}
                  </Hint>
                )}
                <Btn primary disabled={!valid} onPress={save}>
                  Save
                </Btn>
              </ScrollView>
            </View>
          </KeyboardAvoidingView>
        </Modal>
      )}
    </Page>
  );
}

export function BMREquation() {
  const { data, plan, change, close } = useApp();
  const settings = data.expenditureSettings ?? { modes: [] };
  const [p, set] = useState(
    settings.bmr ?? {
      equation: "MacroFactor Equation",
      activity: plan?.activity ?? 1.4,
      lean: null,
      prior: null,
      exercise: "Unknown",
      athlete: "Unsure",
      progress: "Unsure",
    },
  );
  const update = (key, value) => set((prev) => ({ ...prev, [key]: value }));
  const needsLean = p.equation === "Cunningham";
  const lean = needsLean || p.lean ? Number(p.lean) : null;
  const prior = p.prior ? Number(p.prior) : null;
  const validLean =
    lean == null || (lean >= 1 && lean <= (plan?.weight ?? 300));
  const validPrior = prior == null || (prior >= 1 && prior <= 700);
  const profile = { ...p, lean, prior };
  const preview =
    validLean && validPrior && plan?.age && plan?.height
      ? { ...plan, ...profile, manual: null }
      : null;
  function save() {
    change({ expenditureSettings: { ...settings, bmr: profile } });
    close();
  }
  function segment(title, key, options) {
    return (
      <>
        <T bold>{title}</T>
        <Seg options={options} value={p[key]} set={(v) => update(key, v)} />
      </>
    );
  }
  const activities = ["Low", "Light", "Active", "Very active"];
  const factors = [1.2, 1.4, 1.6, 1.8];
  return (
    <Page
      back
      title="BMR Equation"
      footer={
        <Btn primary disabled={!validLean || !validPrior} onPress={save}>
          Save equation
        </Btn>
      }
    >
      <H>Calculation Method</H>
      <Card>
        {["MacroFactor Equation", "Cunningham"].map((name) => (
          <Choice
            key={name}
            name={name}
            active={p.equation === name}
            onPress={() => update("equation", name)}
            description={
              name === "Cunningham"
                ? "Uses lean body mass in kilograms."
                : "Uses the published 2024 equations. Without lean mass, Pace uses weight, height, age and sex from goal setup."
            }
          />
        ))}
        <Field
          num
          title={
            needsLean ? "Lean body mass (kg)" : "Lean body mass (kg, optional)"
          }
          value={p.lean}
          set={(v) => update("lean", v)}
        />
        {!needsLean && (
          <Hint>
            {p.athlete === "Yes"
              ? lean == null
                ? "Enter lean mass to use the athlete equation. Otherwise the height and weight equation applies."
                : "Using the athlete equation."
              : lean != null
                ? "Using the body composition equation."
                : "Using the height and weight equation."}
          </Hint>
        )}
        {!validLean && (
          <Hint>
            Enter lean mass in kg up to {plan?.weight ?? 300} kg. Use lean mass,
            excluding body fat.
          </Hint>
        )}
        {preview && (
          <>
            <T bold>
              Resting estimate · {Math.round(restingEnergy(preview))} kcal/day
            </T>
            <T>With activity · {startBurn(preview)} kcal/day</T>
          </>
        )}
        <Hint>
          Only used for a new starting estimate in goal setup. Changing this
          leaves existing targets and expenditure history unchanged.
        </Hint>
      </Card>
      <H>Activity and history</H>
      <Card>
        <T bold>Activity</T>
        <Seg
          options={activities}
          value={activities[factors.indexOf(p.activity)]}
          set={(v) => update("activity", factors[activities.indexOf(v)])}
        />
        <Hint>
          Choose total activity including exercise. The starting estimate uses a
          multiplier of {p.activity}.
        </Hint>
      </Card>
      <Card>
        <Hint>
          Exercise frequency is recorded separately. Choose athlete for at least
          seven hours of intense exercise per week. Sessions alone do not
          determine athlete status.
        </Hint>
        {segment("Exercise sessions per week", "exercise", [
          "Unknown",
          "0",
          "1–3",
          "4–6",
          "7+",
        ])}
        {segment("Athletic pursuits · Are you an athlete?", "athlete", [
          "Unsure",
          "Yes",
          "No",
        ])}
        <Field
          title="Highest prior weight (kg, optional)"
          num
          value={p.prior}
          set={(v) => update("prior", v)}
        />
        {!validPrior && (
          <Hint>Enter a weight from 1 to 700 kg or leave blank.</Hint>
        )}
        {segment("Prior progress · current weight trend", "progress", [
          "Unsure",
          "Losing",
          "Stable",
          "Gaining",
        ])}
        <Hint>
          The MacroFactor equations apply a 5% reduction for ongoing weight loss
          and 3% if current weight is more than 10% below your highest weight.
          Leave uncertain answers unset.
        </Hint>
      </Card>
    </Page>
  );
}
