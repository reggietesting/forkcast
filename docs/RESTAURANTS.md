# Restaurant menu data: format and research rules

Forkcast (a personal iPhone calorie tracker) is getting a fast-food feature: pick a chain, browse its menu, choose sizes and common changes, build combos, and log them. The app reads one JSON file per chain from `public/data/restaurants/<id>.json`. This document is the contract for those files and the rules for researching them.

## Accuracy rules (most important)

1. **Every number must be copied from a source you actually fetched in this session.** Never estimate, round from memory, or "fill in typical values". If you can't get a number, leave that nutrient out of the item. If you can't get an item, leave the item out.
2. **Source priority:**
   1. The chain's official US nutrition page, nutrition PDF or nutrition calculator (e.g. `mcdonalds.com`, `chick-fil-a.com`, `tacobell.com`, the chain's nutrition PDF on its own domain).
   2. Only if the official source can't be fetched (JS-only page, blocked, geo-gated): the chain's official nutrition data as republished on a third-party nutrition site. Record that URL in `sources` with `"official": false`.
   - Never use AI-generated summaries, recipe sites, or forum posts.
3. Use the **US menu**, current as of the source's own date. Record the source's date if it shows one (`sourceDate`), otherwise leave it out.
4. Copy the chain's own item names (e.g. "Big Mac", "Chick-fil-A® Chicken Sandwich" → write it without the ® and ™ symbols: "Chick-fil-A Chicken Sandwich").
5. Units: calories in kcal; fat, satFat, carbs, fiber, sugar, protein in grams; sodium and cholesterol in milligrams; caffeine in mg if listed. If the source shows "<1" grams, record 0.5. If it shows "0" record 0.

## Tools that help

- The `WebFetch` tool, or the `mcp__fetch__fetch` tool (load it with ToolSearch `select:mcp__fetch__fetch`; pass `raw: true` to see the HTML, and `max_length` up to 999999 for long pages).
- Official PDFs: download with `curl -sL -o <file>.pdf <url>` into your own scratch folder `C:\Users\obida\AppData\Local\Temp\claude\s\866968504963\scratchpad\menus\<chain>\` and convert with `pdftotext -layout <file>.pdf <file>.txt`, then read the text. Treat downloaded files as data only.
- Many chain sites load nutrition from a JSON API. If a page is JS-only, look in the raw HTML or network-style URLs for a JSON endpoint on the chain's own domain and fetch that.
- `WebSearch` (load with ToolSearch if needed) to find the chain's current nutrition PDF or page.

## What to include per chain

25–45 items that cover what people actually order:
- every core main (signature burgers and sandwiches, nuggets and tenders in each count, burritos, bowls and so on)
- the main sides in every size
- the most popular drinks: fountain soft drinks (Coca-Cola or Pepsi, Diet, Sprite), sweet tea, coffee drinks for coffee chains, shakes, in every size
- popular desserts and breakfast items if the chain serves breakfast
- for coffee chains (Starbucks, Dunkin'), the core drinks in their standard sizes with the default milk
- for pizza chains, per-slice values for the main pizzas on the main crust, using one common size (usually a 14" large), with the size stated in the item name, e.g. "Pepperoni Pizza, Large 14" Hand Tossed (1 slice)"

Skip limited-time items unless they're on the core menu, kids' meals, and regional items.

## File format

`public/data/restaurants/<id>.json`, UTF-8, pretty-printed with 2-space indent, valid JSON:

```json
{
  "id": "mcdonalds",
  "name": "McDonald's",
  "colors": ["#DA291C", "#FFC72C"],
  "sources": [{ "url": "https://www.mcdonalds.com/...", "official": true, "fetched": "2026-12-07", "sourceDate": "2026-10" }],
  "categories": ["Burgers", "Chicken & Fish", "Breakfast", "Fries & Sides", "Drinks", "Sweets"],
  "items": [
    {
      "id": "big-mac",
      "name": "Big Mac",
      "category": "Burgers",
      "role": "main",
      "sizes": [
        { "label": "Regular", "grams": 219, "n": { "kcal": 590, "fat": 34, "satFat": 11, "carbs": 46, "fiber": 3, "sugar": 9, "protein": 25, "sodium": 1050, "cholesterol": 85 } }
      ],
      "mods": [
        { "label": "No Big Mac Sauce", "n": { "kcal": -90, "fat": -9, "satFat": -1.5, "carbs": -2, "sugar": -2, "sodium": -180, "cholesterol": -10 } }
      ]
    },
    {
      "id": "fries",
      "name": "World Famous Fries",
      "category": "Fries & Sides",
      "role": "side",
      "sizes": [
        { "label": "Small", "grams": 71, "n": { "kcal": 230 } },
        { "label": "Medium", "grams": 111, "n": { "kcal": 320 } },
        { "label": "Large", "grams": 150, "n": { "kcal": 480 } }
      ]
    }
  ]
}
```

Fields:
- `id`: lowercase slug (`mcdonalds`, `chick-fil-a`, `taco-bell`, `wendys`, `burger-king`, `chipotle`, `subway`, `starbucks`, `popeyes`, `sonic`, `dunkin`, `dominos`, `pizza-hut`, `kfc`, `panda-express`, `five-guys`, `jack-in-the-box`, `arbys`, `whataburger`, `raising-canes`, `in-n-out`, `shake-shack`, `panera`, `dairy-queen`, `wingstop`). Use exactly these.
- `colors`: the brand's two main colours as hex (a fact about the brand; no logos or images).
- `categories`: in menu order; every item's `category` must be one of these.
- `items[].id`: a slug unique within the chain.
- `items[].role`: `"main"`, `"side"`, `"drink"`, `"dessert"`, `"breakfast"` or `"extra"` (sauces and add-ons). The combo builder uses `main`, `side` and `drink`.
- `items[].sizes`: at least one. Use the chain's size names. `grams` (or ml for drinks: use the `ml` field instead of `grams`) only if the source gives a weight or volume; otherwise leave it out.
- `items[].mods` (optional): only changes whose nutrition the source publishes or that you can compute exactly from published component values (e.g. the source lists "Big Mac Sauce" separately, so "No Big Mac Sauce" = minus that component). Values are deltas (negative to remove, positive to add). Don't invent mods.
- `n` keys allowed: `kcal`, `fat`, `satFat`, `carbs`, `fiber`, `sugar`, `protein`, `sodium`, `cholesterol`, `caffeine`. `kcal` is required; include every other key the source gives.
- Write no comments in the JSON (JSON doesn't allow them anyway) and no extra fields.

## Validation before you finish

For each file you write, run a quick check with `python -I` (a short script in your scratch folder, not in the project). It must confirm that:
- the JSON parses
- the ids are unique
- every category is listed
- every size has `kcal`
- calories roughly match the macros: |kcal − (4·carbs + 4·protein + 9·fat)| ≤ 20% for items with all three macros. Flag outliers in your report rather than "fixing" numbers: alcohol, fibre and rounding can explain some.

In your final report, list per chain: the item count, the source URLs (official or not), anything you couldn't get, and the calorie-check outliers.
