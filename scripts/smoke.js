const { chromium } = require("playwright-core");
const server = require("./serve");
const fs = require("node:fs");
const assert = require("node:assert/strict");
async function main() {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  server.listen(0, "127.0.0.1");
  const page = await browser.newPage({
    viewport: { width: 393, height: 852 },
    isMobile: true,
    hasTouch: true,
  });
  const errors = [];
  page.on("pageerror", (err) => {
    errors.push(err.message);
    console.log(err.message);
  });
  page.on("console", (msg) => {
    if (msg.type() === "error") console.log(msg.text().slice(0, 300));
  });
  page.setDefaultTimeout(6000);
  const click = (t) =>
    page
      .getByText(t, { exact: true })
      .filter({ visible: true })
      .first()
      .click();
  const fill = (t, v) =>
    page
      .getByLabel(t, { exact: true })
      .filter({ visible: true })
      .first()
      .fill(v);
  const expect = (t) =>
    page
      .getByText(t, { exact: true })
      .filter({ visible: true })
      .first()
      .waitFor();
  const screenshot = (name) =>
    page.screenshot({ path: "screenshots/" + name + ".png" });
  fs.mkdirSync("screenshots", { recursive: true });
  async function checkZoomButtons() {
    const control = (name) =>
      page.getByLabel(name, { exact: true }).filter({ visible: true }).first();
    await control("Zoom in").click();
    await control("Earlier dates").click();
    await control("Later dates").click();
    await control("Zoom out").click();
    await control("Reset chart").click();
  }
  try {
    await page.goto("http://127.0.0.1:" + server.address().port);
    await page
      .getByRole("heading", { name: "Dashboard", exact: true })
      .waitFor();
    await screenshot("start");
    const button = (name) =>
      page
        .getByLabel(name, { exact: true })
        .filter({ visible: true })
        .first()
        .click();
    await click("Expenditure");
    await click("Add starting expenditure");
    await fill("Starting expenditure (kcal/day)", "1900");
    await click("Save");
    await expect("Manual");
    await page.reload();
    await click("Expenditure");
    await expect("1900");
    await click("Expenditure settings");
    await button("Edit Calculation Mode");
    await click("Static");
    await fill("Static expenditure (kcal/day)", "2100");
    await click("Save");
    await page.reload();
    await click("Expenditure");
    await expect("2100");
    await click("Expenditure settings");
    await button("Edit Calculation Mode");
    await click("Dynamic (Recommended)");
    await click("Save");
    await button("Edit Estimation Method");
    await click("Automatic");
    await click("Save");
    await click("BMR Equation");
    await click("Cunningham");
    await fill("Lean body mass (kg)", "55");
    await click("Save equation");
    await expect("Cunningham");
    await click("BMR Equation");
    await click("MacroFactor Equation");
    await fill("Lean body mass (kg, optional)", "");
    await click("Save equation");
    await page.reload();
    await click("Set up my plan");
    await click("Gain");
    await fill("Starting weight (kg)", "80");
    await fill("Height (cm)", "180");
    await fill("Age in years", "30");
    await click("I am 18+ and these exclusions do not apply");
    await click("Next");
    await fill("Target weight (kg)", "85");
    await click("Next");
    await click("Save program");
    await page
      .getByRole("heading", { name: "Strategy", exact: true })
      .waitFor();
    await screenshot("strategy");
    await checkZoomButtons();
    await click("Food Log");
    await click("New Food");
    await fill("Name", "Test oats");
    await click("Next");
    await click("Next");
    for (const [k, x] of [
      ["Energy (kcal)", "161"],
      ["Protein (g)", "10"],
      ["Fat (g)", "5"],
      ["Carbs (g)", "40"],
    ])
      await fill(k, x);
    await click("Create & Add");
    await expect("Your plate");
    await page
      .getByText(/^Log Foods/)
      .first()
      .click();
    await click("Finish day");
    await expect("161 kcal logged");
    await screenshot("log");
    await click("Describe meal");
    await fill("Foods and amounts", "50 g Test oats, 150 g Test oats");
    await click("Review on plate");
    await expect("After logging · 483 kcal for the day");
    await click("Save meal or plan ahead");
    await fill("Meal name", "Two bowls");
    await click("Save meal");
    await click("OK");
    await click("Save meal or plan ahead");
    await click("Move to plan");
    await click("OK");
    await page.reload();
    await click("Food Log");
    await click("Food tools");
    await expect("Two bowls");
    await click("Plan");
    await expect("200 g");
    await screenshot("planned");
    await click("Later");
    await click("Suggest meals");
    await click("Use this plan");
    await expect("100 g");
    await click("Clear plan");
    await click("Confirm");
    await click("Earlier");
    await click("Daily");
    await click("+250 ml");
    await expect("Water · 250 ml");
    await fill("Supplement name", "Example supplement");
    await click("Add supplement");
    await click("Mark taken");
    await expect("Taken");
    await click("Insights");
    await expect("Top protein sources");
    await page.reload();
    await click("Food Log");
    await expect("161 kcal logged");
    await click("Food tools");
    await click("Daily");
    await expect("Water · 250 ml");
    await expect("Taken");
    await click("Plan");
    await click("Review planned plate");
    await expect("After logging · 483 kcal for the day");
    await page.reload();
    await click("Food Log");
    await click("Repeat");
    await expect("After logging · 322 kcal for the day");
    await page.reload();
    await page
      .getByRole("heading", { name: "Dashboard", exact: true })
      .waitFor();
    await screenshot("dashboard");
    await click("Food Log");
    await expect("Test oats");
    await expect("Reopen");
    await click("Strategy");
    await click("Weekly check-in");
    await expect("Holding");
    await page.getByLabel("Back", { exact: true }).first().click();
    await click("More");
    await expect("Data management");
    await click("Import from Excel");
    const pickWorkbook = page.waitForEvent("filechooser");
    await click("Choose Excel file");
    await (
      await pickWorkbook
    ).setFiles({
      name: "test.xlsx",
      mimeType:
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      buffer: Buffer.from(require("../tests/sampleExport").sampleExport()),
    });
    await expect("1 complete days · 2 incomplete days");
    await click("Import selected data");
    await click("Confirm");
    await click("OK");
    await click("Nutrition history");
    await click("Incomplete");
    await click(require("../core/dates").label("2025-05-18", true));
    await expect("Excluded from maintenance until you finish this day.");
    await click("Edit daily totals");
    await click("Save day");
    await expect("Excluded from maintenance until you finish this day.");
    await click(require("../core/dates").label("2025-05-18", true));
    await click("Dashboard");
    await click("Expenditure");
    await expect("Expenditure Changes");
    await expect("Current Strategy");
    await click("Imported");
    await expect("Current Expenditure");
    await click("MacroFactor history");
    await expect("Expenditure · 2500 kcal/day");
    for (let i = 0; i < 2; i++)
      await page
        .getByLabel("Back", { exact: true })
        .filter({ visible: true })
        .first()
        .click();
    await click("More");
    await click("My food library");
    await click("New Recipe");
    await fill("Name", "Oat bowl");
    await fill("Servings", "2");
    await fill("Cooked grams (optional)", "350");
    await click("+ Add ingredient");
    await click("Portion");
    await fill("Quantity", "200");
    await click("Use ingredient");
    await click("Create & Add");
    await click("+ Add another food");
    await click("Test oats");
    await fill("Quantity", "50");
    await click("Add to plate");
    await page
      .getByText(/^Log Foods/)
      .filter({ visible: true })
      .first()
      .click();
    await expect("Oat bowl");
    await expect("402.5");
    await click("Dashboard");
    await click("Weigh in");
    await fill("Scale weight (kg)", "80.2");
    await click("Save weight");
    await expect("80.20 kg");
    await click("Weight Trend");
    await expect("Noise Range");
    await expect("Trend Weight");
    await click("1M");
    await page.getByLabel("Chart interval").click();
    await click("Weekly");
    await click("All");
    await expect("Weight Changes");
    await click("Manage Data");
    await expect("80.20 kg");
    await page
      .getByLabel("Back", { exact: true })
      .filter({ visible: true })
      .first()
      .click();
    await click("More");
    await click("Pounds");
    await click("Dashboard");
    await click("Weight Trend");
    await expect("176.8 lb");
    await click("More");
    await click("Kilograms");
    const waiting = page.waitForEvent("download");
    await click("Export backup");
    const download = await waiting;
    const snapshot = JSON.parse(fs.readFileSync(await download.path(), "utf8"));
    assert.equal(snapshot.foods.length, 3);
    assert.equal(snapshot.days["2025-05-18"].status, "partial");
    assert.equal(snapshot.days["2025-05-17"].override.kcal, 2100);
    const { range, shift, today } = require("../core/dates");
    const d = today();
    assert.equal(snapshot.days[d].weight, 80.2);
    assert.equal(snapshot.days[d].items.length, 3);
    snapshot.plans[0].start = shift(d, -30);
    // Sparse history before the dense section, including isolated weigh-ins.
    for (const [offset, weight] of [
      [-1420, 68],
      [-1240, 73],
      [-1080, 66],
    ]) {
      snapshot.days[shift(d, offset)] = { weight, items: [] };
    }
    range(shift(d, -22), 890).forEach((date, i) => {
      if (i % 4)
        snapshot.days[date] = {
          weight: 70 + i / 90 + 2 * Math.sin(i / 42) + 0.45 * Math.sin(i),
          items: [],
        };
    });
    // A previous logging period followed by a holding interval.
    range(shift(d, -100), 360).forEach((date, i) => {
      snapshot.days[date] = {
        items: [],
        status: "complete",
        weight: 78 + i / 180,
        override: {
          kcal: Math.round(2450 + 240 * Math.sin(i / 40)),
          protein: 140,
          fat: 80,
          carbs: 300,
        },
      };
    });
    for (const k of range(shift(d, -1), 7))
      snapshot.days[k] = {
        weight: 80,
        items: [],
        override: { kcal: 2500, protein: 140, fat: 80, carbs: 300 },
        status: "complete",
      };
    const chooser = page.waitForEvent("filechooser");
    await click("Restore backup");
    await (
      await chooser
    ).setFiles({
      name: "test.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(snapshot)),
    });
    await click("Confirm");
    await click("Dashboard");
    await click("Expenditure");
    await expect("Current Expenditure");
    await screenshot("expenditure");
    await checkZoomButtons();
    await click("3M");
    await page.getByLabel("Inspect expenditure chart").click();
    await page.getByLabel("Chart interval", { exact: true }).first().click();
    await click("Weekly");
    await click("Energy balance");
    await expect("Mean daily intake difference");
    for (let i = 0; i < 2; i++)
      await page
        .getByLabel("Back", { exact: true })
        .filter({ visible: true })
        .first()
        .click();
    await click("Scale Weight");
    await expect("Reading history");
    const scalePath = page
      .getByLabel("Inspect weight chart")
      .locator("path[stroke-linejoin='round']")
      .first();
    const pathData = await scalePath.getAttribute("d");
    const count = Object.values(snapshot.days).filter(
      (day) => day.weight,
    ).length;
    assert.equal(pathData.match(/M/g)?.length, 1);
    assert.equal(pathData.match(/L/g)?.length, count - 1);
    await screenshot("scale-connected");
    const chart = page
      .getByLabel("Inspect weight chart")
      .filter({ visible: true })
      .first();
    const rect = await chart.boundingBox();
    const cdp = await page.context().newCDPSession(page);
    async function gesture(start, end) {
      for (let i = 0; i <= 10; i++) {
        const touchPoints = start.map((x, id) => ({
          id,
          x: rect.x + rect.width * (x + ((end[id] - x) * i) / 10),
          y: rect.y + rect.height * 0.45,
        }));
        await cdp.send("Input.dispatchTouchEvent", {
          type: i ? "touchMove" : "touchStart",
          touchPoints,
        });
        await page.waitForTimeout(25);
      }
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchEnd",
        touchPoints: [],
      });
      await page.waitForTimeout(200);
    }
    await gesture([0.38, 0.54], [0.15, 0.77]);
    const zoomed = await scalePath.getAttribute("d");
    assert.ok(
      zoomed.match(/L/g).length < count * 0.8,
      "pinch reduced the range",
    );
    await gesture([0.24], [0.61]);
    assert.notEqual(
      await scalePath.getAttribute("d"),
      zoomed,
      "drag moved the visible dates",
    );
    await screenshot("scale-zoom");
    await page
      .getByLabel("Reset chart")
      .filter({ visible: true })
      .first()
      .click();
    assert.equal(await scalePath.getAttribute("d"), pathData);
    await cdp.detach();
    await click("1W");
    await expect("All years");
    const olderYear = shift(d, -910).slice(0, 4);
    const olderDate = Object.keys(snapshot.days)
      .filter((key) => key.startsWith(olderYear) && snapshot.days[key].weight)
      .sort()
      .at(-1);
    await click(olderYear);
    await expect(require("../core/dates").label(olderDate, true));
    await click("All years");
    await click("Dashboard");
    await click("Weight Trend");
    await expect("Data Quality");
    const segments = await page
      .getByLabel("Inspect weight chart")
      .filter({ visible: true })
      .locator("path[stroke-linejoin='round']")
      .evaluateAll((paths) =>
        paths.reduce(
          (n, path) => n + (path.getAttribute("d").match(/L/g) || []).length,
          0,
        ),
      );
    assert.equal(
      segments,
      1420,
      "trend connects every day between first and last weigh-ins",
    );
    await screenshot("trend");
    await checkZoomButtons();
    await page
      .getByText("Weekly Weight Change", { exact: true })
      .scrollIntoViewIfNeeded();
    await screenshot("insights");
    await page
      .getByText("Manage Data", { exact: true })
      .filter({ visible: true })
      .first()
      .scrollIntoViewIfNeeded();
    await screenshot("sources");
    await click("Manage Data");
    await expect("Reading history");
    await page
      .getByLabel("Back", { exact: true })
      .filter({ visible: true })
      .first()
      .click();
    await click("Strategy");
    await click("Weekly check-in");
    await expect("Last 7 days \u00b7 through yesterday");
    await expect("Ready to review");
    await screenshot("checkin");
    await click("Accept targets");
    await click("Confirm");
    await click("Weekly check-in");
    await expect("Holding");
    await page.reload();
    await click("Strategy");
    await click("Weekly check-in");
    await expect("Holding");
    // A fresh profile with a full seven-day history and a gain goal.
    await button("Back");
    await click("More");
    snapshot.days = {};
    snapshot.expenditureSettings = null;
    snapshot.plans[0].kcal = 2400;
    snapshot.plans[0].rate = 0.25;
    snapshot.plans[0].start = shift(d, -7);
    for (const date of range(shift(d, -1), 7))
      snapshot.days[date] = {
        weight: 80,
        items: [],
        status: "complete",
        override: { kcal: 2400, protein: 140, fat: 80, carbs: 280 },
      };
    const restore = page.waitForEvent("filechooser");
    await click("Restore backup");
    await (
      await restore
    ).setFiles({
      name: "week.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(snapshot)),
    });
    await click("Confirm");
    await click("Strategy");
    await click("Enable auto");
    await click("Confirm");
    await click("OK");
    await expect("2400 → 2500 kcal/day");
    await expect("7/7 complete days · 7 paired weights through yesterday");
    await screenshot("auto-checkin");
    await page.reload();
    await click("Strategy");
    await click("Undo today's change");
    await click("Confirm");
    await expect("Manual approval");
    await click("Weekly check-in");
    await expect("Holding");
    assert.deepEqual(errors, []);
    console.log("Browser smoke passed");
  } catch (e) {
    console.log((await page.locator("body").innerText()).slice(-800));
    await screenshot("failure");
    throw e;
  } finally {
    await browser.close();
    server.close();
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
