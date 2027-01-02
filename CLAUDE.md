# CLAUDE.md

Tribal Wars quickbar scripts, built with esbuild and published to GitHub Pages (https://b4ldr.github.io/tw-scripts/) by `.github/workflows/pages.yml`.

## Commands

- `npm test`: runs every `test/**/*.test.mjs` with `node --test`. To run some files, pass them or a glob (`node --test test/shared/*.test.mjs`); a bare directory is not accepted.
- `npm run build`: builds the site into `_site/` (gitignored). That includes the scripts in `_site/js/`, the landing page, the mock pages, `src/` and the test fixtures.
- `npm run bump`: makes the shared bundle and every script whose bundled sources changed a release candidate of the next patch version (0.1.17 → 0.1.18_rc1, then _rc2; `-- --minor` or `-- --major` for bigger steps). `npm run bump -- --release [id,...]` turns candidates into releases (0.1.18_rc2 → 0.1.18); run it only when the user asks for a release. Only `x.y.z` versions are released by the Release workflow; candidates are on the bleeding-edge links only. Versions and source fingerprints live in `versions.json`.
- `npm run approval`: writes `_approval/` with the built file and submission text of each script whose version is not recorded as approved in `approvals.json` (`-- <id>,...` for given scripts, `-- --mark <id>` records the current version as approved). The `Release` workflow uses it to make stable releases and their approval issues; see `APPROVAL.md`.
- `npm run serve`: serves `_site/` at http://127.0.0.1:8000 so you can try the mock pages in a browser (`scripts/serve.mjs`, Node only; it sends `Cache-Control: no-store`, so a reload shows the latest build). `node scripts/serve.mjs .` serves the repository root instead.

Node 20+. Tests use happy-dom; there is no real browser in CI. happy-dom runs each `eval` in its own scope, so a top-level `let` in one script is invisible to the next, unlike a browser. Test code that reaches the game's top-level `let`s (see *Game globals*) with `node:vm` instead (`test/shared/game-globals.test.mjs`, `test/build.test.mjs`).

**Users run what is published, not this checkout.** The quickbar links load scripts from GitHub Pages, which builds from `main` only (`js/`, bleeding edge); `stable/` holds the released and approved versions (see `APPROVAL.md`). When a user reports a bug from the live game, first compare the `// Version:` banner of the published file (`curl -s https://b4ldr.github.io/tw-scripts/js/scripts/<name>/<name>.js | head -1`) with `versions.json`: a fix on an unmerged branch has not reached them, and a player on a `stable/` URL has only released versions. Pages caches files for 10 minutes.

## Rules for every change

Every new script, feature or behaviour change ships with all of these:

1. **Reusable code is factored out.** Anything another script could use goes in `src/shared/` and is exported from `src/shared/index.mjs`. Examples: game data, page navigation, requests, dialogs, storage, report parsing, coordinates, world config, buildings. Script folders keep only script-specific logic. Before writing a helper, check `src/shared/` for one that already exists.
2. **Unit tests.** Each module gets a test file in the matching place under `test/`: `src/shared/x.mjs` is tested in `test/shared/`, and `src/scripts/<name>/` in `test/scripts/<name>/`. Use saved HTML fixtures in `test/fixtures/` for game pages. Before committing a fixture, replace real player, tribe, village and group names, player and village ids, and tokens (`csrf`, `h`); keep the layout. All tests must pass before committing.
3. **Documentation.** Update `README.md`: the script's section (what it does, where it runs, settings, limits) and the shared-utilities list when `src/shared/` changes.
4. **Landing-page entry.** Each published script has an entry in `SCRIPTS` in `site/landing.mjs` with `id`, `name`, `path`, `summary`, `where`, `effect`, `risk` (`safe` = reads only, `changes` = changes game state), `stage`, a test-page link and `steps`. The steps are the "How to use" list; they are trusted HTML and must name buttons exactly as the UI does. `test/site/landing.test.mjs` and `test/build.test.mjs` check these entries.
5. **Mock test page.** Each script has a page in `test-site/` (`<name>-test.html` plus a mock module) that recreates the game DOM it needs, so it can be tried at the published site without a game account. Mocks must refuse to run off test hosts (`test-site/test-host.mjs`).
6. **Version bump.** Each script and the shared bundle has its own version in `versions.json`. Run `npm run bump` after changing code: it bumps everything whose bundled sources changed, so a change to a `src/shared/` module also bumps every script that imports it. Don't edit `versions.json` by hand. `test/versions.test.mjs` fails while a bump is missing.

## Adding a script

- Create `src/scripts/<name>/entry.mjs` and add it to `SCRIPT_ENTRIES` in `scripts/build.mjs`, then run `npm run bump` to give it version `0.1.0_rc1`. It builds to `js/scripts/<name>/<name>.js`, which is an IIFE with a `// Version:` banner.
- Users run it with `javascript:$.getScript('https://b4ldr.github.io/tw-scripts/js/scripts/<name>/<name>.js');`.
- Entry points catch errors and show them with `alert('<Script name>: ' + message)`.
- Inject dependencies (`window`, `document`, `storage`, `fetch`/`send`, `open`, timers, `now`) rather than using globals directly, so tests can replace them.

## Tribal Wars constraints

- **One user action per request.** A script must never send attacks, or make other game actions, without a click or keypress from the user for each one. Prefilling forms and opening tabs is fine; auto-submitting is not. To make a change, prefer calling the game's own function that shows its confirmation box (for example `equipRelicClick`, see `shared/relic-actions.mjs`), so the user's click in that box sends the request. Space out repeated requests (see `shared/request-throttle.mjs`).
- **Game globals.** Some game objects are top-level `let`s, not `window` properties (for example `RelicSystem`); reach them with `shared/game-globals.mjs`. Use `game_data` (via `shared/game-data.mjs`) for world, player and village data. Use `Dialog.show`/`Dialog.close` and `UI.SuccessMessage`/`UI.ErrorMessage` when available; `shared/tribal-wars-ui.mjs` falls back to a native `<dialog>`. For POSTs use `csrf_token` (via `shared/game-request.mjs`).
- **World settings differ** (speed, archers, paladin, building and unit info). Read them from `interface.php?func=get_config|get_unit_info|get_building_info` via `shared/world-config.mjs`, which caches them for 7 days. Never hard-code world-specific values.
- **Page checks.** Check `game_data.screen` and URL params. Use `shared/game-page.mjs` to send the user to the right screen when the script is run elsewhere.
- **API first, HTML last.** Before parsing game HTML, look for the data in the Tribal Wars API and try it: world-data files (`/map/village.txt`, `/map/player.txt`, `/map/ally.txt`), `interface.php?func=…`, `game_data`, game AJAX endpoints and JSON that pages embed (for example `RelicSystem.Inventory.init([...])`). Parse rendered HTML only when none of these has the data. Check `docs/tw-api.md` first (our own reference: InnoGames publishes none), and add each source you confirm to it. When the game's behaviour is unclear, read its own JavaScript (the `<script src>` files on a game page) rather than guessing.
- **Fetching data.** Scripts may send read-only requests (GET, or a POST that only reads, such as `load_villages_from_group`) to the game's own server: world-data files, `interface.php`, AJAX endpoints and game pages. Keep it to a few requests a run, spaced and cached. Never send requests to third-party sites. Every game action, meaning anything that changes game state, still needs its own click.
- **Relics.** A relic has 1 main stat and 2 different sub-stats ("perfect" sub-stats are doubled). It buffs its host village and your villages within `range` fields in a straight line (`fieldDistance <= range`): Shoddy/Sturdy 2, Enhanced/Superior 3, Renowned 4 (the game's `TWMap.relics.quality_info` gives these ranges; the shape is confirmed on a live map for ranges 2, 3 and 4: 13, 29 and 49 fields). Buffs from several relics stack in a village only on the exact same stat (the same `s:<id>` sub-stat id; "Axeman: offense and defense" does not stack with "Axeman: attack power"), and each stat is capped at 20% per village. One relic per village; at most 10 villages with active relics (it grows with village count, a static 10 for now). A newly equipped relic can't be removed for 24h; a relic in a village with loyalty below 100 can't be removed. A relic with `inactive_until` set gives no buff, can't be moved and takes no slot, but its village counts as occupied: either it was captured with a conquered village (`equipped_at` null; it goes to the inventory after 24h) or it was equipped in a village with loyalty below 100. Sub-stat ids and labels can differ per world, so match stats by label text. The relics page embeds the whole inventory as JSON in `RelicSystem.Inventory.init([...])`.
- **Uncertain game DOM.** DOM details that have not been confirmed in a live game must be marked as unverified in code comments or the README. Most scripts have been tested only on mock pages; Relic Planner's second click (the game's equip box) is confirmed in a live game.
- **Storage.** Use `shared/json-store.mjs` (namespaced and versioned localStorage). Never store tokens.

## Style

- **KISS.** Choose the simplest design that meets the brief.
- **One function per script.** Each script does one job in one area (for example Watchtower Highlight colours by watchtower size; Incoming Tagger handles tags and the night bonus). Don't fold one script's feature into another; users run both if they want both. Share the code through `src/shared/` instead.
- ES modules (`.mjs`), no framework, no runtime dependencies. jQuery is only assumed to exist on game pages.
- Escape user and game text with `escapeHtml` or use `textContent`.
- UI text is short and plain.
- Scripts are **alpha**: no backwards compatibility is needed for settings, storage or paths. Change them freely, but keep the README and landing page accurate.
