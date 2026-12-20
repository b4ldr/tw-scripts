# CLAUDE.md

Tribal Wars quickbar scripts, built with esbuild and published to GitHub Pages (https://b4ldr.github.io/tw-scripts/) by `.github/workflows/pages.yml`.

## Commands

- `npm test`: runs every `test/**/*.test.mjs` with `node --test`. To run some files, pass them or a glob (`node --test test/shared/*.test.mjs`); a bare directory is not accepted.
- `npm run build`: builds the site into `_site/` (gitignored). That includes the scripts in `_site/js/`, the landing page, the mock pages, `src/` and the test fixtures.
- `npm run bump`: bumps the patch version of the shared bundle and of every script whose bundled sources changed (`-- --minor` or `-- --major` for bigger bumps). Versions and source fingerprints live in `versions.json`.
- `npm run serve`: serves `_site/` at http://127.0.0.1:8000 so you can try the mock pages in a browser.

Node 20+. Tests use happy-dom; there is no real browser in CI.

## Rules for every change

Every new script, feature or behaviour change ships with all of these:

1. **Reusable code is factored out.** Anything another script could use goes in `src/shared/` and is exported from `src/shared/index.mjs`. Examples: game data, page navigation, requests, dialogs, storage, report parsing, coordinates, world config, buildings. Script folders keep only script-specific logic. Before writing a helper, check `src/shared/` for one that already exists.
2. **Unit tests.** Each module gets a test file in the matching place under `test/`: `src/shared/x.mjs` is tested in `test/shared/`, and `src/scripts/<name>/` in `test/scripts/<name>/`. Use saved HTML fixtures in `test/fixtures/` for game pages. All tests must pass before committing.
3. **Documentation.** Update `README.md`: the script's section (what it does, where it runs, settings, limits) and the shared-utilities list when `src/shared/` changes.
4. **Landing-page entry.** Each published script has an entry in `SCRIPTS` in `site/landing.mjs` with `id`, `name`, `path`, `summary`, `where`, `effect`, `risk` (`safe` = reads only, `changes` = changes game state), `stage`, a test-page link and `steps`. The steps are the "How to use" list; they are trusted HTML and must name buttons exactly as the UI does. `test/site/landing.test.mjs` and `test/build.test.mjs` check these entries.
5. **Mock test page.** Each script has a page in `test-site/` (`<name>-test.html` plus a mock module) that recreates the game DOM it needs, so it can be tried at the published site without a game account. Mocks must refuse to run off test hosts (`test-site/test-host.mjs`).
6. **Version bump.** Each script and the shared bundle has its own version in `versions.json`. Run `npm run bump` after changing code: it bumps everything whose bundled sources changed, so a change to a `src/shared/` module also bumps every script that imports it. Don't edit `versions.json` by hand. `test/versions.test.mjs` fails while a bump is missing.

## Adding a script

- Create `src/scripts/<name>/entry.mjs` and add it to `SCRIPT_ENTRIES` in `scripts/build.mjs`, then run `npm run bump` to give it version `0.1.0`. It builds to `js/scripts/<name>/<name>.js`, which is an IIFE with a `// Version:` banner.
- Users run it with `javascript:$.getScript('https://b4ldr.github.io/tw-scripts/js/scripts/<name>/<name>.js');`.
- Entry points catch errors and show them with `alert('<Script name>: ' + message)`.
- Inject dependencies (`window`, `document`, `storage`, `fetch`/`send`, `open`, timers, `now`) rather than using globals directly, so tests can replace them.

## Tribal Wars constraints

- **One user action per request.** A script must never send attacks, or make other game actions, without a click or keypress from the user for each one. Prefilling forms and opening tabs is fine; auto-submitting is not. Space out repeated requests (see `village-renamer/request-throttle.mjs`).
- **Game globals.** Use `game_data` (via `shared/game-data.mjs`) for world, player and village data. Use `Dialog.show`/`Dialog.close` and `UI.SuccessMessage`/`UI.ErrorMessage` when available; `shared/tribal-wars-ui.mjs` falls back to a native `<dialog>`. For POSTs use `csrf_token` (via `shared/game-request.mjs`).
- **World settings differ** (speed, archers, paladin, building and unit info). Read them from `interface.php?func=get_config|get_unit_info|get_building_info` via `shared/world-config.mjs`, which caches them for 7 days. Never hard-code world-specific values.
- **Page checks.** Check `game_data.screen` and URL params. Use `shared/game-page.mjs` to send the user to the right screen when the script is run elsewhere.
- **Uncertain game DOM.** DOM details that have not been confirmed in a live game must be marked as unverified in code comments or the README. Everything so far has been tested only on mock pages.
- **Storage.** Use `shared/json-store.mjs` (namespaced and versioned localStorage). Never store tokens.

## Style

- **KISS.** Choose the simplest design that meets the brief. Scripts read only what is on the current page; they never load other pages of a list. If more data is needed, tell the user to change the game view (for example its page size).
- **One function per script.** Each script does one job in one area (for example Watchtower Highlight colours by watchtower size; Incomings Dashboard handles tags and the night bonus). Don't fold one script's feature into another; users run both if they want both. Share the code through `src/shared/` instead.
- ES modules (`.mjs`), no framework, no runtime dependencies. jQuery is only assumed to exist on game pages.
- Escape user and game text with `escapeHtml` or use `textContent`.
- UI text is short and plain.
- Scripts are **alpha**: no backwards compatibility is needed for settings, storage or paths. Change them freely, but keep the README and landing page accurate.
