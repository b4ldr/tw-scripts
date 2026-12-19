# Tribal Wars Scripts

The local preview uses sample data and does not connect to Tribal Wars. Separate in-game scripts are built for previewing and renaming villages.

## Project layout

- `src/shared/`: reusable Tribal Wars utilities.
- `src/scripts/village-renamer/`: village-renaming modules and entry points.
- `test/shared/` and `test/scripts/village-renamer/`: automated tests for each area.
- `test/fixtures/village-renamer/`: real-world village-name test data.
- `test-site/`: local preview pages and simulated game data.
- `scripts/`: build tooling.
- `docs/js/shared/`: generated shared utilities.
- `docs/js/scripts/village-renamer/`: generated village-renaming scripts.
- `docs/dist/`: compatibility copies for existing published links.

Each village-renaming script is a self-contained classic JavaScript bundle. It includes the shared utilities it needs and does not require the shared bundle to be loaded first. The optional `docs/js/shared/tribal-wars.js` bundle exposes reusable utilities as `TwScriptsCore`.

For a new script, add its modules and entry point under `src/scripts/<script-name>/`, its tests under `test/scripts/<script-name>/`, and its build entry in `scripts/build.mjs`. Import genuinely shared utilities from `src/shared/`; the build should keep each runnable script standalone.

Start a local web server from this directory, for example:

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Open http://127.0.0.1:8000/test-site/ in a browser. The preview updates as settings change; unique names are assigned one per line in the order shown. Numbering starts at `0001` and follows that same order.

The local sample pages read the names from `test/fixtures/village-renamer/village_names.txt`. Village IDs and coordinates are synthetic. Unique-name suggestions are derived from the list, with sample placeholders added for duplicates. Backups made using the earlier hard-coded sample IDs may not match the new fixture; they are not deleted.

Install the development dependencies and run the tests with Node.js 20 or newer:

```sh
npm install
npm test
```

## In-game preview

Build the standalone preview script:

```sh
npm run build
```

Set GitHub Pages to **Deploy from a branch**, select the publishing branch and the `/docs` folder, and save the setting. Commit and push the generated `docs/` files to that branch after building. GitHub Pages serves the contents of `docs/` at the site root, so existing quickbar links continue to work, including:

```js
javascript:$.getScript('https://b4ldr.github.io/tw-scripts/dist/village-renamer-canary.js');
```

The grouped equivalent is published at `js/scripts/village-renamer/canary.js`. The build also creates identical compatibility copies under `docs/dist/`, preserving the existing `dist/` URLs.

Each generated script starts with a `// Version:` comment. Update the version in `scripts/build.mjs` before publishing a new version, then compare the first line of the loaded script with the published file to check for a cached copy.

The generated `docs/js/scripts/village-renamer/preview.js` is intended for the Tribal Wars script interface. If run from another game screen, it navigates to the village overview first while preserving the current village and sitter context. It previews only villages present on that page, in displayed order, and cannot rename them. It has been tested on a local mock, not yet in the game. With the local server running, open http://127.0.0.1:8000/test-site/game-preview-test.html to try the mock overview.

The mock overview also offers a simulated rename test. Choose an outcome and confirm the proposed names to see successes, failures, or interruptions. The mock updates only its local page and makes no rename requests; reload it to reset the sample villages. These controls are not included in the in-game preview bundle.

For the actual bulk interface with a simulated local transport, open http://127.0.0.1:8000/test-site/bulk-test.html. Choose a simulated response, optionally save a backup locally, and confirm the simulation. Reload to show simulated changes in the overview, then test restoring a backup if you saved one. **Reset sample villages** resets the simulated server without deleting saved backups. This page runs only on localhost and does not send rename requests to the game.

## Single-village canary

The build also creates `docs/js/scripts/village-renamer/canary.js`. Unlike the preview, this script **can change a real village name**. It requires an explicit village selection and confirmation, checks the current page and displayed name-length limit, sends at most one request, and locks after a request. Its confirmation displays the original name for reference. Reload and verify the actual village after any attempted request, especially an uncertain result; do not retry blindly.

The canary has been tested locally with a mocked transport and reported working by the user. Verify that the applicable script rules permit it, that the selected village ID is the request target, and that the game's `csrf_token` and name limits behave as expected. Keep a record of the original name and test just one village. The preview-only script remains available separately.

## Bulk rename

The build creates `docs/js/scripts/village-renamer/bulk.js`, which **can rename multiple real villages**. It only includes villages on the current overview page, in the order shown. Review the preview and explicitly confirm the changes. Saving current names locally is optional and happens only when requested. A backup contains village data but no security token.

By default, matching names are skipped. Numbered names with at least four digits and the selected name are retained; new villages receive unused numbers in page order. For unique names, number prefixes are enabled by default. Any village with a four-or-more-digit prefix is treated as already named, even when its name is not in the supplied list. Names already in use on the current page are removed from the available list using case-insensitive comparison.

You can supply just one or a few unique names: they are assigned to the first unnumbered villages in page order, using the lowest unused numbers. Remaining villages show **Waiting for name** and are not changed. Skipped villages are hidden by default; select **Show skipped** to display them. The script treats every unnumbered village as eligible, so check the preview carefully. If number prefixes are turned off, supply enough names for all villages that need names; the script cannot otherwise distinguish previously named villages from new ones.

Select **Force rename everything** to assign names afresh in page order and send requests even for names that already match. In unique mode, force requires one distinct name per village. This override does not apply to backup restoration. Names and numbers on other pages are not checked.

Backups are stored in the browser's localStorage for the current world origin. Enter an optional name before saving; the **Saved backups** dropdown shows that name with the timestamp, or just the timestamp for older or unnamed backups. Select a backup and choose **Delete selected backup** to remove it after confirmation. Multiple snapshots are retained, but their contents are not displayed in the interface. They are not separated by player account and do not follow you to another browser or device. Clearing site data, private browsing, or storage restrictions can remove them. If storage is unavailable, renaming is still possible but backups cannot be saved or restored.

Requests are sequential, with a minimum 200 ms between request starts. If a response takes longer than 200 ms, the next request can start as soon as the previous one completes. The stop button prevents further requests after the current request; an error or uncertain response also stops the run. Reload and verify the actual villages before any retry. The per-village results and saved backup help identify confirmed, unconfirmed, and pending changes.

To restore, select a backup under **Saved backups**, choose **Preview restore**, and review the current and saved names before confirming **Restore names**. Villages are matched by ID. Every village in the backup must be present on the current page; otherwise no restore is attempted. Current names are not automatically backed up before restoring; use **Save names locally** first if you want to keep them. Restores use the same sequential, stop-on-error behavior and should also be verified after reloading.

Bulk renaming and restoration have only been tested with a mock transport, and the pause does not establish compliance with game rules. Verify the rules and start with a small group. Pagination, full game error responses, and bulk behavior in a live world remain unverified.
