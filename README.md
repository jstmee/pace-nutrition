# Pace Nutrition

A JavaScript learning project and personal nutrition tracker for Android. Built with React Native, Expo Router, Zustand, SQLite and SVG charts. The web build is a separate local preview. Use test data until native and coaching validation is complete.

## Food shortcuts

Use Food Log → Describe meal to enter saved foods by name, for example `60 g oats, 250 ml milk`. Use a brand prefix for duplicate names. Check the matched amounts on the plate before logging. The same input works in the recipe editor. Quick Add estimates energy from macros when kcal is blank.

The library uses up to 90 days of itemized history for usual portions, pairings and foods that fit the calories left. Plate → Save meal or plan ahead saves a snapshot or moves the plate to a separate plan. Food tools → Plan shows seven days of shopping from the selected date. Recipes appear as prepared foods. Suggestions use complete itemized days from the last 60 days and keep original portions. Logging planned items on their planned date removes just those items from the plan.

Food tools → Daily tracks water and supplement checklists separately from nutrition. Insights ranks food sources over eight weeks of finished itemized days. These features work offline and use the existing JSON backup. The temporary plate does not survive a restart.

## Try it

The workspace already has dependencies and an exported preview. Run these commands in PowerShell from the project directory.

```powershell
npm.cmd run serve
```

Open [the local preview](http://127.0.0.1:8091). Stop the server with Ctrl+C. If the server is already running, open the link directly. For live editing, use `npm.cmd run web`. Each browser origin has separate data. The preview never syncs to Android.

For a fresh checkout use Node 24 or newer and `npm.cmd ci`. The lockfile pins versions. This project was tested locally with Node 26. The dependency overrides resolve transitive advisories. Recheck them on upgrades.

| Command | Purpose |
|---|---|
| `npm.cmd test` | Calculation, calendar, backup and SQLite adapter tests |
| `npm.cmd run preview -- --output-dir dist-web` | Refresh the static web preview after source changes |
| `npm.cmd run smoke` | Test the exported preview using local Chrome, synthetic data and a disposable browser profile |
| `npm.cmd run bundle -- --output-dir dist-android` | Produce the Android JavaScript and assets. This export alone cannot be installed. |
| `npm.cmd start` | Start Expo for a compatible development client |
| `npm.cmd run android` | Generate native files if needed, compile and launch with a configured Android SDK, compatible JDK and connected device or emulator |

### Android packaging

- [Local Expo Android setup](https://docs.expo.dev/get-started/set-up-your-environment/) is needed for native compilation on this PC. The workspace check found Java but no Android SDK or adb.
- For the [Android preview workflow](.github/workflows/android.yml), open Actions → Android personal preview → Run workflow on main. Download the pace-personal-preview artifact from a successful run and unzip the APK. This uses development signing for personal testing. Use a stable private key before distributing any build.
- [EAS profiles](eas.json) describe an internal APK and a production bundle. An Expo account, project configuration and signing credentials are needed before using that optional service. The production profile is configuration only.
- The app name and Android identifier are working choices. Keep the identifier and signing key stable for upgrades. Run a real upgrade test with a backup before using the app as your only log.

## First session

1. Set a plan on Dashboard. Starting weight and height use kg and cm. A starting estimate can be overridden. The initial screen is intentionally empty.
2. Use **Weigh in** each day. Previous readings can be corrected or removed. More lets you display weights in pounds. On Android, open More → Health Connect. Choose Import full history for all available weigh-ins and grant access to Weight and history, or Import last 30 days for recent readings only. Use More → Weight history → First to see the oldest entries. History access depends on the installed Health Connect version. The latest valid measurement (20–500 kg) per recorded day is used unless you saved a manual weight. Saving an edit makes that weight manual. Imported readings remain in local storage and exported backups even after access is revoked. Remove imported weights from the same screen. This requires a native Android build.

   For automatic weigh-ins, enable Sync Fit with Health Connect in Google Fit and allow it to write Weight. In Pace → More → Health Connect, enable background sync or choose to sync only while open. Pace reads the last 30 days on launch, resume and every five minutes while active. Optional Android background work checks roughly every 15 minutes, subject to scheduling and battery limits. Pending readings are stored privately until the next foreground merge. Removing imports, clearing data or restoring a backup turns auto-sync off and clears pending readings. Full history remains a separate manual import.
3. Choose **Food Log → New Food**, enter one label and select **Create & Add**. Add another food or adjust the portion on the plate. **Log Foods** commits the entries. An uncommitted plate lives in memory.
4. Tap **Finish day** when the food log is complete. Adding or changing entries reopens that day. **Edit day** supports notes, jumping to a date, a total override, or an explicit fast. A blank day stays missing.
5. Choose **Strategy → Weekly check-in**. Proposals can be accepted or declined. You can continue tracking without changing the budget.
6. Export a backup from More before clearing data or changing devices. A backup is unencrypted JSON containing health data. Only restore trusted backups. The local app has no cloud recovery. Web storage is restricted to the current browser and origin.

## Learn the code in this order

| File | What to trace |
|---|---|
| [core/food.js](core/food.js) | Functions, objects, arrays and scaling. Follow 1 serving through portion, sum and intake. |
| [core/dates.js](core/dates.js) | Local calendar keys, week boundaries and UTC date math. |
| [core/coach.js](core/coach.js) | Goal pace, projected date, daily targets, weight smoothing, data gates and weekly review. |
| [tests/core.test.js](tests/core.test.js) | Change one hypothetical input and predict the output before running Jest. |
| [storage/store.js](storage/store.js) | Zustand actions, immutable changes and saving before updating the screen. |
| [storage/db.js](storage/db.js) · [storage/db.web.js](storage/db.web.js) | Platform-specific adapters. Android stores changed day records and collections in SQLite transactions. |
| [app/index.js](app/index.js) | Navigation, state, prompts and the temporary plate. |
| [ui/kit.js](ui/kit.js) | React props, visual tokens, charts and reusable controls. |
| [Dashboard](ui/Dashboard.js) · [Food](ui/Food.js) · [Strategy](ui/Strategy.js) | Form state, event handlers and how each feature uses the shared functions. |

To add a nutrient, extend the group in Food.js, keep its unit explicit, then add portion and backup tests. To change a coaching rule, write the failing history case first and update the pure function. For a schema change add a migration before validation in both storage adapters. Keep immutable portions and accepted plan history intact.

## Coaching model and limits

This build implements an independent preview. See [coach.js](core/coach.js) and the [calculation tests](tests/core.test.js) for the current behavior.

- Automatic setup uses the [published MacroFactor BMR equations](https://macrofactor.com/macrofactors-bmr/) with approximate Pace activity factors. Without lean mass it uses height, weight, age and sex. With lean mass it uses the body composition or athlete equation. [Cunningham](https://pubmed.ncbi.nlm.nih.gov/7435418/) requires explicit selection and lean mass. The manual starting estimate seeds the dynamic series. Static mode freezes expenditure and pauses weekly proposals without changing saved targets. Pace is a signed weekly percentage. The projected date assumes the selected pace continues. A capped budget or manual override can make that date unrealistic.
- The trend uses robust daily smoothing. Later weigh-ins can revise past estimates. Gaps over 35 days separate the calculation into segments. The chart connects them with lower-confidence interpolated estimates, including in its range summary. The last estimate expires after six days. Interpolated weights never count as weigh-ins. The weight-only insight uses the last seven days including today. It requires three measured weights.
- The Expenditure dashboard replays complete records through yesterday. Each update requires four complete days in the last seven, including yesterday, and a paired weight in that week. For startup it requires three paired weights spanning at least five days. Subsequent estimates require two spanning three days. The rate is smoothed across up to 28 calendar days of paired weights, with a bounded correction from the most recent 14 days. Missing or partial days contribute neither calories nor weight. A hold carries the previous estimate into the chart and its calendar average.
- The independent display model subtracts an estimated daily change in stored energy from mean intake. It uses a symmetric approximation of 7,700 kcal/kg for both directions and limits the rate to 1.2% of body weight per week. Initial observations outside 1,200–5,500 kcal/day are skipped. Later inputs are bounded to that range. Each update closes up to 8% of the gap, with less influence for sparse data and a maximum step of 20 kcal/day. Flux is an exponential average of absolute update sizes with a 20% weight on the newest change. These are experimental modeling choices, not measured physiology. The Imported view plots the original file values without filling gaps or feeding them to coaching.
- Coaching uses the seven calendar days through yesterday. It uses the median slope between pairs of measured weights as a baseline. It smooths deviations from that baseline with the chart smoother and adds the weekly change in those deviations back to the slope. This preserves steady changes over a short window. The chart itself uses longer history, so the rates can differ. It checks how much the rate changes when each reading is omitted. If that change or the absolute rate exceeds 1.2% of median weight per week, coaching holds. Estimated maintenance equals weighted mean complete-day intake (linear weights from 1 on the first day to 2 yesterday, normalized over complete days) minus weekly change in kg times 7,700 divided by seven. This conversion is approximate and a short window is sensitive to fluid shifts.
- The window needs five complete nutrition days, three of them with a weigh-in. A partial or unlogged day contributes neither calories nor weight to maintenance. Confirmed fasts count as zero. A missing or incomplete yesterday holds coaching. The last reliable estimate stays visible with its date. The current day and future plans are excluded. Insufficient or unstable evidence holds the plan. The limits are conservative product choices, not medically established thresholds.
- The review holds the current target when the budget would move it against the correction needed to reach the planned pace (ignoring differences smaller than 0.005 kg/week). Otherwise it applies half the budget difference with at least six complete days, five paired weights spanning at least five days, and single-reading influence at most 0.6% of median weight per week. With less confidence it applies one quarter. Changes below 40 kcal in the underlying budget are ignored and the adjustment is capped at 100 kcal/day. Static mode holds the plan. Manual approval is the default. Turn on automatic weekly adjustments in Strategy to apply eligible higher-confidence proposals while Pace is open on a main tab. This needs six complete food days including yesterday, at least five paired weights spanning five days, and a current maintenance estimate. Conflicts with the longer trend, influential outliers and insufficient evidence leave the plan unchanged. A same-day undo restores the previous plan, records the reversal and turns automation off. Restoring a backup or saving a new or edited program also turns automation off. A decision blocks another for seven days.
- Projections and calorie targets have no clinical or individual accuracy validation. Avoid using the coaching preview for minors, pregnancy, breastfeeding, eating disorder recovery or prescribed diets. See [NIDDK's planner scope](https://www.niddk.nih.gov/bwp). Obtain qualified professional guidance before relying on targets.

## Release status

The current scope covers core personal logging, an original dark UI and a testable coaching prototype. Additional work includes physical Android QA, accessibility and performance testing, native camera and backup round trips, validated dietary safety limits, release signing and release assets. AI and label recognition, public food search, full customization, widgets and photo tracking are outside this build. See [the plan](PLAN.md) and [browser tests](scripts/smoke.js).
 
## Testing with Pace Dev

Run **Android development build** on GitHub Actions once and install its ARM64 APK on your phone. Keep Pace Nutrition installed. The two apps have separate local databases. Use sample data in Pace Dev.

1. Connect the PC and phone to the same trusted Wi-Fi network.
2. Double-click **Start Pace Dev.cmd** in the project folder, or run `npm run dev`. Keep that terminal open.
3. Open Pace Dev, select the development server or scan the terminal QR code. If discovery fails, enter the local HTTP address shown by Metro in the app.
4. Save a JavaScript edit to refresh. Press R in the terminal for a full reload. Press Ctrl+C to stop serving.

Native module, permission, Expo SDK and native configuration changes need another development build. To use changes offline in Pace Nutrition, build the regular **Android personal preview**. Do not distribute the development APK.


### MacroFactor migration

Use More → Import from Excel. Back up first and choose the original XLSX export. The preview runs locally. Daily totals and micronutrients, notes, scale weights, supported custom foods and historical references are optional. Existing values are kept by default. Replacement never overwrites itemized food days, confirmed fasts or existing foods. Imported weights take priority over automatic sync on the same date.

Partial Logging uses day/month/year. Explicit partial dates, unmarked totals and today start incomplete. Only select the unmarked confirmation if those days are known to be complete. Zero or absent calories never create a fast. Review individual days in Nutrition history. Imported energy, trend and goal references are read-only and cannot modify targets. An adaptive goal uses a fresh reliable maintenance estimate when available, unless a manual starting value is supplied.
