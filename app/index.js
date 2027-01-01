import React, { useState, useEffect } from "react";
import {
  View,
  BackHandler,
  Platform,
  KeyboardAvoidingView,
  Keyboard,
  AppState,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import LayoutDashboard from "lucide-react-native/icons/layout-dashboard";
import Apple from "lucide-react-native/icons/apple";
import Plus from "lucide-react-native/icons/plus";
import Ellipsis from "lucide-react-native/icons/ellipsis";
import Waypoints from "lucide-react-native/icons/waypoints";
import Scale from "lucide-react-native/icons/scale";
import Search from "lucide-react-native/icons/search";
import ScanBarcode from "lucide-react-native/icons/scan-barcode";
import Zap from "lucide-react-native/icons/zap";
import CookingPot from "lucide-react-native/icons/cooking-pot";
import NotebookPen from "lucide-react-native/icons/notebook-pen";
import CalendarDays from "lucide-react-native/icons/calendar-days";
import X from "lucide-react-native/icons/x";
import { useStore } from "../storage/store";
import { watchWeights } from "../storage/autoSync";
import { today as localDay } from "../core/dates";
import { planAt, daily } from "../core/coach";
import { Context, C, Row, T, Tap, Card, Btn, Fill, Menu } from "../ui/kit";
import { BMREquation, ExpenditureSettings } from "../ui/ExpenditureSettings";
import { Energy } from "../ui/Expenditure";
import { Dashboard, Weight, More, Balance } from "../ui/Dashboard";
import { ScaleHistory } from "../ui/ScaleHistory";
import { History } from "../ui/History";
import {
  Log,
  Library,
  Editor,
  Serving,
  Plate,
  DayEdit,
  Scanner,
} from "../ui/Food";
import { Strategy, Goal, Review } from "../ui/Strategy";
import {
  ImportData,
  ReferenceHistory,
  NutrientSummary,
  NutritionHistory,
} from "../ui/ImportData";
import { Health } from "../ui/Health";
import { MealTools, DescribeMeal, SaveMeal } from "../ui/MealTools";
const screens = {
  MealTools,
  DescribeMeal,
  SaveMeal,
  ImportData,
  ReferenceHistory,
  NutrientSummary,
  NutritionHistory,
  Health,
  Energy,
  BMREquation,
  ExpenditureSettings,
  Balance,
  Weight,
  History,
  ScaleHistory,
  Library,
  Editor,
  Serving,
  Plate,
  DayEdit,
  Scanner,
  Goal,
  Review,
};
const tabs = [
  ["Dashboard", LayoutDashboard, Dashboard],
  ["Food Log", Apple, Log],
  ["Strategy", Waypoints, Strategy],
  ["More", Ellipsis, More],
];
function Shortcuts() {
  const { open, close } = React.useContext(Context);
  return (
    <View
      style={{
        position: "absolute",
        inset: 0,
        justifyContent: "flex-end",
        backgroundColor: "#0009",
      }}
    >
      <Tap label="Dismiss" onPress={close} style={{ flex: 1 }} />
      <Card
        style={{
          borderBottomLeftRadius: 0,
          borderBottomRightRadius: 0,
          paddingBottom: 23,
        }}
      >
        <Row>
          <Tap label="Dismiss shortcuts" onPress={close}>
            <X color={C.white} />
          </Tap>
          <T bold size={19}>
            Shortcuts
          </T>
        </Row>
        <Row>
          {[
            ["Weight", Scale, "Weight"],
            ["Search", Search, "Library"],
            ["Barcode", ScanBarcode, "Scanner"],
            ["Quick Add", Zap, "Editor", { quick: true }],
          ].map(([title, Icon, name, params]) => (
            <Fill key={title}>
              <Tap
                style={{ alignItems: "center", gap: 9, paddingVertical: 8 }}
                onPress={() => open(name, params, true)}
              >
                <Card style={{ borderRadius: 28, backgroundColor: C.field }}>
                  <Icon size={21} color={C.white} />
                </Card>
                <T size={12}>{title}</T>
              </Tap>
            </Fill>
          ))}
        </Row>
        <Menu
          icon={Apple}
          title="New Food"
          onPress={() => open("Editor", {}, true)}
        />
        <Menu
          icon={CookingPot}
          title="New Recipe"
          onPress={() => open("Editor", { recipeMode: true }, true)}
        />
        <Menu
          icon={NotebookPen}
          title="Edit Day"
          onPress={() => open("DayEdit", {}, true)}
        />
        <Menu
          icon={CalendarDays}
          title="Weekly check-in"
          onPress={() => open("Review", {}, true)}
        />
      </Card>
    </View>
  );
}
export default function Home() {
  const store = useStore(),
    { data, error } = store;
  const [today, clock] = useState(localDay),
    [date, setDate] = useState(localDay),
    [tab, go] = useState(0),
    [stack, nav] = useState([]),
    [message, msg] = useState(null),
    [plate, setPlate] = useState([]);
  const last = stack.at(-1);
  const failedCheck = React.useRef(null);
  const close = () => {
    Keyboard.dismiss();
    nav((s) => s.slice(0, -1));
  };
  const open = (name, params = {}, replace = false) => {
    Keyboard.dismiss();
    nav((s) => [
      ...(replace ? s.slice(0, -1) : s),
      { name, params, id: Date.now() },
    ]);
  };
  function home(i) {
    Keyboard.dismiss();
    nav([]);
    go(i);
  }
  function run(fn) {
    try {
      Promise.resolve(fn?.()).catch((e) => msg({ text: e.message }));
    } catch (e) {
      msg({ text: e.message });
    }
  }
  useEffect(() => {
    store.init();
  }, []);
  const loaded = !!data;
  // Apply only in the foreground, after edits and modal decisions are closed.
  // Read the live store at execution time so sync or a second effect cannot
  // overwrite a newer plan. No native background scheduling is required.
  useEffect(() => {
    if (
      !data?.autoReview ||
      last ||
      message ||
      (failedCheck.current?.data === data &&
        failedCheck.current.today === today)
    )
      return;
    let timer;
    function schedule(status) {
      clearTimeout(timer);
      if (status === "active")
        timer = setTimeout(() => {
          if (AppState.currentState !== "active" || localDay() !== today)
            return;
          try {
            const entry = useStore.getState().checkIn(today, true, true);
            if (entry)
              msg({
                text:
                  entry.before === entry.after
                    ? "Weekly check-in finished. Your daily average stays at " +
                      entry.after +
                      " kcal."
                    : "Weekly check-in changed your daily average from " +
                      entry.before +
                      " to " +
                      entry.after +
                      " kcal. See Strategy for details or undo today.",
              });
          } catch (e) {
            // Do not retry a failed write in a loop.
            failedCheck.current = { data, today };
            msg({
              text: "Pace could not save your check-in. Review it manually in Strategy. Your targets are unchanged.",
            });
          }
        }, 2500);
    }
    schedule(AppState.currentState);
    const sub = AppState.addEventListener("change", schedule);
    return () => {
      clearTimeout(timer);
      sub.remove();
    };
  }, [data, today, last, message]);
  useEffect(() => {
    if (loaded) return watchWeights();
  }, [loaded]);
  useEffect(() => {
    const update = () => {
      const next = localDay();
      if (next !== today) {
        clock(next);
        setDate((d) => (d === today ? next : d));
      }
    };
    const id = setInterval(update, 30000),
      listener = AppState.addEventListener("change", update);
    return () => {
      clearInterval(id);
      listener.remove();
    };
  }, [today]);
  useEffect(() => {
    if (Platform.OS !== "android") return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (message) msg(null);
      else if (last) close();
      else if (tab) go(0);
      else return false;
      return true;
    });
    return () => sub.remove();
  }, [last, tab, message]);
  if (!data)
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: C.bg, padding: 30 }}>
        <T>{error ? "Could not open your data. " + error : "Opening Pace…"}</T>
      </SafeAreaView>
    );
  const plan = planAt(data, today),
    current = planAt(data, date);
  const ctx = {
    ...store,
    today,
    date,
    setDate,
    log: data.days[date] || { items: [] },
    plan,
    targets: current ? daily(current, date) : null,
    open,
    close,
    home,
    plate,
    setPlate,
    run,
    notify: (text) => msg({ text }),
    confirm: (text, action) => msg({ text, action }),
  };
  const Root = tabs[tab][2];
  const showHistory = ["History", "ScaleHistory"].includes(last?.name);
  return (
    <Context.Provider value={ctx}>
      <SafeAreaView style={{ flex: 1, backgroundColor: C.card }}>
        <StatusBar style="light" />
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          style={{
            flex: 1,
            width: "100%",
            maxWidth: 560,
            alignSelf: "center",
            backgroundColor: C.bg,
          }}
        >
          <Fill
            style={{
              display: !last || last.name === "Shortcuts" ? "flex" : "none",
            }}
          >
            <Root />
          </Fill>
          {stack.map((s) => {
            if (s.name === "Shortcuts") return <Shortcuts key={s.id} />;
            const Screen = screens[s.name];
            return (
              <Fill
                key={s.id}
                style={{ display: s === last ? "flex" : "none" }}
              >
                <Screen {...s.params} />
              </Fill>
            );
          })}
          {(!last || showHistory) && (
            <Row
              gap={0}
              style={{
                paddingVertical: 3,
                borderTopWidth: 1,
                borderColor: C.field,
                backgroundColor: C.card,
              }}
            >
              {[...tabs.slice(0, 2), null, ...tabs.slice(2)].map((t, i) => {
                if (!t)
                  return (
                    <Tap
                      label="Shortcuts"
                      key="add"
                      onPress={() => open("Shortcuts")}
                      style={{
                        backgroundColor: C.white,
                        borderRadius: 27,
                        padding: 8,
                      }}
                    >
                      <Plus color={C.bg} size={25} />
                    </Tap>
                  );
                const [name, Icon] = t,
                  index = tabs.indexOf(t),
                  color = index === tab ? C.green : C.muted;
                return (
                  <Tap
                    key={name}
                    selected={index === tab}
                    onPress={() => home(index)}
                    style={{
                      flex: 1,
                      alignItems: "center",
                      gap: 5,
                      paddingVertical: 3,
                    }}
                  >
                    <Icon color={color} size={21} />
                    <T bold size={11} color={color}>
                      {name}
                    </T>
                  </Tap>
                );
              })}
            </Row>
          )}
          {message && (
            <View
              style={{
                position: "absolute",
                inset: 0,
                backgroundColor: "#000b",
                justifyContent: "center",
                padding: 24,
              }}
            >
              <Card>
                <T size={16}>{message.text}</T>
                <Row>
                  <Btn style={{ flex: 1 }} onPress={() => msg(null)}>
                    {message.action ? "Cancel" : "OK"}
                  </Btn>
                  {message.action && (
                    <Btn
                      primary
                      style={{ flex: 1 }}
                      onPress={() => {
                        msg(null);
                        run(message.action);
                      }}
                    >
                      Confirm
                    </Btn>
                  )}
                </Row>
              </Card>
            </View>
          )}
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Context.Provider>
  );
}
