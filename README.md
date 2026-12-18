# Village Renamer

This is a local, sample-data preview of the naming rules. It does not connect to Tribal Wars or rename villages.

Start a local web server from this directory, for example:

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Open http://127.0.0.1:8000/ in a browser. The preview updates as settings change; unique names are assigned one per line in the order shown. Numbering starts at `0001` and follows that same order.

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

The generated `dist/village-renamer-preview.js` is intended for the Tribal Wars script interface on a village overview. It previews only villages present on the current page, in displayed order, and cannot rename them. It has been tested on a local mock, not yet in the game. With the local server running, open http://127.0.0.1:8000/game-preview-test.html to try the mock overview.

The mock overview also offers a simulated rename test. Choose an outcome and confirm the proposed names to see successes, failures, or interruptions. The mock updates only its local page and makes no rename requests; reload it to reset the sample villages. These controls are not included in the in-game preview bundle.

## Single-village canary

The build also creates `dist/village-renamer-canary.js`. Unlike the preview, this script **can change a real village name**. It requires an explicit village selection and confirmation, checks the current page and displayed name-length limit, sends at most one request, and locks after a request. Its confirmation displays the original name for reference. Reload and verify the actual village after any attempted request, especially an uncertain result; do not retry blindly.

The canary has only been tested locally with a mocked transport. Before using it in a world, verify that the applicable script rules permit it, that the selected village ID is the request target, and that the game's `csrf_token` and name limits behave as expected. Keep a record of the original name and test just one village. The preview-only script remains available separately.

The mock bulk workflow is not connected to the canary. Village lists spanning multiple pages, full error responses, and bulk renaming remain unverified and are not enabled in the in-game scripts.