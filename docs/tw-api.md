# Tribal Wars data sources

InnoGames publishes no API guide for Tribal Wars, so this is our own reference. It lists the data sources we have confirmed, how to call them, what they return, the fixture that shows it, and what is still unverified. Check here before parsing game HTML, and add a source here when you confirm a new one.

Rules (see `CLAUDE.md`): read-only requests only, to the game's own server, a few a run, spaced (`src/shared/request-throttle.mjs`) and cached where the data rarely changes. Anything that changes game state needs its own click.

## `game_data` (page global)

Present on every game page. Read it through `src/shared/game-data.mjs`.

| Field | Meaning |
|---|---|
| `world` | World id, for example `en158`. Use it to namespace stored settings. |
| `screen`, `mode` | The current screen and mode (also in the URL). |
| `player.id`, `player.name` | You. |
| `village.id`, `village.x`, `village.y` | The current village. |
| `group_id` | The village group active in the game (`'0'` = all villages). |
| `units` | The world's units, for example `['spear', 'sword', 'axe', 'archer', …]`. `archer` and `marcher` appear only on archer worlds, so this replaces a `get_unit_info` request when you only need to know which units exist. |
| `village.buildings` | Building levels of the current village as strings, for example `"wall": "20"`. Nukes to Clear reads the wall here. |

## `interface.php` (public world settings)

GET `/interface.php?func=<name>`, XML, no login needed. Loaded and cached for 7 days per world by `src/shared/world-config.mjs`.

| `func` | Returns |
|---|---|
| `get_config` | World settings: speed, unit speed, archers, paladin, night bonus (`night.active`, `start_hour`, `end_hour`, `def_factor`), … |
| `get_unit_info` | Per unit: build time, pop, speed, attack, defence values, carry. |
| `get_building_info` | Per building: max level, costs, build time factors. |

## Village overview: Units widget

`game.php?village=<id>&screen=overview`, the **Units** widget (`#show_units`). Read it through `src/shared/village-overview.mjs`. Fixture: `test/fixtures/shared/village-overview.html` (en158).

- `#unit_overview_table` has one row per unit and group: `tr.<group>_unit` with `<strong data-count="<unit>">count</strong>`. The groups are `all_unit`, `home_unit`, `support_unit`, `away_unit` and `moving_unit` (the widget's arrows page through them; `VillageOverview.unit_groups = ["All","Own","Other","Outwards","In transit"]`). In the fixture All = Own + Other: the troops in the village, your own and support. A unit with no troops in a group has no row.
- The page also embeds `VillageOverview.units[0..4] = {...}` per group with every unit's stats, but the counts in it are null, so the rows above are the source.
- The **Active effects** widget (`#show_effects td.village_overview_effect`) lists the village's buffs, one per cell, as text with an icon (for example "Spear fighter: +30% defense power" with `graphic/unit/unit_spear.webp`, "+9% Wall effectiveness"). The cell's `title` tooltip lists the sources ("+20% from items", "+15% from your paladin …"); the text already adds them up. `readVillageBuffs` reads the unit defence buffs (unit from the icon) and wall effectiveness. An assigned flag's row is not in the fixture (it shows "Assign flag now"): unverified.

## Reports: unit tables

`#attack_info_att_units` and `#attack_info_def_units` have a Quantity row and a Losses row of `td.unit-item.unit-item-<unit>` cells (`data-unit-count`; `hidden` when 0). `parseUnitTable` reads the first row, `parseUnitLosses` the second. A scout report also has the defender's scouted buildings (`#attack_spy_building_data`, JSON, read by `parseSpyBuildings`), the units outside the village (`#attack_spy_away`) and a **Buffs** row with the defender's buffs as text. The attacker's morale is the `<h4>` after `#attack_luck` ("Morale: 48%"; `parseReportMorale` reads the number by position, so other languages should work, but only English has been seen). Fixture: `test/fixtures/shared/scout-report.html` (the report part of an en158 scout report). **Unverified:** how the game shows troops the scouts didn't see.

## Reports: ram damage

A battle report's `#attack_results` table has a "Damage by rams:" row (`th`) whose cell reads "The Wall has been damaged and downgraded from level <b>5</b> to level <b>0</b>". `parseRamDamage` reads the two levels. Fixture: `test/fixtures/shared/battle-report.html`. Catapult damage has rows of its own in the same table (not in the fixture). The label is English; other languages are unverified.

## Reports: Buffs row

Each side's info table (`#attack_info_att`, `#attack_info_def`) can have a row whose first cell reads "Buffs:" and whose second cell lists that side's buffs, one per line separated by `<br>` ("Spear fighter: +5% defense power", "Heavy cavalry: +10% offense and defense power"). `parseReportBuffs(root, tableId)` reads it. The scout report fixture shows no wall effectiveness or flag there; whether a report ever shows them is unverified. The label and wording are English; other languages are unverified.

## Simulator

`game.php?screen=place&mode=sim`. The battle is calculated on the server: the page posts the form and shows the result. The result page has a share link with every input (`att_<unit>`, `def_<unit>`, `def_wall`, `moral`, `luck`, `att_benefits`, `def_benefits`, …), Quantity and Losses rows like a report's, a "Damage by rams" line ("downgraded from level <b>20</b> to level <b>13</b>") and, when the attack fails, "It would take N more attacks like this to defeat all defending troops" (this estimate ignores the wall rebuilding: don't rely on it). `Simulator.BenefitCreator.addPossibilities(...)` lists the buffs it accepts; the link carries them as JSON, for example `def_benefits=[{"type":"b_walleffectiveness","inputs":[50]}]`. Flags are `att_flag`/`def_flag` (0 = none, 1 = +2% … 9 = +10% Defense strength on en158). "Building defense vs siege" from the village overview is not among the simulator's buffs. No script calls the simulator: `src/shared/battle-sim.mjs` recreates its maths (see `docs/battle-formula.md`).

## World-data files

GET `/map/village.txt`, `/map/player.txt`, `/map/ally.txt`: CSV of every village, player and tribe on the world, updated about hourly. Not used by any script yet; cache them if you do.

## Relics page: inventory JSON

GET `game.php?village=<id>&screen=relic_system` (Inventory is the default tab; `mode=inventory` also works). Read it through `src/shared/relics.mjs`.

The page calls `RelicSystem.Inventory.init(relics, villageId, true, 100, …)` in an inline script. `relics` is a JSON array with **every** relic you own (the grid pages it in the browser, 24 a page); `100` is the inventory limit. Each relic:

| Field | Meaning |
|---|---|
| `id`, `name`, `type`, `type_name` | For example `1`, `"Superior Backpack"`, `"backpack"`. |
| `quality`, `quality_name`, `quality_rank` | `shoddy`/`polished`/`refined`/`superior`/`renowned` (shown as Shoddy, Sturdy, Enhanced, Superior, Renowned). |
| `range` | Fields it covers (2, 2, 3, 3, 4 by quality). |
| `main_stat` | `{ type, effect_type, name }`, for example `"-8% Barracks Recruit Costs"`. It has **no stat id**: match its text, with the number replaced by `x`, to the stat list below. |
| `sub_stats` | Two `{ id, effect_type, name, perfect }`. `id` matches the stat list (`s:<id>`). A perfect sub-stat has a doubled value. |
| `village_id` | Host village, or null in the inventory. |
| `equipped_at` | When you equipped it; null for a relic captured with a village. |
| `remaining_removal_cooldown` | Set during the 24-hour cooldown after equipping. |
| `inactive_until` | Set while the relic gives no buff (after a conquest, or equipped in a village with loyalty below 100). |
| `locked_state` | Set when it can't be removed (village loyalty below 100). |
| `trade_offer_id` | Set while it is offered for trade. |

Also on the page: `RelicSystem.removal_cooldown = 86400 * 1000` and `RelicSystem.cooldown_reduction`.

**Stat list:** `#inventory_filter_slot1`, optgroup "Sub-Stat": `<option value="s:<id>">Axeman: +x% offense and defense power</option>`. en158 has 38 stats and no archer stats. Ids or labels differ between worlds (en159 labelled `s:26` "Mounted archer: attack power"), so match on the label text. Only English labels have been seen.

**Relic slots** are on the **Overview** tab, not the Inventory tab: GET `game.php?village=<id>&screen=relic_system&mode=overview`. `#relic_slots` holds one `div.relic-slot` per slot, `.used` when a relic is in it (with its name, stats, range and "Affected other villages"); the page says "Conquer more villages to unlock relic slots." Slots not yet unlocked are said to have the class `locked` (from another relic script; **unverified**: the fixture has 10 slots, all used). Read it with `readRelicSlots` in `src/shared/relics.mjs`.

Fixtures: `test/fixtures/relic-planner/relic_inventory.html` (Inventory tab, 99 relics), `relic_overview.html` (the overview tab with the 10 relic slots).

## Village groups

**Group list.** `game.php?village=<id>&screen=groups&ajax=load_group_menu` returns `{ result: [{ type, group_id, name, group, link }], village_id, group_id }`, where `type` is `group_all` (`group_id` `0`), `group_static`, `group_dynamic` (with `group.filters`) or `separator`. Fixture: `load_group_menu.json`. Not used by any script yet.

**Villages of a group.** POST `game.php?village=<id>&screen=groups&ajax=load_villages_from_group` (the page's `#show_groups_villages_link` holds the URL). Group `0` is all your villages. It returns JSON `{ response: { html }, game_data }`. `html` holds one row per village: `a.select-village[data-village-id][data-group-id]` with the village name, and a cell with `x|y`. Some of your own villages keep a default name such as "Barbarian village", so don't filter by name. Read it through `src/shared/village-groups.mjs`. Fixture: `load_villages_from_group.json`.

- Confirmed: the method (POST) and the response layout.
- **Unverified:** the body. We send `group_id=<id>` (with the CSRF token added by `src/shared/game-request.mjs`).

## Map settings

On `screen=map`, inline script lines set:

- `TWMap.tileSize = [53, 38]`: field size in pixels.
- `TWMap.size`, `TWMap.con.CON_COUNT`, `TWMap.con.SEC_COUNT`: map and sector layout.
- `TWMap.sectorPrefech = [{ x, y, tiles, data: { villages, players, allies } }]`: the first sectors. `villages[xOffset][yOffset] = [id, image, name or 0, points, ownerId, …]`.
- `TWMap.relics.quality_info = { shoddy: { range: 2, color: [65, 65, 65] }, … }`: the game's own range and colour per quality (2, 2, 3, 3, 4).

Fixture: `test/fixtures/relic-planner/map_config.html` (config lines as served; made-up villages). `TWMap.focus(x, y)` centres the map (the page calls it).

**Drawing on the map** (`src/shared/map-overlay.mjs`). The game's `map.js` was not available to check; these are the calls community map scripts use, and Relic Planner's overlay drew correctly with them on a live map (0.1.14). The game's own relic range outlines cover every field within `fieldDistance <= range` (13, 29 and 49 fields for ranges 2, 3 and 4), confirmed on a live map:

- `TWMap.mapHandler.spawnSector(data, sector)`: called for each sector as it is drawn. Wrap it to add your own drawing.
- `sector.x`, `sector.y`: the sector's top-left field; `sector.appendElement(element, 0, 0)` adds an element at that field.
- `TWMap.map.sectorSize` (fields per sector side), `TWMap.map.scale` (field size in pixels, as `TWMap.tileSize`), `TWMap.map.pixelByCoord(x, y)` (a field's pixel position).
- `TWMap.reload()`: redraws the sectors.

## Game actions (change state: one click each)

- **Equip a relic** in the current village: POST `game.php?village=<id>&screen=relic_system&ajaxaction=equip_relic` with `relic_id`. The game's code (`RelicSystem.js`, en158) sends it from `RelicSystem.Inventory.RelicDetailsPanel.equipRelicClick(relicId)` after its own confirmation box, then reloads the page. Its Equip button appears only when the village has no relic and `RelicSystem.Inventory.can_equip` is true. Used by `src/shared/relic-actions.mjs`, which calls the game's function rather than sending the request itself. Calling it from a script is confirmed in a live game (Relic Planner 0.1.14). **Unverified:** whether it moves a relic that is equipped elsewhere.
- **Remove the relic** from the current village: POST `…&screen=relic_system&ajaxaction=remove_relic` (no body fields), sent by `RelicSystem.Inventory.VillagePanel.sendRemoveRelic` after `RelicSelect.confirmRemoveRelic`'s confirmation.
- `RelicSystem` is declared with a top-level `let` (`let RelicSystem;` in `RelicSystem.js`), so it is **not** `window.RelicSystem`; reach it by name (`src/shared/game-globals.mjs`). `RelicSelect` is a `var`.
- The live inventory stays in `RelicSystem.Inventory`: `all_relics` (same JSON as the page), `village_id`, `village_relic`, `can_equip`. It is updated after each change.

- POST `game.php?village=<id>&screen=info_command&ajaxaction=edit_other_comment&id=<command>`: rename an incoming command (`src/shared/command-rename.mjs`).
