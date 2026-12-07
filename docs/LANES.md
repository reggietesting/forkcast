# Forkcast feature lanes

Forkcast is a personal calorie tracker that runs as a home-screen web app (PWA) on the owner's iPhone. React 19 + TypeScript + Vite. All data lives on the phone (IndexedDB). No server, no accounts, no paid APIs.

The core is built. Four lanes build the remaining features in parallel. Each lane owns ONLY the files listed under it.

## Hard rules for every lane

1. **Write no code comments at all.** No `//`, no `/* */`, no JSX `{/* */}`, no doc blocks. The owner deletes them on sight. Put explanations in your final report instead.
2. **No named-constant header blocks.** Do not put `const MAX_X = 5` style blocks at the top of files or functions. Write numbers inline where used. Data tables (lists of foods, activities, etc.) are fine as `const` arrays.
3. **Only touch your own files.** Never edit core files (`src/types.ts`, `src/store.ts`, `src/calc.ts`, `src/nutrients.ts`, `src/dates.ts`, `src/actions.ts`, `src/food/*`, `src/ui/kit.tsx`, `src/ui/nav.tsx`, `src/ui/icons.tsx`, `src/ui/actionsheet.tsx`, `src/screens/*`, `src/App.tsx`, `src/main.tsx`, `src/index.css`) or another lane's files. If you truly need a core change, do without it and describe the change you want in your final report.
4. Your CSS goes in your own stylesheet (path given per lane), imported at the top of your lane's main file. Reuse the global classes listed below first. Use the CSS variables, never hardcoded colors (except `#fff` on accent buttons).
5. **Typecheck must pass for your files**: run `npx tsc -p tsconfig.app.json` from the project root `C:\Users\obida\OneDrive\Desktop\ClaudeProjects\NewTest\forkcast`. `noUnusedLocals` and `noUnusedParameters` are on, so unused imports and variables fail the build. Other lanes edit at the same time, so ignore errors located in files you do not own, but leave zero errors in yours. Do NOT run `npm install`, the dev server, or a build. Do not add dependencies; all needed ones are installed (`idb-keyval`, `barcode-detector`, `tesseract.js`).
6. iPhone first: everything must work on a 375–430 px wide touch screen in iOS Safari (home-screen mode). Tap targets ≥ 44 px. Inputs use `inputMode="decimal"` for numbers (the `NumberField` kit component already does this). Font size 16 px on inputs (global CSS handles it).
7. Exported function and component names listed in your lane are a contract; other code already imports them. Keep the exact names and signatures.
8. Keep the tone friendly and plain. No medical claims.

## Core API you build on

### State (`src/store.ts`)
- `useAppState(): AppState`: whole state, re-renders on any change. Use for screens.
- `useStore(selector)`: **the selector must return an existing slice or a primitive** (e.g. `s => s.goals`, `s => s.settings.theme`). Never return a new object/array from a selector (infinite render loop). For derived data use `useAppState()` + `useMemo`.
- `setState(draft => { mutate draft })`: draft is a deep clone; mutate it freely (or return a new state). Persists automatically.
- `getState()`, `replaceState(next)`, `migrate(raw)`, `defaultState()`, `saveNow()`, `uid()`.

### Types (`src/types.ts`), read the file
`Food { id, name, brand?, source: 'local'|'usda'|'off'|'custom'|'recipe'|'quick', per100: Nutrients, servings: {label, grams}[], gramsKnown, barcode? }`. Nutrients are ALWAYS stored per 100 g. Units: kcal; protein/fat/carbs/fiber/sugar/satFat/alcohol in g; sodium/cholesterol/potassium/calcium/iron/vitC/magnesium/caffeine in mg; vitD/vitA in µg.
`Portion { food, grams, servingLabel, qty }`: grams is the total eaten; servingLabel is one of the food's serving labels, or `'g'`/`'oz'`.
`DiaryEntry = Portion & { id, date, meal, time }`. Dates are local `YYYY-MM-DD` strings.
`AppState`: profile, goals, diary, dayFlags, weights (kg), measurements (cm), photos (metadata only; blobs live in idb-keyval under key `photo:<id>`), water (ml per date), exercise, health (per date), fasting, savedMeals, customFoods, recipes, plan (date → PlanItem[]), grocery, favorites, notes, settings.

Weights are stored in kg and lengths in cm. Show them in the user's units with `kgToDisplay`/`displayToKg`/`weightUnit`/`cmToDisplay`/`displayToCm`/`lengthUnit` from `src/calc.ts`.

### Calculations (`src/calc.ts`)
`bmr`, `staticTdee`, `latestWeight`, `sortedWeights`, `trendSeries(s): {date, kg?, trend}[]` (one point per day from first to last weigh-in; `kg` set only on real weigh-in days), `trendAt`, `dayEntries(s,date)`, `dayIntake(s,date): Nutrients`, `isCompleteDay`, `adaptiveTdee(s, asOf?) → {tdee, observed, confidence, completeDays, windowDays, avgIntake, trendChangeKg} | null`, `maintenance`, `exerciseFor`, `goalDelta`, `targetFor(s, date) → {kcal, protein, carbs, fat, maintenance, notes[]}`, `weekSummary(s, date) → {start, days[{date,kcal,target,logged}], budget, consumed, remaining}`, `trendRateKgPerWeek(s, days?)`, `projection(s) → {etaDate, weeks, basis} | null`, `loggingStreak(s)`.

### Nutrients (`src/nutrients.ts`)
`NUTRIENTS: {key, label, unit, kind: 'macro'|'limit'|'target', target?(sex, kcal)}[]`, `NUTRIENT_BY_KEY`, `portionNutrients(portion)`, `sumNutrients`, `totalOf(portions)`, `fmt(n, digits?)`, `fmtNutrient(key, v)`, `describePortion(portion)`.

### Dates (`src/dates.ts`)
`toKey`, `fromKey`, `today()`, `addDays(key, n)`, `daysBetween(a, b)`, `weekStart(key)` (Monday), `range(start, end)`, `weekday(key)` (0 = Sunday), `formatDay`, `formatShort`, `formatDuration(ms)`.

### Actions (`src/actions.ts`)
`logPortion(date, meal, portion)`, `logPortions`, `updateEntry`, `removeEntry`, `copyDay`, `copyYesterday`, `addWater`, `setWeight(date, kg)`, `setDayFlag`, `saveCustomFood(food)`, `toggleFavorite`, `saveMealFrom(name, portions)`.

### Food (`src/food/*`)
- `local.ts`: `searchLocal(q, limit?) → Promise<Food[]>` (12,605 built-in USDA foods, offline), `localFoodByName(exactName)`, `loadLocal()`, `normalizeQuery`, `scoreName`.
- `remote.ts`: `searchOff(q)`, `searchUsdaBranded(q)`, `lookupBarcode(code) → Promise<Food | null>` (Open Food Facts first, then USDA branded by UPC), `RateLimited`.
- `library.ts`: `recipeToFood(recipe)` (food id `r:<recipe.id>`), `quickFood(name, nutrients)`, `quickPortion(name, nutrients)` (a Portion whose per100 holds the whole entry's nutrients with grams=100), `myFoods`, `usageStats`, `recentFoods`, `frequentFoods`, `suggestedFor`, `searchMine`, `newCustomFood()`.

### Navigation and UI
- `src/ui/nav.tsx`: `openSheet(node)` pushes a full-screen page that slides up; `closeSheet()` closes the top one; `toast(text)`.
- `src/ui/actionsheet.tsx`: `openActions(title, [{label, danger?, run}])` iOS-style action menu.
- `src/ui/kit.tsx`: `SheetPage({title, right?, footer?, children, onClose?})` (wrap every sheet in it; it renders Close at top left), `Card({title?, right?, children, onClick?})`, `Row({title, sub?, right?, onClick?})`, `Segmented({value, options:[{value,label}], onChange})`, `NumberField({label?, value, onChange, suffix?, placeholder?, autoFocus?})`, `TextField({label?, value, onChange, placeholder?, multiline?})`, `Toggle({label, sub?, value, onChange})`, `Progress({value, max, color?, over?: 'bad'})`, `Ring({value, max, size?, stroke?, color?, children})`, `Empty({title, sub?, action?})`, `Chip({on?, onClick})`, `confirmAction(text)`.
- `src/ui/icons.tsx`: IconToday, IconProgress, IconInsights, IconPlan, IconMore, IconPlus, IconSearch, IconBarcode, IconLabel, IconChevronLeft, IconChevronRight, IconStar, IconTrash, IconCopy, IconBolt, IconClock, IconDrop, IconFlame. Inline SVG with `stroke="currentColor"`. You may define extra small icons inside your own files.
- `src/screens/AddFood.tsx`: `openAddFood(date, meal, onPick?, pickLabel?)` opens the full food search. With `onPick(portion, meal)` it calls you back instead of logging (use it to pick recipe ingredients or plan items). `openFood(food, date, meal, onPick?, pickLabel?, initialPortion?)` opens one food's portion screen. `QuickAdd({onDone(portion), title?})`.
- `src/screens/FoodDetail.tsx`: `MEALS` ([{value,label}] for breakfast/lunch/dinner/snacks), `PortionEditor({value, onChange})`, `NutritionTable({n})`, `MacroDots({n})`, `SourceBadge({food})`, `unitOptions(food)`, `defaultPortion(food)`.
- `src/screens/Onboarding.tsx`: `ACTIVITY_LEVELS` ([{value, label, sub}]).

### Global CSS classes (`src/index.css`)
Layout: `.screen` (a tab's scroll container; already pads for the safe area and tab bar), `.screen-title` with an `h1` inside (the tab header row), `.card`, `.card-head`, `.row`, `.row-main`, `.row-title`, `.row-sub`, `.row-right`, `.grid2`, `.grid3`, `.btn-row`, `.section-label`, `.stat-grid`/`.stat`/`.stat-val`/`.stat-lbl`, `.notice`.
Controls: `.btn`, `.btn.primary`, `.btn.danger`, `.btn.block`, `.link`, `.icon-btn`, `.chip`/`.chip.on`, `.chips` (horizontal scroller), `.search`, `select.plain`, `.switch`.
Text: `.muted`, `.small`, `.num` (tabular numbers), `.big-num`, `.label-xs`, `.pill`, `.pill.good|bad|warn|accent`, `.loading`, `.badge-src`, `.dot`.
Variables: `--bg --surface --surface2 --text --muted --line --track --accent --accent-soft --good --bad --warn --protein --carbs --fat --water --radius --safe-top --safe-bottom`. The theme switches between dark and light via `:root[data-theme='light']`.

Every tab screen starts with:
```tsx
<div className="screen">
  <div className="screen-title"><h1>Progress</h1>{optional right-side button}</div>
  ...cards...
</div>
```

---

## Lane A: Scanning and custom foods

Files you own: `src/features/scan/**` (stylesheet: `src/features/scan/scan.css`).

Contract (keep these exports in `src/features/scan/scan.tsx`; you may split into more files inside the folder):
- `openBarcodeScanner(onFood: (f: Food) => void): void`
- `openLabelScanner(onFood: (f: Food) => void): void` (you may add an optional second param `barcode?: string`)
- `openCustomFoodEditor(initial: Food | undefined, onSave?: (f: Food) => void): void`

### Barcode scanner
- Full-screen sheet with a live rear camera: `navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false })`, a `<video playsInline muted autoPlay>`, a framing box overlay, and a hint line.
- Detection: `import { BarcodeDetector, prepareZXingModule } from 'barcode-detector/ponyfill'`. Call `prepareZXingModule({ overrides: { locateFile: (path, prefix) => path.endsWith('.wasm') ? new URL('scan/zxing_reader.wasm', document.baseURI).href : prefix + path } })` ONCE at module level, before creating a detector. The wasm file is already at `public/scan/zxing_reader.wasm`. Formats: `['ean_13', 'ean_8', 'upc_a', 'upc_e']`. Run `detector.detect(video)` about every 200 ms (a `requestAnimationFrame` loop throttled by time, or `setTimeout`), never overlapping calls.
- When a code is read: stop detecting, vibrate if `navigator.vibrate` exists, show "Looking up 0123…". First check `getState().customFoods` for a matching `barcode` (compare with leading zeros stripped). Otherwise `lookupBarcode(code)`. Found → `closeSheet()` then `onFood(food)`. Not found → show a panel with: "Scan the nutrition label" (opens the label scanner with this barcode), "Enter it manually" (opens `openCustomFoodEditor` with a new food carrying this barcode), "Scan again". Network failure → say you're offline and offer the same options.
- A torch button when `track.getCapabilities?.().torch` is truthy (`track.applyConstraints({ advanced: [{ torch: on }] })`).
- A "Type the number" fallback field (digits only, 8–14 digits).
- A "Use a photo" fallback: `<input type="file" accept="image/*">`; decode the picked file with `createImageBitmap(file)` and `detector.detect(bitmap)`.
- If camera permission is denied or unavailable, show a friendly message plus the photo and typing fallbacks.
- Always stop every camera track when the sheet closes or unmounts (useEffect cleanup) and when a code is found.

### Nutrition label scanner (OCR)
- A sheet with "Take photo / choose photo" (`<input type="file" accept="image/*" capture="environment">` plus a second input without `capture` for the library), a preview of the image, and a progress bar while reading.
- Preprocess on a canvas: scale so the longer side is about 1800 px, convert to grayscale, and raise the contrast.
- OCR with tesseract.js v7: `const { createWorker } = await import('tesseract.js')` (dynamic import keeps it out of the main bundle). `createWorker('eng', 1, { workerPath: new URL('ocr/worker.min.js', document.baseURI).href, corePath: new URL('ocr/core', document.baseURI).href, langPath: new URL('ocr/lang', document.baseURI).href, gzip: true, logger: m => update progress when m.status === 'recognizing text' })`. Files present: `public/ocr/worker.min.js`, `public/ocr/core/tesseract-core-{lstm,simd-lstm,relaxedsimd-lstm}.wasm.js`, `public/ocr/lang/eng.traineddata.gz`. `await worker.recognize(canvas)`, then `await worker.terminate()`.
- Parse the text into a pure function `parseLabel(text): ParsedLabel`, exported from its own file `src/features/scan/parseLabel.ts` so it can be unit-checked. Handle:
  - US FDA labels: "Serving size 2/3 cup (55g)", "Serving Size 1 bar (40 g)", "Calories 230", "Total Fat 8g", "Saturated Fat 1g", "Trans Fat 0g", "Cholesterol 0mg", "Sodium 160mg", "Total Carbohydrate 37g", "Dietary Fiber 4g", "Total Sugars 12g", "Includes 10g Added Sugars" (ignore added), "Protein 3g", "Vitamin D 2mcg", "Calcium 260mg", "Iron 8mg", "Potassium 240mg". Also "Calories per serving", "Amount per serving".
  - EU/UK labels per 100 g: "Energy 1046 kJ / 250 kcal", "Fat 9.5g", "of which saturates 1.2g", "Carbohydrate 30g", "of which sugars 5g", "Fibre 3g", "Protein 10g", "Salt 0.8g" (sodium mg = salt g × 400). If the text says "per 100g" / "per 100 g" / "100g", treat the values as per 100 g.
  - OCR noise: the letter O read for zero inside numbers, `l`/`I` for 1, commas as decimal points, a stray `9` where `g` should be after a number (e.g. "Protein 39" when the label says "3g": if a number ending in 9 sits where a gram value is expected and dropping the 9 gives a plausible value, prefer that, but never alter a value followed by a real "g").
  - Fractions in serving size (1/2, 2/3, 1 1/2).
  - Output: `{ servingLabel?: string; servingGrams?: number; per: 'serving' | '100g'; values: Partial<Record<NutrientKey, number>>; found: string[] }`.
- After parsing, open the custom food editor pre-filled (values per serving plus serving grams, or per-100 g values with a 100 g serving), plus the barcode if one was passed. Show a notice on the editor: "Check the numbers. Label reading can make mistakes."
- Write a small Node check script `src/features/scan/parseLabel.check.ts` is NOT allowed (it would be bundled). Instead put 6+ realistic sample label texts and expected values in your final report, and verify `parseLabel` with a throwaway script in the scratchpad directory `C:\Users\obida\AppData\Local\Temp\claude\s\866968504963\scratchpad\` (e.g. compile the parser with `npx tsc` into the scratchpad, or copy it to a `.mjs` there and run with `node`). Report the results.

### Custom food editor
- `openCustomFoodEditor(initial, onSave)`. Fields: Name (required), Brand, Barcode, serving description (e.g. "1 bar"), serving weight in g, a "I don't know the weight" toggle (then `gramsKnown: false`, and a single serving of virtual 100 g), and nutrients PER SERVING: Calories (required), Protein, Carbs, Fat, plus an expandable "More nutrients" with Fiber, Sugar, Saturated fat, Sodium, Cholesterol, Potassium, Calcium, Iron, Vitamin C, Vitamin D, Vitamin A, Magnesium, Caffeine, Alcohol.
- Accept an `initial` food with an empty name (new) or an existing custom food (edit; keep the same id). When `initial` comes from the label scanner, pre-fill from its per100 and first serving.
- Convert to `per100 = perServing × 100 / servingGrams`. `servings = [{ label: description || '1 serving', grams }]`. Source `'custom'`. id stays `initial.id` if it starts with `c:`, otherwise `newCustomFood().id`.
- Calories auto-suggest from macros (4/4/9) as a placeholder when blank.
- Save → `saveCustomFood(food)`, `toast('Saved')`, `closeSheet()`, then `onSave?.(food)`. Existing custom food → also a Delete button (confirm, then remove it from `customFoods` and `favorites`).

---

## Lane B: Progress, Insights, charts

Files you own: `src/features/progress/**`, `src/features/insights/**`, `src/ui/charts.tsx`. Stylesheets: `src/features/progress/progress.css`, `src/features/insights/insights.css`.

Contract: `src/features/progress/ProgressTab.tsx` default export `ProgressTab()`; `src/features/insights/InsightsTab.tsx` default export `InsightsTab()`.

Before writing chart code, load the `dataviz` skill with the Skill tool and follow its guidance where it fits this app's palette (use this app's CSS variables).

### Charts (`src/ui/charts.tsx`), pure SVG, no libraries
- `LineChart({ points: {x: string /*date*/, y?: number, trend?: number}[], goal?: number, height?, unit, formatY? })`: dots for real weigh-ins (`y`), a smooth line for `trend`, a dashed horizontal goal line, 3–4 y-axis gridlines with labels, first/middle/last date labels on the x axis. Width is responsive: measure the container with a `ResizeObserver` (or use `viewBox` with `preserveAspectRatio="none"` only for paths while keeping text unscaled). Tap or drag anywhere shows a tooltip with the nearest day's values.
- `BarChart({ bars: {label: string, value: number, target?: number}[], height?, unit })`: bars colored `--good` when within ±10% of target, `--warn` when over, `--muted`/track when 0, with a target tick per bar.
- `Heatmap({ cells: {date, level: 0|1|2|3, title?}[], weeks })`: GitHub-style calendar, columns = weeks, rows = Mon–Sun, with month labels.
- `Sparkline({ values: number[], height? })`.
- `Donut({ parts: {value, color, label}[], size? })` for macro split.

### Progress tab
- Title "Progress".
- **Weigh-in card**: a weight input in the user's units for today (pre-filled if today exists) plus a Save button → `setWeight(today(), displayToKg(v, units))`. Show the current trend weight (last `trendSeries` point) big, scale weight small, and change over 7 days and 30 days based on the trend (green when moving toward the goal mode's direction, red when away; maintain counts within ±0.25 kg as good).
- **Chart card**: range chips 1M / 3M / 6M / 1Y / All. `LineChart` of scale dots + trend line + goal line (`goals.targetWeightKg`) in display units.
- **Projection card**: from `projection(s)`: "At your current pace you'll reach 72.0 kg around Mar 4 (9 weeks)", noting when the estimate uses the planned rate vs the actual trend. Also show `trendRateKgPerWeek` as "Losing 0.4 kg/week" (or gaining). Handle no goal set (prompt the user to set one in More → Goals) and too few weigh-ins.
- **History**: the last 30 weigh-ins (newest first) with the date, weight, and change vs the previous one. Tap → action sheet: Edit (sheet with a NumberField) or Delete.
- **Measurements card**: "Add measurements" sheet (date defaults to today; waist, hips, chest, arm, thigh, neck in display length units, body fat %). Show each metric's latest value and change since the first entry, plus a `Sparkline`. If waist + neck (+ hips for female) + height are known and no body fat % was entered, show the U.S. Navy body-fat estimate (cm formulas: male `495 / (1.0324 − 0.19077·log10(waist − neck) + 0.15456·log10(height)) − 450`; female `495 / (1.29579 − 0.35004·log10(waist + hip − neck) + 0.22100·log10(height)) − 450`), labeled as an estimate.
- **Progress photos card**: Add photo (`<input type="file" accept="image/*">`, choose pose front/side/back, date defaults to today). Downscale to max 1280 px long side, JPEG quality 0.82 via canvas → Blob → `set('photo:' + id, blob)` from `idb-keyval` → push `{id, date, pose}` to `state.photos`. Grid of thumbnails (load blobs with `get`, `URL.createObjectURL`, revoke on unmount), filter by pose. Tap → full-screen viewer with date, delete (also `del('photo:' + id)`). **Compare**: pick two photos (defaults: earliest and latest of the same pose) → side-by-side view plus a draggable before/after slider overlay, with dates and the weight change between them (trend at each date).

### Insights tab
- Title "Insights".
- **This week report card**: this week (Mon–today) vs last week: average calories on logged days, average protein, days logged, days within ±10% of target, days protein target hit (≥ 90%), and trend weight change. Give a letter grade (A–F) from a transparent score (e.g. logging consistency 40%, calorie adherence 40%, protein 20%) and 2–3 plain-language highlights ("Protein goal hit 5 of 7 days").
- **Weekly budget card** (always show; when `goals.weeklyBudget` is on, explain banking): `weekSummary` as a 7-bar `BarChart`, budget vs consumed, remaining, and per-remaining-day allowance (`remaining / days left including today`).
- **Calories card**: last 14 or 30 days (chips) `BarChart` of intake vs target per day, plus the average.
- **Macro split card**: `Donut` of the last 7 days' average protein/carbs/fat calories vs the target split.
- **Streaks card**: current logging streak (`loggingStreak`), longest streak ever, total days logged. `Heatmap` of the last 16 weeks: level 0 = nothing logged, 1 = logged but way off (>20%), 2 = within 20%, 3 = within 10% of target.
- **Adaptive target card**: from `adaptiveTdee(s)`: estimated maintenance, confidence %, complete days used, average intake, trend change, and the static formula estimate (`staticTdee`) for comparison. Plain explanation: "Your weight trend and what you ate say you burn about 2,480 kcal a day." When null: explain what's needed (10+ fully logged days in the last 4 weeks and about 10 days of weigh-ins). Mention whether `goals.adaptive` is on.
- **Nutrients card**: the 7-day average per day for every non-macro `NUTRIENTS` entry vs `info.target(profile.sex, targetKcal)`. `kind:'target'` below 70% on average → pill "Low" (warn); `kind:'limit'` above 100% → pill "High" (bad). `Progress` bars. Note that packaged foods often lack vitamin data, so totals can be underestimated. Tap a nutrient → sheet listing the foods that contributed most to it over the last 7 days.
- Every card must handle an empty diary gracefully.

---

## Lane C: Plan tab, recipes, groceries, What fits?, Eating out

Files you own: `src/features/plan/**` (stylesheet `src/features/plan/plan.css`).

Contract:
- `src/features/plan/PlanTab.tsx` default export `PlanTab()`
- `src/features/plan/whatFits.tsx` export `openWhatFits(date: string): void`
- `src/features/plan/eatingOut.tsx` export `openEatingOut(date: string, meal: Meal): void`
- `src/features/plan/recipes.tsx` export `openRecipeEditor(recipe?: Recipe): void` (new export; nothing imports it yet)

### Plan tab
Title "Plan"; a `Segmented` at the top: Meal plan / Groceries / Recipes.

**Meal plan**
- Day chips for today + the next 6 days (formatDay labels), with the selected day highlighted.
- For the selected day: a card per meal (use `MEALS`) listing `state.plan[date]` items for that meal (name, `describePortion`, kcal); "+ Add" → `openAddFood(date, meal, (p, m) => push { ...p, id: uid(), meal: m } into plan[date], 'Add to plan')`. Tap an item → action sheet: Log it now (`logPortion` to that date + remove from plan), Edit amount (sheet with `PortionEditor`), Remove.
- A totals card: planned kcal/protein/carbs/fat vs `targetFor(s, date)` with `Progress` bars.
- Buttons: "Log whole day to diary" (logs every item to its meal on that date, clears that day's plan, toast), "Copy plan to…" (pick another of the 7 days), "Add a saved meal" (list `savedMeals` → add their portions to a chosen meal), "Clear day".

**Groceries**
- "Build from plan" with chips 3 days / 7 days: for each plan item in the window, recipe foods (`food.id` starting with `r:`) expand into their recipe's ingredients scaled by (portion grams ÷ recipe cooked-or-raw total grams); everything else aggregates by food id, summing grams. Item text: `Chicken breast — 900 g (2.0 lb)` for weight; for foods without known grams use `3 × <serving label>`. Merge into `state.grocery` without duplicating identical texts.
- A manual "Add item" text field.
- A checklist (tap to toggle `checked`, checked items move to the bottom with a strikethrough), "Clear checked", "Clear all" (confirm), "Share list" → `navigator.share({ title: 'Groceries', text })` when available, else `navigator.clipboard.writeText` + toast.

**Recipes**
- A list of `state.recipes` with per-serving kcal and macros. "New recipe" button. Tap → editor.
- `openRecipeEditor(recipe?)`: name, number of servings, optional cooked total weight (g) ("weigh the finished pot for accuracy"), notes, and an ingredients list (each row: name, `describePortion`, kcal; tap → edit amount with `PortionEditor` or remove). "+ Add ingredient" → `openAddFood(today(), 'dinner', (p) => add to ingredients, 'Add ingredient')`. A live per-serving nutrition summary (use `recipeToFood` + `portionNutrients` on one serving) and a `NutritionTable`. Save → upsert into `state.recipes`; Delete (confirm). From the list or editor: "Log a serving" → `openFood(recipeToFood(r), today(), 'dinner')`.
- **Import from text**: a textarea where the user pastes ingredient lines ("2 cups all-purpose flour", "200g chicken breast", "1 tbsp olive oil", "3 large eggs", "1/2 tsp salt", "1 lb ground beef"). Parse quantity (integers, decimals, fractions, unicode ½ ¼ ¾ ⅓ ⅔, mixed "1 1/2"), unit (g, kg, oz, lb, ml, l, cup, tbsp, tsp, clove, slice, large/medium/small, piece), and name (drop words like chopped, diced, fresh, to taste, and parenthesized text). For each, `searchLocal(name)` and take the best hit. Grams: when the unit matches a serving label of the hit (case-insensitive word match, e.g. "cup" in "1 cup, chopped"), use that serving's grams × qty (and set servingLabel/qty to it); weight units convert directly (g, kg×1000, oz×28.35, lb×453.6, ml≈g, l×1000); otherwise use the food's first serving × qty. Show a review list: parsed line → matched food + grams, with tap-to-replace (`openAddFood` pick) and remove, then "Add N ingredients".

### What fits? (`openWhatFits(date)`)
- A sheet showing what's left today: remaining kcal/protein/carbs/fat = `targetFor` − `dayIntake`.
- Candidates: the user's foods from `usageStats(s)` (their `lastPortion`), saved meals (whole meal as a set of portions), one serving of each recipe, and a curated list of ~40 common foods resolved with `localFoodByName(name)` with a default portion from their first serving. **Every curated name must exist exactly (case-insensitive) in `public/data/foods.json`**: verify each one by searching that file (e.g. with the Grep tool or a short Python script) before you hardcode it. Pick a good spread: lean proteins, Greek yogurt, cottage cheese, eggs, protein-rich snacks, fruit, vegetables, rice, oats, bread, nuts, etc.
- For each candidate try multipliers 0.5×, 1×, 1.5×, 2× of its portion. Keep options with kcal ≤ remaining kcal + 40. Score how well the option moves the remaining macros toward zero without overshooting, weighting protein most when ≥ 25 g of protein remain. Show the top ~12 distinct foods with a "why" line ("+32 g protein for 180 kcal · leaves 240 kcal"). Tap → `openFood(food, date, mealGuess, undefined, undefined, portion)`, where mealGuess comes from the time of day (before 10:30 breakfast, before 15:00 lunch, before 21:00 dinner, else snacks).
- Over target or nothing left → a friendly message (and suggest zero-calorie options like water or black coffee).

### Eating out (`openEatingOut(date, meal)`)
- A sheet with a search box and a list of ~30 common restaurant meals with Small / Regular / Large estimates (kcal, protein, carbs, fat; typical US restaurant portions, sensible numbers). Examples: Cheeseburger + fries, Pepperoni pizza (per slice, with a slice-count stepper), Burrito, Burrito bowl, Sushi roll (per roll), Chicken caesar salad, Pasta alfredo, Spaghetti bolognese, Fried chicken (pieces), Chicken sandwich, Sub sandwich 6"/12", Steak dinner with sides, Chicken curry with rice, Ramen, Pho, Tacos (each), Pad thai, Fried rice, Breakfast platter, Pancakes stack, Bagel with cream cheese, Latte (by size), Frappuccino-style iced blended coffee, Milkshake, Ice cream (scoops), Donut, Nachos, Wings (count), Poke bowl, Gyro/shawarma, Fish and chips.
- Pick size (Segmented) and quantity → preview → "Log" → `logPortion(date, meal, quickPortion(name + ' (size)', nutrients))`, toast, close. A ±10% "they were generous / light" adjuster before logging.
- Footer note: restaurant portions vary; these are rough estimates.

---

## Lane D: More tab, Goals, Fasting, Apple Health import, Settings and backup

Files you own: `src/features/more/**` (stylesheet `src/features/more/more.css`).

Contract:
- `src/features/more/MoreTab.tsx` default export `MoreTab()`
- `src/features/more/fasting.tsx` export `FastingChip()`: a compact button (it sits inside a `.btn-row` next to a `.btn` on the Today screen, so render a `button.btn`). Inactive: "Start fast". Active: a live "⏱ 13:42:10" with a tiny progress indicator toward `targetHours`. Tap → the fasting sheet.

### More tab
Title "More". Grouped rows (`Card` + `Row` with a chevron) opening sheets:
- **Goals & targets** (Goals editor)
- **Profile** (Profile editor)
- **Fasting timer**
- **Apple Health import**
- **My foods & meals**
- **Settings**
- **Backup & restore**
- **Add to Home Screen help** (only show when `!(navigator as any).standalone && !matchMedia('(display-mode: standalone)').matches`)
- **About & data sources**

Show a small banner at the top when there's no backup in the last 14 days ("Back up your data. It only lives on this phone.") that opens Backup.

### Goals editor
- Mode (Lose / Maintain / Gain), weekly rate chips (lose 0.25/0.5/0.75/1 kg; gain 0.1/0.25/0.5 kg; shown in lb when imperial: 1 kg = 2.2046 lb), target weight (display units, optional, clearable).
- Adaptive target `Toggle` ("Learn my real maintenance from my weight trend"), showing the current adaptive estimate (`adaptiveTdee`) vs `staticTdee` when available.
- Calorie override (optional NumberField; clear = automatic).
- Protein: g per kg slider-ish NumberField (shown per lb when imperial: g/lb = g/kg × 0.4536) with presets 1.6 / 2.0 / 2.2 g/kg; fat % of calories (default 28); optional gram overrides for protein/carbs/fat (clearable).
- Weekly budget: `Toggle`, weekday chips for bank days (S M T W T F S → numbers 0–6), bank per day amount, and an explanation with a worked example from the live numbers.
- Eat back exercise %: chips 0 / 25 / 50 / 75 / 100.
- Water goal (ml, with presets), steps goal, default fasting hours.
- A sticky live preview at the top: today's `targetFor(s)` kcal and macros, recalculated as values change (edit state directly with `setState`; changes are live).

### Profile editor
Sex, birth year, height (ft/in when imperial, cm otherwise), activity level (`ACTIVITY_LEVELS` list with a checkmark), units (lb/ft vs kg/cm). Show BMR and static maintenance live.

### Fasting (`fasting.tsx`)
- Fasting sheet: a big `Ring` (size ~220) showing elapsed / target, the elapsed time (`formatDuration`), the start time, the planned end time, target chips 12 / 14 / 16 / 18 / 20 / 24 / 36 h (changing it while active updates `fasting.active.targetHours`), Start fast (default target `goals.fastingHours`) / End fast (moves it to `fasting.history` as `{start, end, targetHours}`), "Edit start time" (`<input type="datetime-local">`, not in the future), and "Cancel fast" (discard).
- Neutral phase labels by elapsed hours (e.g. 0–4 "Digesting", 4–12 "Fasting", 12–18 "Deep in it", 18+ "Long fast"). No medical or health claims.
- History: the last 20 fasts with date, duration, and whether the target was hit (pill). Stats: average length over the last 7 fasts, longest, and a current streak of consecutive days with a completed fast that hit its target.
- Live updates: a `setInterval` every 1 s while mounted (cleared on unmount). The chip on the Today screen also ticks.

### Apple Health import (`health.tsx`)
iPhone web apps cannot read Apple Health directly. The workaround: the user builds an iOS Shortcut once, which copies a line of text that the app then reads from the clipboard.
- Clear numbered instructions for building the Shortcut in the Shortcuts app:
  1. New Shortcut → add "Find Health Samples": Type Steps, Start Date is Today → add "Calculate Statistics" (Sum).
  2. Add "Find Health Samples": Type Active Energy, Start Date is Today → "Calculate Statistics" (Sum).
  3. Optional: "Find Health Samples": Type Weight, Sort by Start Date (Latest First), Limit 1.
  4. Optional: "Find Health Samples": Type Workouts, Start Date is Today → Calculate Statistics Sum of Duration (minutes).
  5. Add a "Text" action containing exactly: `FORKCAST steps=[Steps sum] active=[Energy sum] weight=[Weight] unit=lb minutes=[Workout minutes] date=[Current Date formatted as yyyy-MM-dd]` (the user inserts the variables; `unit` is `lb` or `kg` matching their Health unit).
  6. Add "Copy to Clipboard".
  7. Name it "Forkcast sync", add it to the Home Screen or set an Automation (e.g. daily at 9 PM) to run it.
  Then in Forkcast, tap "Paste from Health".
- "Paste from Health" button → `navigator.clipboard.readText()` (iOS shows a Paste confirmation; handle a rejection gracefully). Also a manual textarea fallback with a "Read" button.
- Parse robustly (pure function `parseHealthText(text)` in its own file `src/features/more/parseHealth.ts`): case-insensitive `key=value` pairs, numbers with commas or decimals, units after numbers ("8,123 steps", "412.5 kcal", "180.2 lb"), date default today. Write `state.health[date] = { steps, activeKcal, workoutMinutes, importedAt: Date.now() }`. If a weight is present, convert by unit and `setWeight(date, kg)`. Toast a summary ("Imported 8,123 steps · 412 kcal · 180.2 lb").
- Also allow typing steps manually for today.
- Verify `parseHealthText` with a throwaway Node script in the scratchpad `C:\Users\obida\AppData\Local\Temp\claude\s\866968504963\scratchpad\` and report the results.

### My foods & meals
- Custom foods: list (name, brand, kcal per first serving), tap → `openCustomFoodEditor(food)` (import from `../scan/scan`), "Create a food" → `openCustomFoodEditor(undefined)`. Swipe isn't needed; use the editor's delete.
- Saved meals: list with item count and kcal; tap → sheet showing items, Rename (TextField), Delete (confirm), "Log to today" with a meal picker.
- Favorites: list of favorited food names (resolve from customFoods, recipes via `recipeToFood`, and diary entries) with an unfavorite button.

### Settings
- Theme: System / Light / Dark (`settings.theme`).
- Units: lb/ft vs kg/cm (`profile.units`).
- USDA API key: TextField + explanation: "Brand search uses the USDA's free shared key, which is limited to a few searches an hour. Get your own free key (it takes a minute) at fdc.nal.usda.gov/api-key-signup and paste it here." Render that URL as a link with `target="_blank" rel="noreferrer"`. Store trimmed.
- Storage: show `navigator.storage.estimate()` usage if available, and whether `navigator.storage.persisted()` is true.

### Backup & restore
- Export: build `{ app: 'forkcast', exportedAt, state: getState(), photos: { [id]: dataURL } }` (read each `photo:<id>` blob with `get` from `idb-keyval`; include photos via a toggle that's on by default, showing the estimated size). Make a `File` named `forkcast-backup-YYYY-MM-DD.json`. If `navigator.canShare?.({ files: [file] })` → `navigator.share({ files: [file], title: 'Forkcast backup' })` (on iPhone this lets them save to Files or iCloud Drive); else download via an `<a download>` object URL. On success set `settings.lastBackupAt = Date.now()`.
- Restore: `<input type="file" accept="application/json,.json">` → parse → validate `app === 'forkcast'` → confirm "This replaces everything on this phone" → write photos back with `set('photo:' + id, blob)` (dataURL → Blob via `fetch(dataUrl).then(r => r.blob())`) → `replaceState(migrate(data.state))` → `saveNow()` → toast.
- Reset all data: two confirmations → `replaceState(defaultState())` + delete photo blobs (`del` each `photo:<id>`) → `saveNow()`.
- Show the last backup date.

### Add to Home Screen help
Steps for iPhone Safari: tap the Share button → "Add to Home Screen" → Add. Explain that it then opens full-screen like an app, works offline, and keeps its data separately from Safari (so back up before deleting the icon).

### About
Data sources: USDA FoodData Central (public domain; built-in database of 12,605 foods plus online branded search) and Open Food Facts (open database under the ODbL; barcode lookups and packaged foods). App version 1.0. A note that all data stays on the device.
