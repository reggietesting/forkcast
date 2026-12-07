# Forkcast visual restyle: "Calendar HUD" (Persona 3 Reload-inspired)

The owner picked direction **B: Calendar HUD**. The mockup is `design/directions.html` (middle phone). The core restyle is done in `src/index.css`, `src/ui/kit.tsx`, `src/ui/theme.tsx`, `src/App.tsx` and `src/screens/Diary.tsx`. Read those first; your job is to make your lane's screens match them. Run the dev server's output in your head against the mockup: it must look like the same app as the new Today screen, not a reskinned old one.

## Hard rules (same as docs/LANES.md)

1. **No code comments of any kind.** No named-constant header blocks; inline numbers.
2. **Touch only your lane's files** (listed in your brief). Never edit `src/index.css`, `src/ui/*`, `src/screens/*`, `src/App.tsx` or other lanes' folders. Other agents work in parallel.
3. `npx tsc -p tsconfig.app.json` from the project root must show zero errors in your files. Don't run npm install, a build, or the dev server.
4. **No copyrighted game assets.** No Persona logos, character art, game fonts, screenshots or sound. The look is built from shapes, type and colour only. Do not name Persona/Atlus anywhere in the UI.
5. Keep every feature working exactly as it does now. This is a visual pass: class names, markup and inline styles change; behaviour, data and exports do not.

## The look

- **Palette**: always use CSS variables, so all four themes (Moonlight, Dark Hour, Crimson, Daylight) work. Never hardcode hex colours, `#fff`, or `rgba(0,0,0,…)`.
  - `--bg` page, `--panel` translucent card fill (the moonlit background shows through slightly), `--surface` solid card, `--surface2` raised control fill, `--line` hairlines and outlines, `--track` empty bar track
  - `--text`, `--muted`
  - `--accent` (cyan in Moonlight) is the highlight colour; text on it is `--on-accent`
  - `--accent2` (electric blue) is the **offset shadow slab** colour behind important panels and primary buttons
  - `--ice` is a secondary light accent for small caps labels
  - `--hl` / `--hl-text` is the **inverted highlight** (white bar with navy text in Moonlight), used for selected and pressed states, like a game menu cursor
  - Semantic: `--good`, `--bad`, `--warn`; macros: `--protein`, `--carbs`, `--fat`; `--water`
- **Type**: `var(--font-display)` (Bebas Neue, always uppercase, letter-spacing about 0.04em) for titles, numbers, labels, buttons, chips and pills. `var(--font-body)` (Montserrat, weight 500–800) for sentences, food names and descriptions. Small caps labels: Montserrat 800, 10–11px, letter-spacing 0.16–0.22em, uppercase, coloured `--accent` or `--ice` (see `.label-xs`, `.stat-lbl`, `.hud-tod`). Big numbers: Bebas 28–72px with `font-variant-numeric: tabular-nums`.
- **Shape language**: **no rounded corners anywhere** (`border-radius` only 0–2px; circles only for real circular things like the ring or moon). Panels, buttons, chips, pills, bars and thumbnails are **parallelograms**, using `clip-path: polygon(Npx 0, 100% 0, calc(100% - Npx) 100%, 0 100%)` with N = 5–12px, or `transform: skewX(-6deg…-30deg)` on decorative shapes and bars (never on blocks of text you then have to un-skew). Progress tracks are skewed (`skewX(-30deg)`), like `.progress`.
  - Draw a parallelogram background on a `::before` pseudo-element with `z-index:-1` and `isolation:isolate` on the element, so the content isn't clipped. See `.btn`, `.chip`, `.pill`, `.stat`, `.notice` in `src/index.css`.
- **Depth**: no blurred drop shadows. Depth comes from a hard **offset slab**: a copy of the shape in `--accent2`, `translate(4–7px, 4–7px)`, behind the element (see `.card.hero::before`, `.btn.primary::after`, `.toast::after`). Use it on the single most important panel of a screen, primary actions, and selected cards, not on everything.
- **Selection and press**: selected items invert to `--hl` with `--hl-text` (see `.segmented button.on`, `.tab-indicator`, `.row.tappable:active`). Pressed buttons flash to `--hl` and nudge `translateX(3px)`.
- **Numbering**: list headings and ranked items use a Bebas `--accent` index like `01`, `02` (class `.idx`).
- **Headings**: a tab's `.screen-title h1` is already huge, skewed and has a blue slab underline (global CSS). Card titles are `.card-head h3` (Bebas 25px). Section labels are `.section-label` (Bebas 22px with a small cyan parallelogram in front).
- **Charts** (Lane B): flat, sharp-edged. Bars are slanted or square-topped (no rounded rects). Gridlines `--line`. Tooltips are parallelogram chips in `--hl` with `--hl-text` and Bebas numbers. Lines 2–3px with square or miter joins, dots as small diamonds or squares. The goal line is dashed `--accent`. Donut segments are butt-capped. All colours come from variables.

## Global classes you get for free (already restyled)

`.card` (translucent parallelogram panel with a cyan left edge), `.card.hero` (adds the blue offset slab), `.card-head`, `.row`/`.row.tappable` (white inversion on press), `.btn`, `.btn.primary`, `.btn.danger`, `.btn.block`, `.link`, `.icon-btn`, `.chip`/`.chip.on`, `.chips`, `.segmented`, `.field`, `.field-label`, `.field-input`, `.search`, `select.plain`, `.switch`, `.progress`, `.ring`, `.pill(.good|.bad|.warn|.accent)`, `.stat-grid/.stat/.stat-val/.stat-lbl`, `.notice`, `.section-label`, `.label-xs`, `.big-num`, `.idx`, `.empty`, `.loading`, `.badge-src`, `.slant-range` (styled range input). Prefer these over custom classes. Delete custom CSS in your lane that duplicates them with the old rounded look.

`Ring` (kit) has a new `ticks` prop for HUD tick marks.

## Motion

- Every direct child of `.screen` and `.sheet-body` already cascades in (slides from the right with a slight overshoot, staggered). Don't add competing entrance animations to whole cards.
- Inside your screens you may add small motion: list rows entering with a stagger, a selected chip's highlight sliding, a number counting up, a bar filling. Use `var(--ease-pop)` (overshoot) for entrances and `var(--ease-wipe)` for wipes. Keep durations at 160–600ms.
- Respect the motion setting: the app root has class `motion-full`, `motion-quick` or `motion-off`. Global CSS already shortens animations under `motion-off`. Don't make anything depend on animation finishing.

## Lane-specific notes

- Lane A (scan): the camera viewfinder gets a HUD frame: slanted corner brackets in `--accent`, a scanning line that sweeps, Bebas status text. The label-reading progress uses a skewed bar. The custom food editor uses the global fields.
- Lane B (progress, insights, charts): the weigh-in big number gets the Today screen's style (Bebas 60–72px with a 4px `--accent2` text-shadow offset, like `.hud-day`). Report-card grade letters are huge Bebas in a parallelogram stamp. The heatmap uses square cells (no radius) in an `--accent` ramp. Photos are parallelogram-clipped thumbnails.
- Lane C (plan, recipes, groceries, what fits, eating out): day chips become a calendar strip: weekday in small caps, big Bebas date number, the selected day inverted to `--hl` with an offset slab. Grocery checkboxes become slanted boxes that fill with `--accent` and show a strike-through. Eating-out size pickers use `.segmented`.
- Lane D (more, goals, fasting, health, settings, foods): More tab rows become a game-menu list: big Bebas labels, `.idx` numbering per group, and icons in parallelogram badges. The fasting ring uses `Ring` with `ticks` and a huge Bebas timer. Settings already shows `ThemePicker`, `MotionPicker` and `ArtPicker` from `src/ui/theme.tsx` and `src/ui/art.tsx`; leave those three components as they are, and keep them in Settings.
