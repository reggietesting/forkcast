# Forkcast

A personal food diary, macro and weight-trend tracker that runs as a home-screen app on iPhone. All data stays on the phone.

## Install on iPhone

1. Open the site in **Safari** (not Chrome).
2. Tap the **Share** button, then **Add to Home Screen**, then **Add**.
3. Open Forkcast from the home-screen icon. It runs full-screen and works offline.

The home-screen app keeps its data separately from Safari. Back up from More → Backup & restore before deleting the icon.

## Features

- Food search: 12,714 built-in USDA foods (offline) plus online brand search (Open Food Facts and USDA)
- Barcode scanning with the camera, plus nutrition-label photo reading (on the device)
- Diary with meals, quick add, copy yesterday, saved meals, favorites, recent and frequent foods, suggestions by time of day
- Calorie and macro goals for losing, maintaining or gaining; an adaptive target that learns your real maintenance from your weight trend; weekly calorie banking; refeed days and diet breaks
- "What fits?" suggestions for your remaining macros
- Weight trend, goal projection, body measurements, Navy body-fat estimate, progress photos with before/after compare
- Weekly report card, streaks, calendar heatmap, micronutrient flags
- Recipe builder with paste-to-import, a 7-day meal planner and a grocery list
- Fast-food menus for 25 major US chains (986 items from each chain's official nutrition info): sizes, add/remove options, a meal and combo builder, and a saved "usual" per restaurant; restaurant items also appear in normal search
- Rough estimates for other restaurants
- Water, exercise, caffeine, alcohol and a fasting timer
- Apple Health steps, active energy and weight through an iOS Shortcut
- Calendar HUD look with four themes (Moonlight, Dark Hour, Crimson, Daylight), screen-wipe transitions, your own background and portrait art, backup and restore

## Develop

```
npm install
npm run dev
npm run build
```

Pushing to `main` builds the site and publishes it to GitHub Pages through `.github/workflows/deploy.yml`.

Food data: USDA FoodData Central (public domain), Open Food Facts (ODbL), and each restaurant chain's own published US nutrition information (sources listed in each `public/data/restaurants/*.json`).
