import { daily, planAt } from "../core/coach";
import React, { useMemo, useState } from "react";
import {
  Page,
  Card,
  CardTitle,
  Hint,
  T,
  Btn,
  Row,
  Fill,
  Field,
  Seg,
  Macros,
  round,
  useApp,
} from "./kit";
import { sum, uid, number } from "../core/food";
import {
  draftDay,
  describe,
  cloneMeal,
  suggestions,
  shopping,
  patterns,
  usual,
} from "../core/mealTools";
import { shift, now, label } from "../core/dates";

const blank = { meals: [], planned: {}, water: {}, goal: 0, supplements: [] };
function useJournal() {
  const { data, change } = useApp();
  const j = data.journal || blank;
  return [j, (patch) => change({ journal: { ...j, ...patch } })];
}
const caption = (i) =>
  i.quantity +
  " " +
  i.unit +
  " · " +
  round(i.values.kcal) +
  " kcal · " +
  round(i.values.protein) +
  " g protein";
function Item({ item, action, title }) {
  return (
    <Row>
      <Fill>
        <T bold>{item.food.name}</T>
        <Hint>{caption(item)}</Hint>
      </Fill>
      {action && (
        <Btn small onPress={action}>
          {title}
        </Btn>
      )}
    </Row>
  );
}
export function DescribeMeal({ onAdd, time }) {
  const { data, setPlate, open, close } = useApp();
  const [text, set] = useState("");
  const rows = useMemo(() => describe(text, data.foods), [text, data.foods]);
  const ready = rows.length > 0 && rows.every((r) => r.item);
  function submit() {
    const items = rows.map((r) => ({ ...r.item, time: time || now() }));
    if (onAdd) {
      onAdd(items);
      close();
    } else {
      setPlate((a) => [...a, ...items]);
      open("Plate", {}, true);
    }
  }
  return (
    <Page
      back
      title={onAdd ? "Paste ingredients" : "Describe meal"}
      footer={
        <Btn primary disabled={!ready} onPress={submit}>
          {onAdd ? "Add ingredients" : "Review on plate"}
        </Btn>
      }
    >
      <Field
        title="Foods and amounts"
        multiline
        maxLength={2500}
        numberOfLines={4}
        value={text}
        set={set}
        placeholder="60 g oats, 250 ml milk, 2 eggs"
      />
      <Hint>
        Use names from your library. Separate foods with commas or new lines.
        Include units for weighed foods. A name alone uses one serving or the
        label amount.
      </Hint>
      {rows.map((r, i) => (
        <Card key={i}>
          {r.item ? (
            <>
              <Item item={r.item} />
              <Hint>
                {r.line}
                {r.item.food.brand ? " · " + r.item.food.brand : ""}
              </Hint>
            </>
          ) : (
            <>
              <T bold>{r.line}</T>
              <Hint>{r.error}</Hint>
            </>
          )}
        </Card>
      ))}
      {ready && <Macros values={sum(rows.map((r) => r.item.values))} />}
      {!ready && (
        <Btn onPress={() => open("Editor", { choose: true })}>
          Create a missing food
        </Btn>
      )}
    </Page>
  );
}
export function FoodShortcuts({ stats, time }) {
  const { data, plate, setPlate, targets, log, open } = useApp();
  const [mode, set] = useState("");
  const { together, fits } = useMemo(
    () => suggestions(data.foods, stats, plate, log, targets),
    [data.foods, stats, plate, log, targets],
  );
  const recent = data.foods
    .filter((f) => stats.usage.has(f.id))
    .sort((a, b) => stats.usage.get(b.id).count - stats.usage.get(a.id).count)
    .slice(0, 6)
    .map((f) => usual(f, stats.usage));
  function group(name, list) {
    return list.length ? (
      <Card>
        <CardTitle>{name}</CardTitle>
        {list.map((i) => (
          <Item
            key={i.food.id}
            item={i}
            title="Add"
            action={() =>
              setPlate((a) => [...a, ...cloneMeal([i], time || now())])
            }
          />
        ))}
      </Card>
    ) : null;
  }
  return (
    <>
      <Row>
        <Btn
          small
          style={{ flex: 1 }}
          onPress={() => open("DescribeMeal", { time })}
        >
          Describe meal
        </Btn>
        <Btn
          small
          style={{ flex: 1 }}
          onPress={() => open("MealTools", { time })}
        >
          Saved meals
        </Btn>
      </Row>
      {group("Usually with", together)}
      {!!recent.length && (
        <Row>
          <Btn
            small
            style={{ flex: 1 }}
            primary={mode === "recent"}
            onPress={() => set(mode === "recent" ? "" : "recent")}
          >
            Eat again
          </Btn>
          {!!targets && (
            <Btn
              small
              style={{ flex: 1 }}
              primary={mode === "fits"}
              onPress={() => set(mode === "fits" ? "" : "fits")}
            >
              What fits?
            </Btn>
          )}
        </Row>
      )}
      {mode === "recent" && group("Frequent foods · last portions", recent)}
      {mode === "fits" &&
        (group("Fits your remaining kcal · protein first", fits) || (
          <Hint>No other recent portions fit after this plate.</Hint>
        ))}
    </>
  );
}
function PickDate({ value, set }) {
  return (
    <Row>
      <Btn small onPress={() => set(shift(value, -1))}>
        Earlier
      </Btn>
      <Fill>
        <T bold>{label(value, true)}</T>
      </Fill>
      <Btn small onPress={() => set(shift(value, 1))}>
        Later
      </Btn>
    </Row>
  );
}
export function SaveMeal() {
  const { date, today, plate, close, notify, setPlate, home } = useApp();
  const [j, update] = useJournal();
  const [name, set] = useState("");
  const [at, pick] = useState(date < today ? today : date);
  const hasPlan = Object.values(j.planned).some((list) =>
    list.some((i) => plate.some((p) => p.id === i.id)),
  );
  function save() {
    if (!name.trim()) throw Error("Name this meal first.");
    if (j.meals.some((m) => m.name.toLowerCase() === name.trim().toLowerCase()))
      throw Error("Choose another meal name.");
    update({
      meals: [
        { id: uid(), name: name.trim(), items: cloneMeal(plate) },
        ...j.meals,
      ],
    });
    close();
    notify("Meal saved. Your plate is still ready to log.");
  }
  function plan() {
    update({
      planned: {
        ...j.planned,
        [at]: [...(j.planned[at] || []), ...cloneMeal(plate)],
      },
    });
    setPlate([]);
    home(1);
    notify(
      "Planned for " +
        label(at) +
        ". Open Food tools → Plan to review and log it.",
    );
  }
  return (
    <Page back title="Save or plan">
      <Card>
        <CardTitle>Save as a meal</CardTitle>
        <Field
          title="Meal name"
          value={name}
          set={set}
          placeholder="My usual breakfast"
        />
        <Hint>
          Keep these portions together for next time. The foods stay on your
          plate.
        </Hint>
        <Btn primary disabled={!plate.length} onPress={save}>
          Save meal
        </Btn>
      </Card>
      <Card>
        <CardTitle>Plan ahead</CardTitle>
        <PickDate value={at} set={pick} />
        <Hint>
          Move this plate to your plan without logging it. It only counts after
          you log it.
        </Hint>
        <Btn
          disabled={
            hasPlan || !plate.length || at < today || at > shift(today, 7)
          }
          onPress={plan}
        >
          Move to plan
        </Btn>
        <Hint>
          {hasPlan
            ? "This plate already includes planned foods."
            : "Choose today or one of the next seven days."}
        </Hint>
      </Card>
    </Page>
  );
}
function SuggestDay({ at, j, update }) {
  const { today, data } = useApp();
  const [version, shuffle] = useState(-1);
  const plan = planAt(data, at);
  const target = plan ? daily(plan, at) : null;
  if (
    !target ||
    at < today ||
    at > shift(today, 7) ||
    data.days[at]?.override ||
    ["fast", "complete"].includes(data.days[at]?.status)
  )
    return null;
  const draft =
    version >= 0 ? draftDay(data.days, today, at, target, version) : [];
  return (
    <>
      <Btn onPress={() => shuffle(version + 1)}>
        {version < 0 ? "Suggest meals" : "Shuffle suggestions"}
      </Btn>
      {version >= 0 &&
        (draft.length ? (
          <>
            <Hint>
              Preview · Previous meals that fit the calories left for{" "}
              {label(at)}. Check the portions and times.
            </Hint>
            {draft.map((i) => (
              <Row key={i.id}>
                <Fill>
                  <T>
                    {i.time} · {i.food.name}
                  </T>
                </Fill>
                <T>
                  {i.quantity} {i.unit}
                </T>
              </Row>
            ))}
            <Macros values={sum(draft.map((i) => i.values))} />
            <Btn
              primary
              onPress={() =>
                update({ planned: { ...j.planned, [at]: cloneMeal(draft) } })
              }
            >
              Use this plan
            </Btn>
          </>
        ) : (
          <Hint>No matching meals from complete days in the past 60 days.</Hint>
        ))}
    </>
  );
}
function Planner({ at, pick, j, update }) {
  const { open, setDate, setPlate, plate, confirm, today } = useApp();
  const list = j.planned[at] || [];
  const groceries = shopping(j.planned, at);
  function remove(id) {
    const planned = { ...j.planned };
    const rest = list.filter((i) => i.id !== id);
    if (rest.length) planned[at] = rest;
    else delete planned[at];
    update({ planned });
  }
  function review() {
    if (plate.length)
      throw Error(
        "Log or clear your current plate before opening another day’s plan.",
      );
    setDate(at);
    setPlate([...list]);
    open("Plate");
  }
  return (
    <>
      <PickDate value={at} set={pick} />
      <Card>
        <CardTitle>Planned foods</CardTitle>
        {!list.length && <SuggestDay key={at} {...{ at, j, update }} />}
        {!list.length && (
          <Hint>
            Build a plate, then tap Save meal or plan ahead. Plans never count
            as logged intake.
          </Hint>
        )}
        {list.map((i) => (
          <Item
            key={i.id}
            item={i}
            action={() =>
              confirm("Remove " + i.food.name + " from your plan?", () =>
                remove(i.id),
              )
            }
            title="Remove"
          />
        ))}
        {!!list.length && (
          <>
            <Macros values={sum(list.map((i) => i.values))} />
            <Btn
              small
              onPress={() =>
                confirm("Clear this date’s planned foods?", () => {
                  const planned = { ...j.planned };
                  delete planned[at];
                  update({ planned });
                })
              }
            >
              Clear plan
            </Btn>
            <Btn primary disabled={at > today} onPress={review}>
              Review planned plate
            </Btn>
            <Hint>
              {at > today
                ? "Available to log on " + label(at)
                : "Logging on this date removes the items you log from this plan."}
            </Hint>
          </>
        )}
      </Card>
      <Card>
        <CardTitle>Shopping list · 7 days</CardTitle>
        <Hint>
          {label(at)} – {label(shift(at, 6))} · Recipes appear as prepared
          foods.
        </Hint>
        {!groceries.length && <Hint>No planned items in this week.</Hint>}
        {groceries.map((g, i) => (
          <Row key={i}>
            <Fill>
              <T>{[g.name, g.brand].filter(Boolean).join(" · ")}</T>
            </Fill>
            <T bold>
              {Number(g.quantity.toFixed(3))} {g.unit}
            </T>
          </Row>
        ))}
      </Card>
    </>
  );
}
function DailyExtras({ j, update }) {
  const { date, confirm } = useApp();
  const [goal, setGoal] = useState(j.goal || "");
  const [custom, setCustom] = useState("");
  const [name, setName] = useState(""),
    [details, setDetails] = useState("");
  const total = j.water[date] || 0;
  const water = (n) =>
    update({ water: { ...j.water, [date]: number(n, 0, 100000) } });
  return (
    <>
      <Hint>{label(date, true)} · Separate from calories and coaching</Hint>
      <Card>
        <CardTitle>
          Water · {total}
          {j.goal ? " / " + j.goal : ""} ml
        </CardTitle>
        <Row>
          {[250, 500].map((n) => (
            <Btn small key={n} onPress={() => water(total + n)}>
              +{n} ml
            </Btn>
          ))}
          <Btn small onPress={() => setCustom(String(total))}>
            Edit
          </Btn>
        </Row>
        <Field
          title="Daily total (ml)"
          num
          value={custom}
          set={setCustom}
          placeholder={String(total)}
        />
        <Btn
          small
          disabled={!custom}
          onPress={() => {
            water(number(custom));
            setCustom("");
          }}
        >
          Set total
        </Btn>
        <Field
          title="Water goal (ml)"
          num
          value={goal}
          set={setGoal}
          placeholder="0 to turn off"
        />
        <Btn small onPress={() => update({ goal: number(goal, 0, 20000) })}>
          Save goal
        </Btn>
      </Card>
      <Card>
        <CardTitle>Supplements</CardTitle>
        <Hint>Daily checklist only. Log any calories separately.</Hint>
        {j.supplements.map((x) => {
          const taken = x.taken.includes(date);
          return (
            <Row key={x.id}>
              <Fill>
                <T bold>{x.name}</T>
                <Hint>{x.label || "Daily"}</Hint>
              </Fill>
              <Btn
                small
                primary={taken}
                onPress={() =>
                  update({
                    supplements: j.supplements.map((y) =>
                      y === x
                        ? {
                            ...x,
                            taken: taken
                              ? x.taken.filter((d) => d !== date)
                              : [...x.taken, date],
                          }
                        : y,
                    ),
                  })
                }
              >
                {taken ? "Taken" : "Mark taken"}
              </Btn>
              <Btn
                small
                label={"Delete " + x.name}
                onPress={() =>
                  confirm(
                    "Delete " + x.name + " and its checklist history?",
                    () =>
                      update({
                        supplements: j.supplements.filter((y) => y !== x),
                      }),
                  )
                }
              >
                ×
              </Btn>
            </Row>
          );
        })}
        <Field title="Supplement name" value={name} set={setName} />
        <Field title="Label notes" value={details} set={setDetails} />
        <Btn
          disabled={!name.trim()}
          onPress={() => {
            update({
              supplements: [
                ...j.supplements,
                { id: uid(), name: name.trim(), label: details, taken: [] },
              ],
            });
            setName("");
            setDetails("");
          }}
        >
          Add supplement
        </Btn>
      </Card>
    </>
  );
}
export function MealTools({ initial = "Meals", time }) {
  const { data, date, open, confirm, setPlate } = useApp();
  const [j, update] = useJournal();
  const [tab, set] = useState(initial),
    [at, pick] = useState(date);
  const report = useMemo(
    () => (tab === "Insights" ? patterns(data.days, date) : null),
    [data.days, date, tab],
  );
  return (
    <Page back title="Food tools">
      <Seg
        options={["Meals", "Plan", "Daily", "Insights"]}
        value={tab}
        set={set}
      />
      {tab === "Meals" && (
        <>
          <CardTitle>Saved meals</CardTitle>
          <Hint>
            Save a plate to reuse its exact portions. Check quantities before
            logging.
          </Hint>
          {j.meals.map((m) => (
            <Card key={m.id}>
              <CardTitle>{m.name}</CardTitle>
              <Hint>
                {m.items
                  .map((i) => i.quantity + " " + i.unit + " " + i.food.name)
                  .join(" · ")}
              </Hint>
              <Macros values={sum(m.items.map((i) => i.values))} />
              <Row>
                <Btn
                  small
                  onPress={() =>
                    confirm("Delete saved meal " + m.name + "?", () =>
                      update({ meals: j.meals.filter((x) => x !== m) }),
                    )
                  }
                >
                  Delete
                </Btn>
                <Fill />
                <Btn
                  small
                  primary
                  onPress={() => {
                    setPlate((a) => [
                      ...a,
                      ...cloneMeal(m.items, time || now()),
                    ]);
                    open("Plate");
                  }}
                >
                  Add meal to plate
                </Btn>
              </Row>
            </Card>
          ))}
          <Btn onPress={() => open("Library")}>Browse foods</Btn>
        </>
      )}
      {tab === "Plan" && <Planner {...{ at, pick, j, update }} />}
      {tab === "Daily" && <DailyExtras key={date} {...{ j, update }} />}
      {report && (
        <>
          <Hint>
            Eight weeks through {label(date)} · {report.logged} complete days
            with individual foods. Partial days and daily overrides are
            excluded.
          </Hint>
          {["protein", "calories"].map((k) => (
            <Card key={k}>
              <CardTitle>
                Top {k === "protein" ? "protein sources" : "calorie sources"}
              </CardTitle>
              {!report[k].length && <Hint>No recorded values yet.</Hint>}
              {report[k].map(([name, v]) => (
                <Row key={name}>
                  <Fill>
                    <T>{name}</T>
                  </Fill>
                  <T bold>
                    {k === "protein"
                      ? round(v.protein) + " g"
                      : round(v.kcal) + " kcal"}
                  </T>
                </Row>
              ))}
            </Card>
          ))}
        </>
      )}
    </Page>
  );
}
