import React, { useState, useRef } from "react";
import { View } from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import ScanBarcode from "lucide-react-native/icons/scan-barcode";
import Plus from "lucide-react-native/icons/plus";
import Apple from "lucide-react-native/icons/apple";
import ChefHat from "lucide-react-native/icons/chef-hat";
import Pencil from "lucide-react-native/icons/pencil";
import Star from "lucide-react-native/icons/star";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import CalendarDays from "lucide-react-native/icons/calendar-days";
import Utensils from "lucide-react-native/icons/utensils";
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
  Dates,
  Field,
  Seg,
  Bar,
  round,
  useApp,
  keys,
  names,
} from "./kit";
import { SearchBar, WeekStrip } from "./Dashboard";
import { label, now, validDay, shift } from "../core/dates";
import {
  uid,
  number,
  sum,
  scale,
  portion,
  intake,
  recipe,
  repeatFoods,
  plateTotal,
} from "../core/food";
import { logPlate, history, searchFoods, energy } from "../core/mealTools";
import { FoodShortcuts } from "./MealTools";
function desc(v) {
  return [
    round(v.kcal) + " kcal",
    round(v.protein) + "P",
    round(v.fat) + "F",
    round(v.carbs) + "C",
  ].join("  ");
}
function FoodRow({ food, values = food.values, caption, onPress, right }) {
  const Icon = food.ingredients || food.brand === "Recipe" ? ChefHat : Apple;
  return (
    <Row>
      <Fill>
        <Tap onPress={onPress} style={{ paddingVertical: 7 }}>
          <Row>
            <Icon color={Icon === ChefHat ? C.yellow : C.green} size={22} />
            <Fill style={{ gap: 4 }}>
              <T bold>{food.name}</T>
              <T color={C.muted} size={12}>
                {desc(values)}
              </T>
              <T color={C.muted} size={12}>
                {caption ||
                  [food.brand, food.base + " " + food.unit]
                    .filter(Boolean)
                    .join(" · ")}
              </T>
            </Fill>
          </Row>
        </Tap>
      </Fill>
      {right}
    </Row>
  );
}
export function Log() {
  const { data, date, today, log, targets, open, day, setPlate, plate } =
    useApp();
  const previous = data.days[shift(date, -1)];
  const canRepeat =
    previous?.items?.length > 0 &&
    !previous.override &&
    previous.status !== "fast";
  const total = intake(log);
  const remaining = targets ? round(targets.kcal - total.kcal) : null;
  function copy(items) {
    setPlate([...plate, ...items]);
    open("Plate");
  }
  const groups = {};
  for (const item of [...log.items].sort((a, b) =>
    a.time.localeCompare(b.time),
  )) {
    const h = item.time.slice(0, 2);
    (groups[h] ??= []).push(item);
  }
  return (
    <Page
      title={
        date === today
          ? "Today"
          : date === shift(today, -1)
            ? "Yesterday"
            : label(date)
      }
      right={
        <Btn small onPress={() => open("DayEdit")}>
          Edit day
        </Btn>
      }
      footer={<SearchBar />}
    >
      <Dates />
      <WeekStrip />
      <Card>
        <Row>
          <Fill>
            <CardTitle>{round(total.kcal)} kcal logged</CardTitle>
          </Fill>
          {remaining != null && (
            <T color={C.secondary}>
              {Math.abs(remaining)} kcal {remaining < 0 ? "over" : "left"}
            </T>
          )}
        </Row>
        <Macros values={total} targets={targets} />
        {log.override && <Hint>Daily totals replace itemized intake.</Hint>}
      </Card>
      {log.override && (
        <Card>
          <CardTitle>Daily totals</CardTitle>
          <Hint>
            {log.status === "complete"
              ? date === today
                ? "Finished. Included in tomorrow’s estimates."
                : "Included in maintenance estimates."
              : "Excluded from maintenance until you finish this day."}
          </Hint>
          {Object.keys(log.override).length > 4 && (
            <Btn onPress={() => open("NutrientSummary")}>View nutrients</Btn>
          )}
          <Btn onPress={() => open("DayEdit")}>Edit daily totals</Btn>
        </Card>
      )}
      {date <= today && (
        <Row>
          <Fill>
            <Hint>
              {log.status === "fast"
                ? "Confirmed fast"
                : log.status === "complete"
                  ? date === today
                    ? "Finished · counts tomorrow"
                    : "Included in reviews"
                  : "Incomplete · excluded from reviews"}
            </Hint>
          </Fill>
          {(log.items.length > 0 || log.override) && (
            <Btn
              small
              disabled={log.status !== "complete" && total.kcal <= 0}
              onPress={() =>
                day(date, {
                  status: log.status === "complete" ? "partial" : "complete",
                })
              }
            >
              {log.status === "complete" ? "Reopen" : "Finish day"}
            </Btn>
          )}
        </Row>
      )}
      <Row>
        <Btn style={{ flex: 1 }} small onPress={() => open("DescribeMeal")}>
          Describe meal
        </Btn>
        <Btn style={{ flex: 1 }} small onPress={() => open("MealTools")}>
          Food tools
        </Btn>
      </Row>
      {data.journal?.planned?.[date] && (
        <Btn onPress={() => open("MealTools", { initial: "Plan" })}>
          View planned foods · {data.journal.planned[date].length}
        </Btn>
      )}
      {canRepeat && (
        <Btn onPress={() => copy(repeatFoods(previous))}>
          Copy previous day to plate
        </Btn>
      )}
      {!log.items.length && !log.override && (
        <Card>
          <H>{log.status === "fast" ? "Fasting day" : "No foods logged yet"}</H>
          <Hint>Start with a personal food, recipe or a quick entry.</Hint>
          <Btn primary onPress={() => open("Library")}>
            Add food
          </Btn>
        </Card>
      )}
      {log.override && !!log.items.length && (
        <Hint>
          Itemized entries below are excluded while daily totals are active.
        </Hint>
      )}
      {Object.keys(groups)
        .sort()
        .map((hour) => (
          <View key={hour} style={{ gap: 8 }}>
            <Row>
              <Btn
                small
                onPress={() => open("Library", { time: hour + ":00" })}
              >
                {hour}:00 +
              </Btn>
              <Btn
                small
                onPress={() => copy(repeatFoods({ items: groups[hour] }))}
              >
                Repeat
              </Btn>
              <Fill />
              <T style={{ flexShrink: 1 }} size={12} bold>
                {desc(sum(groups[hour].map((i) => i.values)))}
              </T>
            </Row>
            {groups[hour].map((item) => (
              <Row key={item.id}>
                <T color={C.muted} size={11}>
                  {item.time}
                </T>
                <Card style={{ flex: 1, padding: 9 }}>
                  <FoodRow
                    food={item.food}
                    values={item.values}
                    caption={item.quantity + " " + item.unit}
                    onPress={() => open("Serving", { food: item.food, item })}
                    right={
                      <Tap
                        label="Edit entry"
                        onPress={() =>
                          open("Serving", { food: item.food, item })
                        }
                      >
                        <Pencil size={17} color={C.white} />
                      </Tap>
                    }
                  />
                </Card>
              </Row>
            ))}
          </View>
        ))}
      <Btn onPress={() => open("NutritionHistory")}>Nutrition history</Btn>
      <H>Notes</H>
      <Card onPress={() => open("DayEdit")}>
        <Hint>{log.note || "Add a note for this day"}</Hint>
      </Card>
      <Row>
        <Btn
          style={{ flex: 1 }}
          onPress={() => open("Editor", { quick: true })}
        >
          Quick Add
        </Btn>
        <Btn style={{ flex: 1 }} onPress={() => open("Editor")}>
          New Food
        </Btn>
      </Row>
    </Page>
  );
}
function NutrientFields({ values, edit }) {
  return (
    <>
      <Field
        title="Energy (kcal)"
        num
        value={values.kcal}
        set={(v) => edit("kcal", v)}
      />
      <Row>
        {keys.slice(1).map((k, i) => (
          <Field
            style={{ flex: 1 }}
            key={k}
            num
            title={names[i + 1] + " (g)"}
            value={values[k]}
            set={(v) => edit(k, v)}
          />
        ))}
      </Row>
    </>
  );
}
export function DayEdit() {
  const { date, setDate, day, log, close, today } = useApp();
  const [key, setKey] = useState(date),
    [note, notes] = useState(log.note || ""),
    [mode, set] = useState(
      log.status === "fast" ? "Fast" : log.override ? "Override" : "Foods",
    ),
    [v, edit] = useState(log.override || {});
  function save() {
    if (mode === "Fast" && (log.items.length || date > today))
      throw Error("A confirmed fast needs an empty day, today or earlier.");
    const override = mode === "Override" ? readValues(v) : null;
    day(date, {
      override,
      note,
      status:
        mode === "Fast"
          ? "fast"
          : log.status === "complete" &&
              date <= today &&
              (mode === "Foods"
                ? !log.override
                : !!log.override &&
                  Object.keys({ ...override, ...log.override }).every(
                    (k) => override[k] === log.override[k],
                  ))
            ? "complete"
            : "partial",
    });
    close();
  }
  return (
    <Page
      title="Edit day"
      back
      footer={
        <Btn primary onPress={save}>
          Save day
        </Btn>
      }
    >
      <Card>
        <Hint>Jump to a different day without saving edits</Hint>
        <Field title="Date (YYYY-MM-DD)" value={key} set={setKey} />
        <Btn
          onPress={() => {
            if (!validDay(key) || key < "1900-01-01" || key > "2100-12-31")
              throw Error("Enter a valid date from 1900 to 2100.");
            setDate(key);
            close();
          }}
        >
          Open date
        </Btn>
      </Card>
      <H>{label(date, true)}</H>
      <Field
        title="Notes"
        multiline
        maxLength={3000}
        value={note}
        set={notes}
      />
      <Seg options={["Foods", "Override", "Fast"]} value={mode} set={set} />
      <Hint>
        {mode === "Fast"
          ? "Count this as a confirmed zero-energy day."
          : mode === "Override"
            ? "These values replace food totals. Finish the day in Food Log after saving changes."
            : "Use the logged items. Finish the day in Food Log to include it in reviews."}
      </Hint>
      {mode === "Override" && (
        <NutrientFields values={v} edit={(k, x) => edit({ ...v, [k]: x })} />
      )}
    </Page>
  );
}
function readValues(v) {
  const out = {};
  for (const k of keys) out[k] = number(v[k] || 0);
  for (const [k, x] of Object.entries(v))
    if (x !== "" && !keys.includes(k)) out[k] = number(x);
  if (!out.kcal)
    throw Error("Enter energy in kcal. Use the fasting option for a fast.");
  return out;
}
export function Library({ time, choose }) {
  const { data, open, plate, change, setPlate, date, today } = useApp();
  const [query, find] = useState(""),
    [filter, set] = useState("All");
  const [sort, sortBy] = useState("Usual");
  const stats = React.useMemo(
    () => history(data.days, today),
    [data.days, today],
  );
  const list = searchFoods(
    data.foods.filter(
      (f) =>
        filter === "All" || (filter === "Recipes" ? f.ingredients : f.favorite),
    ),
    query,
    stats.usage,
    sort,
  );
  return (
    <Page
      back
      title={choose ? "Add ingredient" : "Food library"}
      right={
        !choose && (
          <Tap
            style={{ padding: 10 }}
            label="Scan"
            onPress={() => open("Scanner")}
          >
            <ScanBarcode color={C.white} />
          </Tap>
        )
      }
      footer={
        !choose && plate.length > 0 ? (
          <Btn primary onPress={() => open("Plate")}>
            Review plate · {plate.length}
          </Btn>
        ) : null
      }
    >
      <Field
        title="Search"
        placeholder="Food, brand or barcode"
        value={query}
        set={find}
      />
      <Seg options={["All", "Favorites", "Recipes"]} value={filter} set={set} />
      <Row>
        <Btn
          primary
          style={{ flex: 1 }}
          onPress={() => open("Editor", { initial: query, choose })}
        >
          New Food
        </Btn>
        {!choose && (
          <Btn
            style={{ flex: 1 }}
            onPress={() => open("Editor", { recipeMode: true })}
          >
            New Recipe
          </Btn>
        )}
      </Row>
      {data.foods.length > 0 && (
        <Seg
          options={["Usual", "Recent", "Protein"]}
          value={sort}
          set={sortBy}
        />
      )}
      {sort === "Protein" && <Hint>Sorted by protein per 100 kcal.</Hint>}
      {!choose && !query && filter === "All" && (
        <FoodShortcuts stats={stats} time={time} />
      )}
      {!list.length && (
        <Card>
          <H>{data.foods.length ? "No matches" : "Your own food library"}</H>
          <Hint>
            Create a food from its label. Saved items will appear here, even
            offline.
          </Hint>
        </Card>
      )}
      {list.map((f) => (
        <Card key={f.id}>
          <FoodRow
            food={f}
            onPress={() => open("Serving", { food: f, choose, time })}
            right={
              <Tap
                label="Favorite"
                onPress={() =>
                  change({
                    foods: data.foods.map((x) =>
                      x.id === f.id ? { ...x, favorite: !x.favorite } : x,
                    ),
                  })
                }
              >
                <Star
                  color={C.yellow}
                  fill={f.favorite ? C.yellow : "transparent"}
                  size={19}
                />
              </Tap>
            }
          />
          <Row>
            <Btn
              small
              onPress={() =>
                open("Editor", { existing: f, recipeMode: !!f.ingredients })
              }
            >
              Edit
            </Btn>
            <Fill />
            <Btn
              small
              onPress={() => open("Serving", { food: f, choose, time })}
            >
              Portion
            </Btn>
            <Btn
              small
              primary
              onPress={() => {
                const p = { ...portion(f, f.base), time: time || now() };
                if (choose) choose(p);
                else setPlate((a) => [...a, p]);
              }}
            >
              + {f.base} {f.unit}
            </Btn>
          </Row>
        </Card>
      ))}
    </Page>
  );
}
const groups = {
  "Carbs (g)": ["Fiber", "Starch", "Sugars", "Added sugars"],
  "Fats (g)": [
    "Monounsaturated",
    "Polyunsaturated",
    "Omega-3",
    "ALA",
    "DHA",
    "EPA",
    "Omega-6",
    "Saturated",
    "Trans",
  ],
  "Amino acids (g)": [
    "Cysteine",
    "Histidine",
    "Isoleucine",
    "Leucine",
    "Lysine",
    "Methionine",
    "Phenylalanine",
    "Threonine",
    "Tryptophan",
    "Tyrosine",
    "Valine",
  ],
  Vitamins: [
    "B1 mg",
    "B2 mg",
    "B3 mg",
    "B5 mg",
    "B6 mg",
    "B12 mcg",
    "Folate mcg",
    "A mcg",
    "C mg",
    "D mcg",
    "E mg",
    "K mcg",
  ],
  Minerals: [
    "Calcium mg",
    "Copper mg",
    "Iron mg",
    "Magnesium mg",
    "Manganese mg",
    "Phosphorus mg",
    "Potassium mg",
    "Selenium mcg",
    "Sodium mg",
    "Zinc mg",
  ],
  Other: [
    "Alcohol g",
    "Caffeine mg",
    "Cholesterol mg",
    "Choline mg",
    "Water g",
  ],
};
export function Editor({
  quick,
  recipeMode,
  existing: f,
  initial = "",
  barcode = "",
  choose,
}) {
  const { data, change, open, close, confirm, setPlate, notify } = useApp();
  const [step, next] = useState(0),
    [name, setName] = useState(f?.name || initial),
    [brand, setBrand] = useState(f?.brand || ""),
    [code, setCode] = useState(f?.barcode || barcode),
    [basis, setBasis] = useState(
      f?.basis ??
        (f?.unit === "ml"
          ? "100 ml"
          : f?.unit === "portion" || (f?.size && f.base !== 100)
            ? "Serving"
            : "100 g"),
    ),
    [size, setSize] = useState(f?.size || ""),
    [serv, setServ] = useState(f?.serving || "portion"),
    [vals, setVals] = useState(f?.values || {}),
    [expanded, expand] = useState(""),
    [ingredients, add] = useState(f?.ingredients || []),
    [servings, count] = useState(f ? (f.size ? f.base / f.size : f.base) : 1),
    [grams, weigh] = useState(f?.unit === "g" ? f.base : ""),
    [instructions, notes] = useState(f?.instructions || "");
  function save(stage) {
    if (!quick && !name.trim()) throw Error("Give your food a name.");
    if (
      code.trim() &&
      data.foods.some((x) => x.id !== f?.id && x.barcode === code.trim())
    )
      throw Error("Barcode already assigned to a saved food.");
    const serving = basis === "Serving";
    const food = recipeMode
      ? { ...recipe(name.trim(), ingredients, servings, grams), instructions }
      : {
          name: name.trim() || "Quick Add",
          brand: brand.trim(),
          barcode: code.trim(),
          basis,
          unit: quick || serving ? "portion" : basis === "100 g" ? "g" : "ml",
          base: quick || serving ? 1 : 100,
          values: readValues(
            quick && !String(vals.kcal ?? "").trim()
              ? { ...vals, kcal: energy(vals) }
              : vals,
          ),
        };
    if (!quick && serving && !size) food.unit = serv.trim() || "portion";
    if (!quick && !recipeMode && size) {
      food.size = number(size, 0.001);
      food.serving = serv.trim() || "portion";
      if (serving) {
        food.unit = "g";
        food.base = food.size;
      }
      if (food.serving === food.unit)
        throw Error("Choose a distinct serving name.");
    }
    food.id = f?.id || uid();
    food.favorite = f?.favorite || false;
    if (!quick)
      change({ foods: [food, ...data.foods.filter((x) => x.id !== food.id)] });
    if (stage) {
      const p = food.serving
        ? portion(food, 1, food.serving)
        : portion(food, recipeMode ? 1 : food.base);
      setPlate((a) => [...a, { ...p, time: now() }]);
      open("Plate", {}, true);
    } else {
      close();
      if (!f && !choose) notify("Saved to your library.");
    }
  }
  const final = quick || recipeMode || step === 2;
  return (
    <Page
      back={step ? () => next(step - 1) : true}
      title={
        quick
          ? "Quick Add"
          : recipeMode
            ? "Recipe"
            : f
              ? "Edit food"
              : "Create food"
      }
      footer={
        final ? (
          <>
            {!quick && (
              <Btn onPress={() => save(false)}>
                {f ? "Save changes" : "Create"}
              </Btn>
            )}
            {!choose && !f && (
              <Btn primary onPress={() => save(true)}>
                {quick ? "Add to plate" : "Create & Add"}
              </Btn>
            )}
          </>
        ) : (
          <Btn
            primary
            onPress={() => {
              if (!name.trim()) throw Error("Enter a food name.");
              next(step + 1);
            }}
          >
            Next
          </Btn>
        )
      }
    >
      {!quick && !recipeMode && <Bar color={C.green} value={(step + 1) / 3} />}
      {!step && (
        <>
          <H>
            {quick
              ? "One-time entry"
              : recipeMode
                ? "Build from scratch"
                : "Build your food"}
          </H>
          <Field
            title="Name"
            value={name}
            set={setName}
            placeholder={quick ? "Quick Add" : "e.g. Greek yogurt"}
          />
          {!quick && !recipeMode && (
            <>
              <Field title="Brand (optional)" value={brand} set={setBrand} />
              <Field
                title="Barcode (optional)"
                value={code}
                set={setCode}
                placeholder="Enter number"
              />
              <Btn onPress={() => open("Scanner", { onCode: setCode })}>
                Scan barcode
              </Btn>
            </>
          )}
        </>
      )}
      {recipeMode && (
        <>
          <Row>
            <Field
              style={{ flex: 1 }}
              num
              title="Servings"
              value={servings}
              set={count}
            />
            <Field
              style={{ flex: 1 }}
              num
              title="Cooked grams (optional)"
              value={grams}
              set={weigh}
            />
          </Row>
          <H>Ingredients</H>
          <Btn
            onPress={() =>
              open("DescribeMeal", {
                onAdd: (items) => add((a) => [...a, ...items]),
              })
            }
          >
            Paste ingredients
          </Btn>
          {ingredients.map((p, i) => (
            <Card key={p.id}>
              <T bold>
                {p.food.name} · {p.quantity} {p.unit}
              </T>
              <Hint>{desc(p.values)}</Hint>
              <Btn
                small
                onPress={() => add(ingredients.filter((_, j) => i !== j))}
              >
                Remove
              </Btn>
            </Card>
          ))}
          <Btn
            onPress={() =>
              open("Library", {
                choose: (p) => {
                  add((a) => [...a, p]);
                  close();
                },
              })
            }
          >
            + Add ingredient
          </Btn>
          <Field
            title="Instructions"
            multiline
            value={instructions}
            set={notes}
            maxLength={4000}
          />
          <Hint>Entire recipe</Hint>
          <Macros values={sum(ingredients.map((p) => p.values))} />
        </>
      )}
      {!recipeMode && step === 1 && (
        <>
          <H>Nutrition values per</H>
          <Seg
            options={["Serving", "100 g", "100 ml"]}
            value={basis}
            set={setBasis}
          />
          <Field
            title={
              basis === "100 ml"
                ? "Portion volume (ml, optional)"
                : "Portion weight (g, optional)"
            }
            num
            value={size}
            set={setSize}
          />
          <Field title="Portion name" value={serv} set={setServ} />
          <Hint>
            Enter the size of one portion to enable conversions. Leave blank to
            log in the selected unit.
          </Hint>
        </>
      )}
      {final && !recipeMode && (
        <>
          <H>{quick ? "Calories & macros" : "Nutrition per " + basis}</H>
          <NutrientFields
            values={vals}
            edit={(k, x) => setVals({ ...vals, [k]: x })}
          />
          <Hint>
            {quick
              ? "Leave energy blank to estimate kcal from protein, carbs and fat. Enter label calories to use them directly."
              : "Label energy is stored independently from macros."}
          </Hint>
          <Btn
            small
            onPress={() => {
              const kcal = energy(vals);
              if (!kcal) throw Error("Enter protein, fat or carbs first.");
              const apply = () => setVals({ ...vals, kcal });
              if (vals.kcal)
                confirm(
                  "Replace label energy with " +
                    kcal +
                    " kcal calculated from macros?",
                  apply,
                );
              else apply();
            }}
          >
            Calculate kcal from macros
          </Btn>
          {!quick &&
            Object.entries(groups).map(([g, fields]) => (
              <Card key={g}>
                <Menu
                  title={g}
                  onPress={() => expand(expanded === g ? "" : g)}
                />
                {expanded === g &&
                  fields.map((k) => (
                    <Field
                      key={k}
                      title={k}
                      num
                      value={vals[k]}
                      set={(x) => setVals({ ...vals, [k]: x })}
                    />
                  ))}
              </Card>
            ))}
        </>
      )}
      {f && (
        <Btn
          danger
          onPress={() =>
            confirm(
              "Remove this item from your library? Logged copies will remain.",
              () => {
                change({ foods: data.foods.filter((x) => x.id !== f.id) });
                close();
              },
            )
          }
        >
          Delete from library
        </Btn>
      )}
    </Page>
  );
}

export function Serving({ food, item, choose, time, staged }) {
  const { date, log, day, open, close, plate, setPlate, targets, confirm } =
    useApp();
  const [unit, setUnit] = useState(item?.unit || food.serving || food.unit);
  const [q, setQ] = useState(item?.quantity ?? (food.serving ? 1 : food.base));
  const [at, setAt] = useState(item?.time || time || now());
  let preview;
  try {
    preview = portion(food, q, unit);
  } catch {}
  function save() {
    if (!preview) throw Error("Enter a positive portion.");
    if (!choose) checkTime(at);
    const p = { ...preview, id: item?.id || preview.id, time: at };
    if (choose) {
      close();
      choose(p);
      return;
    }
    if (item) {
      const replace = (x) => (x.id === p.id ? p : x);
      if (staged) setPlate(plate.map(replace));
      else day(date, { items: log.items.map(replace), status: "partial" });
      close();
    } else {
      setPlate((a) => [...a, p]);
      open("Plate", {}, true);
    }
  }
  return (
    <Page
      title="Portion"
      back
      footer={
        <Btn primary onPress={save}>
          {choose ? "Use ingredient" : item ? "Save portion" : "Add to plate"}
        </Btn>
      }
    >
      <H>{food.name}</H>
      <Hint>{food.brand || "Personal food"}</Hint>
      <Row>
        <Field style={{ flex: 1 }} title="Quantity" value={q} set={setQ} num />
        {!choose && (
          <Field
            style={{ flex: 1 }}
            title="Time (HH:MM)"
            value={at}
            set={setAt}
          />
        )}
      </Row>
      <Seg
        value={unit}
        options={[food.unit, food.serving].filter(Boolean)}
        set={(x) => {
          setUnit(x);
          setQ(x === food.unit ? food.base : 1);
        }}
      />
      {preview && (
        <Card>
          <T bold>Impact on targets</T>
          <Macros values={preview.values} targets={targets} />
          {Object.entries(preview.values)
            .filter(([k]) => !keys.includes(k))
            .map(([k, v]) => (
              <Hint key={k}>
                {k} · {round(v)}
              </Hint>
            ))}
        </Card>
      )}
      {!!food.instructions && <Hint>{food.instructions}</Hint>}
      {item && (
        <>
          <Btn
            onPress={() => {
              setPlate((a) => [...a, { ...item, id: uid() }]);
              open("Plate", {}, true);
            }}
          >
            Copy to plate
          </Btn>
          <Btn
            danger
            onPress={() =>
              confirm("Remove this portion?", () => {
                const keep = (x) => x.id !== item.id;
                if (staged) setPlate(plate.filter(keep));
                else
                  day(date, {
                    items: log.items.filter(keep),
                    status: "partial",
                  });
                close();
              })
            }
          >
            Remove
          </Btn>
        </>
      )}
    </Page>
  );
}
function checkTime(t) {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(t))
    throw Error("Use 24-hour time, for example 08:30.");
}
export function Plate() {
  const {
    plate,
    setPlate,
    date,
    log,
    open,
    data,
    change,
    home,
    targets,
    confirm,
  } = useApp();
  const projected = plateTotal(log, plate);
  const remaining = targets ? round(targets.kcal - projected.kcal) : null;
  function commit() {
    if (!plate.length) return;
    const save = () => {
      change(logPlate(data, date, plate));
      setPlate([]);
      home(1);
    };
    if (log.override || log.status === "fast")
      confirm(
        "Use itemized food instead of this day’s override or fast?",
        save,
      );
    else save();
  }
  return (
    <Page
      back
      title="Your plate"
      footer={
        <Btn primary disabled={!plate.length} onPress={commit}>
          Log Foods · {label(date)}
        </Btn>
      }
    >
      <Dates />
      <Card>
        <CardTitle>On this plate</CardTitle>
        <Macros values={sum(plate.map((p) => p.values))} />
        <T bold>After logging · {round(projected.kcal)} kcal for the day</T>
        {remaining != null && (
          <Hint>
            {Math.abs(remaining)} kcal{" "}
            {remaining < 0 ? "over target" : "remaining"} · Target{" "}
            {targets.kcal} kcal
          </Hint>
        )}
        {(log.override || log.status === "fast") && (
          <Hint>
            Logging this plate will replace the daily override or fast.
          </Hint>
        )}
        {log.status === "complete" && (
          <Hint>
            Logging more foods reopens this day. Finish it again when ready.
          </Hint>
        )}
      </Card>
      {plate.map((item) => (
        <Card key={item.id}>
          <FoodRow
            food={item.food}
            values={item.values}
            caption={item.time + " · " + item.quantity + " " + item.unit}
            onPress={() =>
              open("Serving", { item, food: item.food, staged: true })
            }
            right={
              <Btn
                small
                onPress={() => setPlate(plate.filter((x) => x.id !== item.id))}
              >
                ×
              </Btn>
            }
          />
        </Card>
      ))}
      <Btn onPress={() => open("Library", {}, true)}>+ Add another food</Btn>
      {!!plate.length && (
        <Btn onPress={() => open("SaveMeal")}>Save meal or plan ahead</Btn>
      )}
      <Hint>
        Tap a portion to edit its quantity or time. The plate is temporary until
        you log it.
      </Hint>
    </Page>
  );
}
export function Scanner({ onCode }) {
  const [permission, ask] = useCameraPermissions();
  const locked = useRef(false);
  const { data, open, close } = useApp();
  function found({ data: code }) {
    if (locked.current) return;
    locked.current = true;
    if (onCode) {
      onCode(code);
      close();
      return;
    }
    const f = data.foods.find((x) => x.barcode === code);
    if (f) open("Serving", { food: f }, true);
    else open("Editor", { barcode: code }, true);
  }
  return (
    <Page back title="Barcode">
      <Hint>
        Only saved foods on this device are searched. An unknown code opens a
        new food.
      </Hint>
      {permission?.granted ? (
        <CameraView
          style={{ height: 350 }}
          facing="back"
          barcodeScannerSettings={{
            barcodeTypes: ["ean13", "ean8", "upc_a", "upc_e", "code128"],
          }}
          onBarcodeScanned={found}
        />
      ) : (
        <Btn primary onPress={ask}>
          Allow camera
        </Btn>
      )}
      <Hint>
        If access is unavailable, type the barcode in the library or food
        editor.
      </Hint>
    </Page>
  );
}
