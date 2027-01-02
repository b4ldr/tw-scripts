# Tribal Wars Scripts

Quickbar scripts for Tribal Wars: Farm Shaper, Support Distance, Watchtower Highlight, Incoming Tagger, Relic Planner, Village Renamer and Nukes to Clear. The published site at https://b4ldr.github.io/tw-scripts/ lists each script with a **Copy** button for its quickbar code, a link to its stable release (in the card's header) and to its latest code, and links to mock test pages that never contact the game.

## Project layout

- `src/shared/`: reusable Tribal Wars utilities.
- `src/scripts/village-renamer/`: village-renaming modules and entry points.
- `src/scripts/farm-shaper/`: farm-shaping modules and entry point.
- `src/scripts/support-distance/`: support-distance modules and entry point.
- `src/scripts/watchtower-highlight/`: watchtower-highlight modules and entry point.
- `src/scripts/incoming-tagger/`: incoming-tagger modules and entry point.
- `src/scripts/relic-planner/`: relic-planner modules and entry point.
- `src/scripts/nukes-to-clear/`: nukes-to-clear modules and entry point.
- `test/shared/` and `test/scripts/<script-name>/`: automated tests for each area.
- `test/fixtures/village-renamer/`: real-world village-name test data.
- `test/fixtures/farm-shaper/`: simplified scout-report markup (not captured from a live world).
- `test/fixtures/support-distance/`: the Defenses table of a rally point Troops tab (trimmed to 25 villages) and the support overview (trimmed to 7 of your villages, 60 supports), both saved from a live world, with the player name, player ID and form tokens replaced.
- `test/fixtures/incoming-tagger/`: the Night Bonus table of the game settings page, saved from a live world (en158).
- `test/fixtures/watchtower-highlight/`: the incoming overview of a watchtower world (103 attacks: 4 small, 99 not yet seen by a watchtower, all labelled Ram) with its filter panel, saved from a live world, with player names and IDs, village names and form tokens replaced. Watchtower Highlight and Incoming Tagger both use it.
- `test/fixtures/relic-planner/`: saved from a live world (en158) with player names and IDs, village names, coordinates and form tokens replaced: the relics Inventory tab (`relic_inventory.html`, 99 relics and the stat list), the relics overview (`relic_overview.html`), the group menu (`load_group_menu.json`), a village list from `load_villages_from_group` (`load_villages_from_group.json`, 6 synthetic villages) and the map's `TWMap` settings (`map_config.html`).
- `test/fixtures/shared/`: pages read by shared modules, saved from a live world (en158) with names, IDs, coordinates and tokens replaced: a village overview (`village-overview.html`), the report part of a scout report (`scout-report.html`), of a scout report that saw the troops but not the buildings (`scout-report-no-buildings.html`) and of a battle report whose rams flattened the wall (`battle-report.html`).
- `test/fixtures/battle-sim/simulator-cases.json`: results of the game's own simulator (en158), each with a descriptive id, that `battle-sim.mjs` must reproduce exactly.
- `test-site/`: mock test pages and simulated game data.
- `docs/tw-api.md`: the game data sources we have confirmed (URLs, parameters, response layout) and what is still unverified.
- `docs/battle-formula.md`: the battle formula `battle-sim.mjs` uses and the simulator runs it was fitted to.
- `site/`: the landing page.
- `scripts/`: build tooling.
- `.github/workflows/pages.yml`: tests, builds and publishes the site to GitHub Pages.
- `.github/workflows/release.yml`, `.github/workflows/approval.yml`, `scripts/approval.mjs` and `approvals.json`: stable releases, their approval submissions and the approved versions (see [APPROVAL.md](APPROVAL.md)).
- `_site/`: build output (not committed). `_site/js/scripts/<script-name>/<script-name>.js` holds each built script.

Each village-renaming script is a self-contained classic JavaScript bundle. It includes the shared utilities it needs and does not require the shared bundle to be loaded first. The optional `js/shared/tribal-wars.js` bundle exposes reusable utilities as `TwScriptsCore`.

For a new script, add its modules and entry point under `src/scripts/<script-name>/`, its tests under `test/scripts/<script-name>/`, and its build entry in `scripts/build.mjs`. Import genuinely shared utilities from `src/shared/`; the build should keep each runnable script standalone.

### Shared utilities

`src/shared/` holds code any script can import:

- `game-page.mjs`: detect the current game screen (optionally also a mode, such as `{ mode: 'units' }`) and build game URLs that keep the village and sitter context.
- `game-request.mjs`: send game AJAX actions.
- `request-throttle.mjs`: space out repeated requests.
- `game-data.mjs`: read `game_data` (world, current village).
- `tribal-wars-ui.mjs`: open a dialog through the game's `Dialog` API (or a native dialog), give it an opaque, scrollable box (`dialogStyles`), show game success/error messages, escape HTML.
- `json-store.mjs`: namespaced, versioned JSON in localStorage.
- `world-config.mjs`: load and cache `interface.php` world settings, unit info and building info.
- `report.mjs`: parse an opened report (villages, defending units and their losses, scouted buildings, the attacker's morale, each side's Buffs row, the rams' damage to the wall).
- `village-overview.mjs`: read the village overview's Units widget by group (`all` = in the village, own and support; `home`, `support`, `away`, `moving`) and the defence buffs in its Active effects widget (`readVillageBuffs`).
- `buffs.mjs`: read buff lines as the game words them ("Spear fighter: +30% defense power", "+9% Wall effectiveness"; English only) and combine them into the defender's buffs for `battle-sim.mjs`.
- `battle-sim.mjs`: a battle simulator fitted to the game's own (unit stats, luck, morale, the night bonus and the defender's buffs: unit defence, a defence flag, wall effectiveness): one battle (`simulateBattle`: losses, wall in battle and wall after) and how many of the same nuke clear a village (`nukesToClear`). See `docs/battle-formula.md`.
- `units.mjs`: short unit labels (`LC`, `HC`, …) and a one-line summary of a set of units, count first (`6000 Axe`) or unit first (`Sword: 11633`).
- `buildings.mjs`: building names, minimum levels and catapult rules.
- `coordinates.mjs`: parse coordinates (one, or every `x|y` in a pasted list), distances and travel times.
- `relics.mjs`: detect the relics page; read the inventory JSON from `RelicSystem.Inventory.init([...])` (every relic with quality, range, host village, cooldown, inactive and locked state, main stat and sub-stats) and the stat list (`#inventory_filter_slot1`); give a relic's buffs as stat ids and values, and its state (free, equipped, cooldown, locked, inactive or captured, in trade). Read your relic slots from the relics Overview tab (`#relic_slots .relic-slot`, leaving out locked ones). Constants: the 20% stat cap and 10 relic slots when they can't be read.
- `relic-coverage.mjs`: which villages a relic covers (`fieldDistance <= range`), and buff totals per village and stat with the 20% cap: add or remove a relic's buffs and work out what a relic would add.
- `map-overlay.mjs`: draw on the game map: an overlay canvas on each map sector as the game draws it (wrapping `TWMap.mapHandler.spawnSector`; unverified), centring the map (`TWMap.focus`), and the fields within a range.
- `game-globals.mjs`: reach game objects the game declares with a top-level `let` (such as `RelicSystem`), which are not `window` properties, and `TWMap`.
- `relic-actions.mjs`: carry a relic change in a link (`#tw-relic=equip|remove:<relic>:<village>`), read the live inventory the game holds (`RelicSystem.Inventory`), and open the game's own Equip and Remove relic confirmations.
- `village-groups.mjs`: the active group (`game_data.group_id`; group 0 is all villages) and your villages with coordinates from the `load_villages_from_group` request.
- `village-anchor.mjs`: read a game village link (`.village_anchor`): village ID, owner ID, label and coordinates.
- `incomings.mjs`: detect the incoming overview and read it (`#incomings_table`): each command's ID, label, target and origin villages, player, distance, watchtower intel (size, not seen yet, nobleman, detection time), and its arrival: clock time to the millisecond, countdown, and `arrivesAt` (milliseconds after today's midnight in server time, with the day taken from the countdown).
- `watchtower-colours.mjs`: colour whole incoming rows by watchtower size (green, orange, red) with a purple bar for a nobleman (used by Watchtower Highlight).
- `command-rename.mjs`: rename (relabel) one incoming command with the game's `edit_other_comment` action.
- `label-tags.mjs`: read, add and remove `[TAG]` tags at the start of a command label.
- `night-bonus.mjs`: read your own night bonus from the settings page (`select#night_interval` and its time frame), or the world's from `get_config` (`night.active`, `start_hour`, `end_hour`, `def_factor`); a loader that caches it per world for 12 hours; tell whether a server clock time falls in it, also across midnight.
- `row-checkboxes.mjs`: find the selection checkbox in a table row, and tick exactly the rows a test accepts (unticking the rest), without submitting anything.
- `distance-bands.mjs`: parse and check band limits such as `10, 20, 40`, or derive equal bands from one maximum distance; find a distance's band and its label, place a distance between the closest and furthest of a set, and give green-to-red colours for bands or positions.

To preview the whole published site locally, build it and serve `_site/`:

```sh
npm run build
npm run serve
```

Then open http://127.0.0.1:8000/ for the landing page. While working on the mock pages you can instead serve the repository root (`node scripts/serve.mjs .`), so source changes show up without a rebuild, and open http://127.0.0.1:8000/test-site/farm-shaper-test.html, http://127.0.0.1:8000/test-site/support-distance-test.html, http://127.0.0.1:8000/test-site/watchtower-highlight-test.html, http://127.0.0.1:8000/test-site/incoming-tagger-test.html, http://127.0.0.1:8000/test-site/relic-planner-test.html, http://127.0.0.1:8000/test-site/village-renamer-test.html or http://127.0.0.1:8000/test-site/nukes-to-clear-test.html.

The Village Renamer mock page reads its village names from `test/fixtures/village-renamer/village_names.txt`. Village IDs and coordinates are synthetic.

Install the development dependencies and run the tests with Node.js 20 or newer:

```sh
npm install
npm test
```

## Publishing

The **Test and publish site** workflow runs the tests and builds the site on every push and pull request. Pushes to `main` (and manual runs) then deploy `_site/` to GitHub Pages, so `js/` always holds the latest scripts. It also adds every stable release under `stable/` (see [Releases and script approval](#releases-and-script-approval)). Built files are no longer committed. In the repository's **Settings → Pages**, set **Source** to **GitHub Actions** once.

The site root serves the landing page, `js/` the built scripts, and `test-site/` the mock pages, with the `src/` modules and `test/fixtures/` files they import.

All scripts are **alpha**: they have been tested on mock pages, not in a live world, and their behaviour, settings and published paths may change without notice. There is no backwards compatibility to preserve yet. The landing page shows an Alpha badge from each script's `stage` field.

To add a script, add its entry point to `SCRIPT_ENTRIES` in `scripts/build.mjs` and run `npm run bump` (it is built to `js/scripts/<name>/<name>.js`). To add it to the landing page, add an entry to `SCRIPTS` in `site/landing.mjs`; the build test checks that its script and test-page paths exist.

## Versions

Each script and the shared bundle (`js/shared/tribal-wars.js`) has its own version. Each built file starts with a `// Version:` comment, which the landing page shows on each script's **Latest code** link. A toggle above the list sets every quickbar code to **Stable** (the default) or **Bleeding edge** (the latest build of `main`), and the browser remembers the choice. A stable code loads the fixed URL `stable/<id>/<id>.js`, which serves the approved version or, while none is approved, the newest release, so players never have to update the link; a script with no release falls back to its latest build. The link in the card's header goes to the same URL: **Stable x.y.z, approved** or **Stable x.y.z, not approved yet**. It reads `stable/index.json`, which the Pages workflow writes; a local build has none and shows **No release yet**.

Versions are kept in `versions.json`, with a fingerprint of every source file bundled into each file. After changing code, run:

```sh
npm run bump                       # a release candidate: 0.5.0 -> 0.5.1_rc1, then 0.5.1_rc2, ...
npm run bump -- --minor            # 0.5.0 -> 0.6.0_rc1
npm run bump -- --major            # 0.5.0 -> 1.0.0_rc1
npm run bump -- --release <id>,... # a release: 0.5.1_rc2 -> 0.5.1 (no ids: every candidate)
```

A bump always makes a release candidate (`x.y.z_rcN`), which is published on the bleeding-edge link only; the Release workflow releases only `x.y.z` versions, so a version reaches `stable/` only after `--release` (see [Releases and script approval](#releases-and-script-approval)). `--release` changes only the version and refuses if the sources changed since the last bump. It bumps only what changed. A script's fingerprint covers the `src/shared/` modules it imports, so changing a shared module bumps the shared bundle and every script that uses that module, and leaves the others alone. The fingerprint also covers the licence notice that the build puts under each file's `// Version:` line (`NOTICE` in `scripts/versions.mjs`), so changing the notice bumps everything. An unchanged version therefore means an unchanged script. A new script starts at 0.1.0_rc1. The tests fail while any version is out of date, so a change can't be published without a bump. Commit `versions.json` with the change. To check for a cached copy, compare the first line of the loaded script with the published file.

## Releases and script approval

Each script version has to be approved by the game before it may be used. `js/` on the site follows `main` (bleeding edge). Changes get release candidate versions (`x.y.z_rcN`), which are only on `js/`. Once one is tested, `npm run bump -- --release <id>` turns it into `x.y.z`; merged, that runs the **Release** workflow (which skips candidates; it can also be run by hand), which freezes a script's current version as the GitHub Release `<id>-v<version>`, served at `stable/<id>/<id>-<version>.js`, and opens an issue with the text to submit in the game. The fixed URL `stable/<id>/<id>.js` serves the approved version, or the newest release while none is approved, so players never have to change their quickbar link. [APPROVAL.md](APPROVAL.md) describes the whole process.

## Nukes to Clear

The build creates `js/scripts/nukes-to-clear/nukes-to-clear.js`. Quickbar link:

```js
javascript:$.getScript('https://b4ldr.github.io/tw-scripts/js/scripts/nukes-to-clear/nukes-to-clear.js');
```

**What it does:** counts how many nukes a village can withstand before it is cleared. It sends the same nuke again and again at the defenders that survive, each time with the wall the last nuke's rams left, until a nuke wins. A numbered list gives one line per nuke: a lost nuke with the share of the defenders it kills and the wall before and after, or the nuke that clears the village with the share of its own troops it loses. Tick **Verbose** for a table instead: the result, the wall, what the nuke lost, the defence left by unit type (for example `Sword: 11633`) and the wall after. The line above says which nuke clears the village. The count stops early if a nuke kills nobody and does no damage to the wall, and after 50 nukes.

**Where:** it runs on two pages. From any other page it opens the current village's overview (keeping the village and sitter context); click the link again there.

- **Village overview** (`screen=overview`): your own village. The defence is the **All** group of the **Units** widget (`#unit_overview_table tr.all_unit`): your troops at home and the support in the village. Every defending unit counts, scouts, paladin, rams and nobles included. The wall is `game_data.village.buildings.wall`. The widget must be on the page.
- **Scout or battle report** (`screen=report&view=<id>`): an enemy village. The defence is the defender's **Quantity** row minus its **Losses** row (`#attack_info_def_units`). On a battle report whose rams damaged the wall, the wall is the level the rams left ("downgraded from level 5 to level 0": 0); otherwise it comes from the scouted buildings. If they weren't scouted, the wall starts at 20 with a warning that it is an estimate; enter the real level if you know it. Troops outside the village are left out.

**Settings:** the nuke, 6000 axe, 3000 light cavalry and 300 rams to start with (only units the world has, and only units that attack; up to 99999 of each). **Save nuke** keeps it for the current world in this browser's localStorage. The wall can be changed for one count; it is not saved. Tick **Boost wall** to count as if the wall were back at level 20 before every nuke (the defender rebuilding it straight away), whatever its level now; this case is in the simulator evidence too (`chain-wall-rebuilt`: 8 nukes where carrying the wall over takes 6). **Night bonus** (next to Boost wall; hover for the factor, for example ×2) shows on worlds with a night bonus, with the factor from the world settings (`get_config`, `night.def_factor`): tick it to count every nuke as landing in the night bonus (your example stack, 20k spear, 20k sword and 5k HC at wall 20, then takes 15 nukes instead of 6). Whether a nuke lands in it depends on its arrival time, so the script doesn't decide it. How the factor enters the battle is unverified (see `docs/battle-formula.md`). **Defence buffs** are filled in from the page and can be changed: **Wall effectiveness** and each defending unit's defence bonus (for example Spear 43%) from the village overview's **Active effects** (two lines for one unit add up: +15% and +30% make +45%), or the unit bonuses from a report's **Buffs** row (a report shows no wall effectiveness). Enter a defence **Flag** yourself (+2% to +10%); it is never read from the page. None of these is saved. **Verbose** shows the table instead of the list. **Luck** (−25% to +25%, default 0) is used for every nuke; enter −25 for the worst case. **Morale** (1% to 100%) is too: on a report it starts at the report's morale, on your village overview at 100% (yours depends on who attacks you). None of these is saved.

**How it calculates:** with the game's battle formula as fitted to the in-game simulator, using each world's unit stats from `interface.php?func=get_unit_info` and its night bonus from `get_config` (each cached for 7 days; the script's only requests). It matches 34 simulator battles (6 of them with luck, 5 with morale, 6 with wall effectiveness and 2 with a defence flag) and two chains of nukes exactly (`test/fixtures/battle-sim/simulator-cases.json`). The formula and its evidence are in [`docs/battle-formula.md`](docs/battle-formula.md).

**Limits:** attack buffs (on your nuke), structural integrity, building defence against siege and smithy tech are ignored. Paladin skills, items and relics count only through the unit buffs they put in the village's Active effects. The defence is what the page shows now, or what the report saw; it doesn't add support on its way or troops recruited later. Still unverified:
- the wall's base defence between the measured levels (0, 1, 5, 10, 15 and 20 are measured; the rest are interpolated: a difference of a few units in a battle at most);
- whether the formula differs between worlds (it was fitted on en158 only);
- that the battle uses the buffed unit stats the game's unit page shows (unit buffs were not run in the simulator; a real battle report supports adding a unit's lines rather than multiplying them), and how a flag combines with them;
- reading buffs in languages other than English, and an assigned flag on the village overview (it is not read);
- archer worlds (no archer data);
- whether a scout report taken during a ram attack shows the wall before or after that attack's damage;
- how the game shows troops a report didn't see (read as missing);
- the report's morale in languages other than English (it is read from the heading after the luck table).

The pages' markup comes from a village overview and scout and battle reports saved in a live world (en158). In a live game (en158), the script has read a scout report's troops, morale and buffs; the rest has been run only on mock pages.

**Testing without the game.** Open the [mock pages](https://b4ldr.github.io/tw-scripts/test-site/nukes-to-clear-test.html), or http://127.0.0.1:8000/test-site/nukes-to-clear-test.html locally. Switch between the pages at the top: **Village overview (your village)**, **Scout report (enemy village)**, **Scout report, buildings not seen (wall estimated)** (the wall starts at 20 with a warning) and **Battle report (losses, wall rammed)** (the losses are taken off and the wall is the level the rams left). Then choose **Run Nukes to Clear**. The mock uses en158's unit stats, saves the nuke under `mock-world`, never contacts the game, and runs only on localhost or the published GitHub Pages site.

## Relic Planner

The build creates `js/scripts/relic-planner/relic-planner.js`. Quickbar link:

```js
javascript:$.getScript('https://b4ldr.github.io/tw-scripts/js/scripts/relic-planner/relic-planner.js');
```

**Where:** the relics page, Inventory tab (`screen=relic_system`, with no `mode` or `mode=inventory`). Or the map (`screen=map`), where it draws the plan on the map (see **On the map** below). From any other page it opens the relics page, keeping the village and sitter context; click the link again there.

**What it does:** suggests where to equip your relics for **one goal**, and helps you make each change: every change has a link to the relics page of its village, where a click on the quickbar link opens the game's own confirmation for it. Nothing is equipped, moved or removed until you confirm in the game's box. It reads every relic from the page (the inventory JSON, not the paged grid), your relic slots from one GET of the relics Overview tab, and your villages with their coordinates from one `load_villages_from_group` request (group 0, all villages). In **Active group** mode it also loads that group's villages (one more request). Each is loaded once per run, with the requests spaced 300 ms apart.

A relic buffs its host village and your villages within its range (`fieldDistance <= range`: Shoddy and Sturdy 2, Enhanced and Superior 3, Renowned 4). Buffs from several relics add up only on the exact same stat, and each stat is capped at 20% per village. One relic per village, and only as many active relics as you have relic slots: the planner reads them from the Overview tab. If it can't (the page fails to load or shows no slots), it plans for 10 and says so; if you already have more active relics than the slots it read, it uses that number and says so.

Settings (saved for each world in this browser):

- **Goal**: Attack, Defence, Troops, Resources or Noble. Each goal is a priority list of items, and each item counts the stats that help it. Every stat keeps its own 20% cap, and different units are never added together.
  - Attack: Axe, Light cavalry, Mounted archer (archer worlds only), Ram, Catapult. "Offense and defense power" and "attack power" both count; for rams and catapults, "damage against buildings" and "attack power".
  - Defence: Heavy cavalry, Swordsman, Spear fighter (offense and defense, defense power), Catapult (defense power), Archer (archer worlds only).
  - Troops: Barracks, Stable, Workshop (recruit speed and recruit costs).
  - Resources: Wood, Clay, Iron (production).
  - Noble: Academy recruit speed and noble recruit costs.
  Reorder items with **▲** and **▼**, and untick any to leave them out. Items that no relic you could use helps are left out with a warning.
- **Villages**: **All villages**, **Active group** (the villages in the group selected in the game, `game_data.group_id`; with no group selected it uses all villages and says so; to change it, pick another group in the game, reload the relics page and run the script again), or **Coordinates** (paste coordinates; only your own villages there are planned for, and the rest are listed as ignored). Relics can still be placed in any of your villages.
- **Strategy**: **Max total benefit** (the default: each step places the relic that improves the score most), **Max coverage** (first reach as many target villages as possible with at least one buff, then as Max total benefit) or **Greedy (fill one village first)** (fill the best-covered village until no relic raises it, then move on). Max total benefit and Max coverage then try swapping and moving each placed relic and keep any change that improves the plan. When two placements score the same, it takes the one that loses less of its goal % to the 20% cap. This is calculation only and sends no requests. On a large account it pauses briefly now and then so the page stays responsive, and the status line shows how far it is (`Planning… relic 3 of 10`).
- **Scoring**: how two plans are compared. Each item's coverage is the capped % its stats reach, summed over the target villages, as a fraction of the most possible. **Balanced** (default) lifts the weakest item first, and counts each village with diminishing returns (an item's % in a village counts as `max × (% / max)^0.65`, where max is that item's cap in one village), so the first few % in a village count for more than topping up a village that is nearly full: it spreads buffs rather than stacking them. **Weights** gives each item a weight (4, 3, 2, 1… by default) and adds weight × coverage. **Strict priority** follows the list order; the next item only breaks ties.
- **Debug** (off by default): show a table comparing today's placement and all three strategies with the same settings (target villages with a goal buff, villages at 20% on a goal stat, % added per item, changes to make; calculation only, no extra requests), on the relics page and the map. In the Changes table, also show for each buff the number of target villages it raises, how much each village gains when the cap cuts it short (`+10% in 1 village, +5% in 2 villages`) and how many villages in range were already at 20%.
- **Keep equipped relics** (off by default): tick it to leave every relic in place and plan only the free slots. Off, the plan may move equipped relics, but it starts from where they are and moves one only when that improves the plan, since each move starts a 24-hour cooldown.

Relics that can't move stay put whatever you choose: those in their 24-hour cooldown, those in a village with loyalty below 100 (locked) and inactive relics. Inactive relics (after a conquest) give no buff and take no relic slot. Relics offered for trade are left out.

The results show how many target villages have a buff for the goal now and with the plan, then:

- **Remove first**: relics that leave the plan, each with an **Open ↗** link to the relics page in its village. Remove them first: while all relic slots are in use the game won't equip another relic.
- **Changes**: one row per relic: its buffs, its village, **Keep**, **Move** (from which village) or **Equip** (and which relic it replaces there), a **Make the change** link (**Open ↗**, for Move and Equip) that opens the relics Inventory tab in a new tab with that village selected, how many target villages it covers, and its buffs (**Adds**). A village already near the 20% cap for a stat gains less (the cap is per village and per stat); tick **Debug** to see how many villages each buff raises.
- **Villages**: one row per target village that has a relic or a buff: its coordinates (a link) and name, its relic (or None) with what happens to it (keep, move here, equip or stays put; inactive relics give no buff and are left out), and every buff it gets with the plan, added up per stat and capped at 20%, with the value today when it changes. The unit in each buff is bold, and the goal's stats come first. A note counts the target villages that get no buff.
- Relics that stay put, and relics with no stat for this goal.

**On the map.** The same panel and saved settings sit above the map. **Plan** loads the relics page once (a GET, then the slots and the village list as above), plans, and draws the result: each suggested village gets a number in its relic's quality colour (the game's own colours, `TWMap.relics.quality_info`), and the fields in its range are shaded, darker where ranges overlap. Active relics staying put are grey; inactive relics are left out. The overlay moves with the map. The list under the panel has **Remove first** and each numbered change: each village links to the village, ⌖ centres the map on it, and **Open ↗** makes the change (as below). For the full tables, run the script on the relics page.

**Making a change (second click).** **Open ↗** opens the relics page of the change's village in a new tab, with the change in the link (`#tw-relic=equip:<relic>:<village>` or `remove:…`). Click the quickbar link in that tab: it opens the game's own confirmation box for the change, and only your **confirm** there sends it. If the village holds another relic, the first click offers to remove that one; click the quickbar link again to equip. Once the change is made, the next click says so and clears the link, and the click after that shows the planner. It refuses, with the reason, a relic in its 24-hour cooldown, in a village with loyalty below 100, inactive or offered in a trade, and a link opened in another village. The game refuses to equip while all relic slots are in use, so make the **Remove first** changes first.

**Limits:** no data source gives loyalty, so the planner can't tell that a relic equipped in a recently conquered village stays inactive until its loyalty is back at 100. Don't follow those suggestions. The relic slots are confirmed only on a page with 10 slots, all in use: the `locked` class of a slot not yet unlocked is unverified. Items are matched to the world's stats by their English labels, so other languages are unverified, and stat ids differ between worlds. Confirmed in a live game: the ranges (every field within `fieldDistance <= range`: 13, 29 and 49 fields for ranges 2, 3 and 4, matching the game's own range outlines), the map drawing, and the second click for Equip (it calls the game's own `RelicSystem.Inventory.RelicDetailsPanel.equipRelicClick`). Unverified: the `group_id` body of the village request, the second click for Remove (`RelicSelect.confirmRemoveRelic`), and moving a relic that is equipped elsewhere with Equip. See `docs/tw-api.md` for the data sources.

**Testing without the game.** Open the [mock page](https://b4ldr.github.io/tw-scripts/test-site/relic-planner-test.html), or http://127.0.0.1:8000/test-site/relic-planner-test.html locally, and choose **Run Relic Planner**. The relics come from the saved inventory; the villages and their coordinates are made up, with every relic's host among them. The slot and village requests go to a fake game, which has 10 relic slots and 2 locked ones. **Open ↗** switches the mock to that village (in the game it opens a new tab), and **Run Relic Planner** then opens a browser confirmation standing in for the game's; confirmed changes go to the fake game and update the mock inventory. Choose **Map** at the top for the map view: a small stand-in for the game map (move it with the arrows) that the script draws on in the same way it would draw on the game's map. The mock saves its settings under `mock-world`, never contacts the game, and runs only on localhost or the published GitHub Pages site.

## Village Renamer

The build creates `js/scripts/village-renamer/village-renamer.js`. It **can rename multiple real villages**. If run from another game screen, it opens the village overview first, keeping the current village and sitter context. It only includes villages on the current overview page, in the order shown. Review the preview and explicitly confirm the changes. Saving current names locally is optional and happens only when requested. A backup contains village data but no security token.

There are two naming modes, **One name for every village** and **Unique names**. In both, **Add number prefix** (on by default) adds a four-digit number such as `0001 Name`; turn it off to use the names unchanged. By default, matching names are skipped. With one name, numbered names with at least four digits and the selected name are retained; new villages receive unused numbers in page order. Any village with a four-or-more-digit prefix is treated as already named, even when its name is not in the supplied list. Names already in use on the current page are removed from the available list using case-insensitive comparison.

You can supply just one or a few unique names: they are assigned to the first unnumbered villages in page order, using the lowest unused numbers. Remaining villages show **Waiting for name** and are not changed. Skipped villages are hidden by default; select **Show skipped** to display them. The script treats every unnumbered village as eligible, so check the preview carefully. If number prefixes are turned off, supply enough names for all villages that need names; the script cannot otherwise distinguish previously named villages from new ones.

Select **Force rename everything** to assign names afresh in page order and send requests even for names that already match. In unique mode, force requires one distinct name per village. This override does not apply to backup restoration. Names and numbers on other pages are not checked.

Backups are stored in the browser's localStorage for the current world origin. Enter an optional name before saving; the **Saved backups** dropdown shows that name with the timestamp, or just the timestamp for older or unnamed backups. Select a backup and choose **Delete selected backup** to remove it after confirmation. Multiple snapshots are retained, but their contents are not displayed in the interface. They are not separated by player account and do not follow you to another browser or device. Clearing site data, private browsing, or storage restrictions can remove them. If storage is unavailable, renaming is still possible but backups cannot be saved or restored.

Requests are sequential, with a minimum 200 ms between request starts. If a response takes longer than 200 ms, the next request can start as soon as the previous one completes. The stop button prevents further requests after the current request; an error or uncertain response also stops the run. Reload and verify the actual villages before any retry. The per-village results and saved backup help identify confirmed, unconfirmed, and pending changes.

To restore, select a backup under **Saved backups**, choose **Preview restore**, and review the current and saved names before confirming **Restore names**. Villages are matched by ID. Every village in the backup must be present on the current page; otherwise no restore is attempted. Current names are not automatically backed up before restoring; use **Save names locally** first if you want to keep them. Restores use the same sequential, stop-on-error behavior and should also be verified after reloading.

Bulk renaming and restoration have only been tested with a mock transport, and the pause does not establish compliance with game rules. Verify the rules and start with a small group. Pagination, full game error responses, and bulk behavior in a live world remain unverified.

## Support Distance

The build creates `js/scripts/support-distance/support-distance.js`. Quickbar link:

```js
javascript:$.getScript('https://b4ldr.github.io/tw-scripts/js/scripts/support-distance/support-distance.js');
```

**Where:** it runs on two pages. From any other page it opens the support overview, with **Hide empty entries** on like the game's own Support tab, keeping the village and sitter context; click the link again there.

- **Rally point Troops tab** (`screen=place&mode=units`): support this village has received. It colours each row of the **Defenses** table (`#units_home`) by the distance from the supporting village to the current village (`game_data.village`). The game's distance column here is rounded to one decimal place, and the calculated distances match it. The rows for this village's own troops and the totals are left alone.
- **Support overview** (`screen=overview_villages&mode=units&type=away_detail`, Overviews > Troops > Support): support your villages have sent. The table (`#units_table`) has a header row for each of your villages (`tr.units_away`, with its name and coordinates), followed by one row per village its troops are supporting. Each of those rows is coloured by the distance between the two; the header rows are left alone. The game's distance column here is rounded to whole fields. Only the villages on the current overview page are included.

**What it does:** rows are coloured from green (close) to red (far). A panel above the table shows the colour legend. Hover over a row's distance to see the exact value and where it falls. Running it again replaces the panel and recolours the rows.

**Distance:** the straight-line distance in fields, calculated from the coordinates on the page. If a village's coordinates are missing (the current village on the rally point, or a group's own village on the overview), the script uses the game's distance column instead. It sends no requests: everything comes from the page.

**Colour modes:** choose one in the panel. The choice is saved straight away.

- **Relative to this village** (the default): the closest supporting village is green, the furthest red, and the rest are shaded by where they fall between the two. The legend shows the closest and furthest distances. One far outlier pushes everything else towards green.
- **Fixed distance**: a colour always means the same distance. Enter **Red above (fields)** (default 100, at least 1): anything further is red. The range below it is split into five equal bands, from green to orange, rounded to one decimal place. With 100 they are up to 20, 20–40, 40–60, 60–80 and 80–100 fields. A distance exactly on a band's limit belongs to the closer band. The legend shows how many villages are in each band. **Save** keeps the distance; **Default** restores 100.

**Select green:** in Fixed mode the panel has a **Select green** button. It ticks the checkbox of every green row (the closest band, up to 20 fields with the default 100) and unticks all the others, so you can end that support with the game's own **Withdraw** (overview) or **Send back** (rally point) button. It never clicks those buttons for you. It is not shown in Relative mode, where green has no fixed meaning. Only the rows on the current page are ticked. Still unverified in game: that the game's buttons pick up boxes ticked by a script (each changed box gets a `change` event).

The mode and red distance are saved for the current world in this browser's localStorage. Switching to Relative keeps your red distance for when you switch back to Fixed. Both pages share the same settings. The panel sits outside the game's form, so pressing Enter in it can't trigger **Send back** or **Withdraw**.

**Limits:** the colours are by distance, not travel time, so they don't take the slowest unit in each support into account. On the rally point only the Defenses table is coloured, not **Troops in transit** or **Troops in my other villages**. The overview's **Defenses** tab (`type=support_detail`) is not supported. The tables' markup comes from pages saved in a live world (en158), but the script has only been run on mock pages. Still unverified in game: that the colours override the game's own table styles, including the overview's alternating `row_a`/`row_b` rows (they use `!important`), and the rally point layout with the **Defensive strength** and **Offensive strength** views.

**Testing without the game.** Open the [mock pages](https://b4ldr.github.io/tw-scripts/test-site/support-distance-test.html), or http://127.0.0.1:8000/test-site/support-distance-test.html locally. Switch between **Rally point** and **Support overview** at the top, and choose **Run Support Distance**. To try your own page, open **Try your own table** and follow the console command it shows for that page (on the rally point, also enter that village's coordinates), then choose **Use pasted table**. The mock saves its settings under `mock-world`, never contacts the game, and runs only on localhost or the published GitHub Pages site. **Reset mock** clears it.

## Watchtower Highlight

The build creates `js/scripts/watchtower-highlight/watchtower-highlight.js`. Quickbar link:

```js
javascript:$.getScript('https://b4ldr.github.io/tw-scripts/js/scripts/watchtower-highlight/watchtower-highlight.js');
```

**Where:** the incoming overview (`screen=overview_villages&mode=incomings`, Overviews > Incoming), on any of its tabs. It also counts as the incoming overview when the URL has no `mode` but `game_data.mode` is `incomings`. From any other page it opens the incoming attacks (`subtype=attacks`), keeping the village and sitter context; click the link again there.

**What it does:** on watchtower worlds, the game swaps an incoming attack's icon for a size icon once a watchtower has seen it. The script reads that icon and colours the whole row:

- **Small** (1–1000 troops, `attack_small`): green.
- **Medium** (1000–5000 troops, `attack_medium`): orange.
- **Large** (5000+ troops, `attack_large`): red.
- **Not seen yet**: the game marks the attack "will be detected by a Watchtower" (`.commandicon-wt`), and its **Watchtower** column shows when. These keep the game's colours.
- **No watchtower intel**: neither of the above, for example a target outside watchtower range or a world without watchtowers. These keep the game's colours too.

An attack whose command icons include a nobleman (`graphic/command/snob`) also gets a purple bar on its left. Nobleman label icons you add yourself (`graphic/unit/tiny/snob`) don't count. A panel above the table counts each category. Support and other commands (on the **All** tab) are left alone. Running it again clears the old colours and recolours the rows. It has no settings and sends no requests: everything comes from the page.

**Limits:** it reads the page once. Attacks a watchtower sees later stay uncoloured until you reload the page and run it again. Only the attacks on the current page are included. The table's markup, the small-attack icon and the "not seen yet" marker come from a page saved in a live world (en158). The medium and large icons only appeared in that page's filter panel, so their rows are assumed to look like the small ones. Still unverified in game: the medium, large and nobleman rows, and that the colours override the game's own `row_a`/`row_b` styles (they use `!important`). The script has only been run on mock pages.

**Testing without the game.** Open the [mock page](https://b4ldr.github.io/tw-scripts/test-site/watchtower-highlight-test.html), or http://127.0.0.1:8000/test-site/watchtower-highlight-test.html locally, and choose **Run Watchtower Highlight**. The saved page has only small attacks and attacks not seen yet, so **Add example medium and large attacks** (on by default) turns rows 5–7 into medium attacks and rows 8–10 into large ones, with a nobleman in row 9. To try your own page, open **Try your own table**, run the console command it shows on Overviews > Incoming in the game, paste the result and choose **Use pasted table**. The mock never contacts the game and runs only on localhost or the published GitHub Pages site. **Reset mock** clears it.

## Incoming Tagger

The build creates `js/scripts/incoming-tagger/incoming-tagger.js`. Quickbar link:

```js
javascript:$.getScript('https://b4ldr.github.io/tw-scripts/js/scripts/incoming-tagger/incoming-tagger.js');
```

**Where:** the incoming overview (Overviews > Incoming), like Watchtower Highlight. From any other page it opens the incoming attacks; click the link again there.

**What it does:** one line above the table, **Incoming Tagger**, counts the attacks on the page and how many carry each tag, plus how many land in your night bonus, for example `103 attacks · [SNIPE] 2 · [DODGE] 1 · night bonus 15 (02:00–10:00)`. Categories with no attacks are left out. The script doesn't guess categories: you choose them.

- **Tagging.** Each row gets a **Tag…** menu listing the categories. Choosing one renames the attack to `[TAG] old label` (one request); **Remove [TAG]** takes it off again. Because the tag is in the game's label, it counts on every later run and on every device. A label can carry several tags (`[SUPPORT] [DODGE] Ram …`). Only tags colour rows: a tagged row takes the colour of the first of its categories in the list. Untagged rows keep the game's colours (watchtower sizes are left to Watchtower Highlight).
- **Night bonus** is the one automatic count. On worlds where each player picks a night bonus, the script loads your game settings page (`screen=settings&mode=settings`) in the background and reads the starting hour (`select#night_interval`) and the time frame after it ("Time Frame: 02:00-10:00"; if that text can't be read, 8 hours). If the page has no such choice, it uses the world's night bonus from `interface.php?func=get_config` (the summary then says "world setting"). The result is cached per world for 12 hours. Every attack landing in it gets a **night bonus** badge after its arrival time; the row is not coloured.
- **Sort by village, then arrival** groups the rows under a header per target village, with its number of attacks, each tag's count (for example `[SNIPE] 2 · night bonus 3`) and the first arrival, in landing order. Next to each arrival time it shows the gap since the previous attack on that village (for example `+80 ms`). **Game order** puts the rows back.
- **Settings** (folded away by default) lists the categories: each has a name, a colour and a tag. **Edit** changes them; **Delete** removes one (labels keep their tags); **Add category** adds one at the end; **Default categories** restores **Snipe**, **Dodge**, **Needs support** and **Recap**, which are just named tags with nothing in them until you tag an attack. A new tag is used by the **Tag…** menus straight away, but attacks already labelled with the old tag are not renamed, so they leave the category.

The **Tag…** menus have no form name, so the game never submits them. Rows stay in the game's form, so its checkboxes and its **Ignore**, **Label** and **Request support** buttons still work. The categories and the sort are saved per world in this browser (`incoming-tagger` in localStorage).

**Requests:** your settings page at most every 12 hours (plus the world settings, cached for 7 days, only on worlds without a personal night bonus), and one rename per tag you add or remove. **Limits:** only the attacks on the current page are read; set the game's page size to show them all. The night bonus table comes from a settings page saved on en158; a change you make there shows after up to 12 hours (or clear `tw-scripts:night-bonus` in localStorage). The world fallback's `night` field names have not been checked against a saved `get_config` (unverified). The rename request (`screen=info_command&ajaxaction=edit_other_comment&id=<command>`, form fields `text` and `h`) was captured in a live game, but its response is unverified: any JSON without an `error` counts as done. The game's label length limit is unknown (the script refuses labels over 255 characters). Still unverified in game: that the category colours and hidden rows override the game's styles (they use `!important`), and how the game draws a renamed label. The script has only been run on mock pages.

**Testing without the game.** Open the [mock page](https://b4ldr.github.io/tw-scripts/test-site/incoming-tagger-test.html), or http://127.0.0.1:8000/test-site/incoming-tagger-test.html locally, and choose **Run Incoming Tagger**. **Add example attacks** (on by default) adds a four-noble train and a few attacks tagged earlier (`[SNIPE]`, `[DODGE]`, `[SUPPORT]`) to the saved page; only those four rows are coloured. Your mock night bonus is 22:00–06:00, which marks 15 of the saved attacks (none land between 00:00 and 08:00). Renames go to a fake game that answers after a short pause, and the page shows each request sent. **Try your own table** works as on the Watchtower Highlight mock. The mock saves its settings under `mock-world`, never contacts the game, and runs only on localhost or the published GitHub Pages site. **Reset mock** clears it, including the tagger settings of `mock-world`.

## Farm shaper

The build creates `js/scripts/farm-shaper/farm-shaper.js`. Quickbar link:

```js
javascript:$.getScript('https://b4ldr.github.io/tw-scripts/js/scripts/farm-shaper/farm-shaper.js');
```

The same script does a different job on each page, and every step needs your click:

1. **Scout report** (`screen=report&view=…`): reads the scouted building levels and plans the attacks in priority order, with the rams for the wall in the first attack. The default strategy, **fewest catapults**, knocks down one level per attack, because the first level of any attack costs about half as much as each further level. **Fewest attacks** takes each building to its target in one attack instead. By default it targets everything except the timber camp, clay pit, iron mine and warehouse. The headquarters and farm go to level 1, their minimum. The hiding place and first church cannot be targeted. You can change the strategy and each building's target level and order, and add an escort, a damage multiplier or a catapults-per-attack limit. **Save settings as default** stores these per world. **Save plan and open rally point** stores the plan and opens the rally point for the target.
2. **Rally point**: shows the saved attacks with one button per batch of 20: **Open attacks 1–20**, **Open attacks 21–40**, and so on. Each button opens one tab per attack, in reverse: the last tab holds the batch's first attack. Start at the last tab, send it, close it, and carry on with the tab before it, so the attacks go out in order. As each tab loads, the dialog's tab fills in its troops and puts the cursor in the form; it also warns if you don't have enough troops. Each tab's title shows its attack and target (for example `3/13 Barracks`), so the tab bar shows what each tab hits. In each tab press **Enter** to confirm. When the confirmation appears, as a new page or as a popup on the rally point, the catapult target is already selected, so press **Enter** again to send. The dialog shows each attack's progress: filled, target set, sent, refused by the game, or tab closed. A tab is never filled a second time, so it can't prepare two attacks. Send the attacks in order.
3. **Fallback in an attack tab**: each tab is named after its attack, so running the script in it always knows which attack it holds, even if the dialog's tab was closed. On the rally point it fills that attack's troops; on the confirmation it checks the village and selects the catapult target.

Opening the tabs needs two things. **Allow pop-ups** for the game's site: browsers block all but the first tab per click, and the dialog says how many were blocked. **Keep the dialog's tab open** while you work through the tabs, because that tab does the filling. Opening a batch loads up to 20 rally point pages at once, so make sure your world's script rules allow it.

World settings (units, building minimum levels, ram travel speed) come from `interface.php` and are cached for a week. If they can't be loaded, the script uses the standard rules. If defending troops appear in the report, the script shows a warning.

**Testing without the game.** Open the [mock game](https://b4ldr.github.io/tw-scripts/test-site/farm-shaper-test.html), or http://127.0.0.1:8000/test-site/farm-shaper-test.html locally. It mocks the three pages: scout report, rally point and confirmation. Use **Run Farm Shaper** where you would click the quickbar link, then click through: **Save plan and open rally point**, **Run Farm Shaper**, **Open attacks 1–20**, then in each new tab **Enter** and **Enter** again. Allow pop-ups for the mock site first. Sent attacks are listed and taken off the troops at home, which you can edit to test shortages. A setting on the mock rally point shows the confirmation as a popup on the same page instead of a separate page, to test both game layouts. On the confirmation page you can simulate a different target village. To try a real report, run `copy(document.querySelector('#content_value').outerHTML)` in the browser console on a report in the game and paste the result into the report page. **What the parser read** shows whether the buildings were found. The mock uses fixed world settings, saves to this browser's local storage under `mock-world`, and never contacts the game; **Reset mock** clears it. It runs only on localhost or the published GitHub Pages site.

**Siege numbers.** `src/scripts/farm-shaper/siege-tables.mjs` uses ceil((levels − 0.5) × factor × 1.09^level), for an empty village with no tech and 100% morale. With factor 3 for catapults, it reproduces the [catapult table](https://www.attackplanner.co.uk/cats.png) cell for cell. Factor 2 for rams reproduces the usual "rams to destroy a wall" numbers, but partial wall reductions have not been checked. The in-game simulator is the authoritative source; use the multipliers if your world differs. With fewest catapults, all attacks are planned from the one scout report, so send them in order from the same village to make them land in order. The script has been tested against simplified page markup only, not in a live world: check the report, rally point and confirmation selectors in game before relying on it. Make sure your world's script rules allow it.

## Licence

- **Code** (`src/`, `scripts/`, `site/landing.mjs`, `test/`, `test-site/` and the built scripts): BSD 3-Clause, see [LICENSE](LICENSE). Each built script says so in its first lines.
- **Documentation and text** (this README, [APPROVAL.md](APPROVAL.md), `docs/`, and the landing page's text): [Creative Commons Attribution 4.0 International (CC BY 4.0)](https://creativecommons.org/licenses/by/4.0/). Credit "John Bond, tw-scripts" with a link to this repository.
- **Not covered:** `test/fixtures/` holds pages saved from the game (with names, ids and tokens replaced) and the game's simulator results, included only to test the scripts. The game's markup and data belong to InnoGames. Tribal Wars is a trademark of InnoGames GmbH; this project is not affiliated with InnoGames.

Submitting a script to the Tribal Wars Script Library also grants InnoGames its own non-exclusive licence to that script. It does not change the licences above.

