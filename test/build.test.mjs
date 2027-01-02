import test from 'node:test';
import assert from 'node:assert/strict';
import { access, mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { createContext, runInContext, Script } from 'node:vm';
import { Window } from 'happy-dom';
import { readVersions } from '../scripts/versions.mjs';
import { SCRIPT_ENTRIES, buildProject, buildSite, defaultOutputDirectory } from '../scripts/build.mjs';

test('builds one standalone, versioned script per entry plus the shared bundle', async (context) => {
  const projectDirectory = await mkdtemp(join(tmpdir(), 'tw-scripts-build-'));
  const outputDirectory = join(projectDirectory, 'js');
  context.after(() => rm(projectDirectory, { recursive: true, force: true }));
  assert.equal(defaultOutputDirectory, join('_site', 'js'));
  await buildProject({ outputDirectory, logLevel: 'silent' });
  const versions = await readVersions(fileURLToPath(new URL('..', import.meta.url)));
  assert.deepEqual((await readdir(join(outputDirectory, 'scripts'))).sort(), Object.keys(SCRIPT_ENTRIES).sort());
  for (const name of Object.keys(SCRIPT_ENTRIES)) {
    assert.deepEqual(await readdir(join(outputDirectory, 'scripts', name)), [`${name}.js`]);
    const script = await readFile(join(outputDirectory, 'scripts', name, `${name}.js`), 'utf8');
    const { version } = versions[`scripts/${name}`];
    assert.match(version, /^\d+\.\d+\.\d+(_rc\d+)?$/, 'a release or a release candidate');
    assert.ok(script.startsWith(`// Version: ${version}\n`), `${name} carries its own version`);
    assert.match(script.split('\n', 3)[1], /SPDX-License-Identifier: BSD-3-Clause/, `${name} declares its licence`);
    assert.doesNotThrow(() => new Script(script));
  }

  const farmShaper = await readFile(join(outputDirectory, 'scripts', 'farm-shaper', 'farm-shaper.js'), 'utf8');
  const farmWindow = new Window({ url: 'https://world.example/game.php?screen=overview' });
  const alerts = [];
  farmWindow.alert = (message) => alerts.push(message);
  farmWindow.eval(farmShaper);
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.deepEqual(alerts, ['Farm Shaper: Tribal Wars game data is unavailable. Run this script inside the game.']);

  // Off its two pages, Support Distance opens the support overview instead of running.
  const support = await readFile(join(outputDirectory, 'scripts', 'support-distance', 'support-distance.js'), 'utf8');
  const supportWindow = new Window({ url: 'https://world.example/game.php?village=7&screen=overview' });
  const destinations = [];
  supportWindow.location.assign = (url) => destinations.push(url);
  supportWindow.alert = (message) => assert.fail(`Unexpected alert: ${message}`);
  supportWindow.eval(support);
  assert.deepEqual(destinations, ['https://world.example/game.php?village=7&mode=units&type=away_detail&filter_villages=1&screen=overview_villages']);

  // Off the incoming overview, Watchtower Highlight opens it instead of running.
  const watchtower = await readFile(join(outputDirectory, 'scripts', 'watchtower-highlight', 'watchtower-highlight.js'), 'utf8');
  const watchtowerWindow = new Window({ url: 'https://world.example/game.php?village=7&screen=overview' });
  watchtowerWindow.location.assign = (url) => destinations.push(url);
  watchtowerWindow.alert = (message) => assert.fail(`Unexpected alert: ${message}`);
  watchtowerWindow.eval(watchtower);
  assert.equal(destinations.at(-1), 'https://world.example/game.php?village=7&mode=incomings&subtype=attacks&screen=overview_villages');

  // Off the incoming overview, Incoming Tagger opens it too.
  const tagger = await readFile(join(outputDirectory, 'scripts', 'incoming-tagger', 'incoming-tagger.js'), 'utf8');
  const taggerWindow = new Window({ url: 'https://world.example/game.php?village=8&screen=overview' });
  taggerWindow.location.assign = (url) => destinations.push(url);
  taggerWindow.alert = (message) => assert.fail(`Unexpected alert: ${message}`);
  taggerWindow.eval(tagger);
  assert.equal(destinations.at(-1), 'https://world.example/game.php?village=8&mode=incomings&subtype=attacks&screen=overview_villages');

  // Off the relics page, Relic Planner opens its Inventory tab.
  const relics = await readFile(join(outputDirectory, 'scripts', 'relic-planner', 'relic-planner.js'), 'utf8');
  const relicsWindow = new Window({ url: 'https://world.example/game.php?village=9&screen=overview' });
  relicsWindow.location.assign = (url) => destinations.push(url);
  relicsWindow.alert = (message) => assert.fail(`Unexpected alert: ${message}`);
  relicsWindow.eval(relics);
  assert.equal(destinations.at(-1), 'https://world.example/game.php?village=9&mode=inventory&screen=relic_system');

  const shared = await readFile(join(outputDirectory, 'shared', 'tribal-wars.js'), 'utf8');
  assert.ok(shared.startsWith(`// Version: ${versions.shared.version}\n`), 'the shared bundle carries its own version');
  const scope = createContext({ URLSearchParams });
  runInContext(shared, scope);
  assert.equal(scope.TwScriptsCore.isGameScreen({ pathname: '/game.php', search: '?screen=main' }, 'main'), true);
  assert.equal(typeof scope.TwScriptsCore.ensureGameScreen, 'function');
  assert.equal(typeof scope.TwScriptsCore.postGameAction, 'function');
  assert.equal(typeof scope.TwScriptsCore.parseReport, 'function');
  assert.equal(typeof scope.TwScriptsCore.createWorldDataLoader, 'function');
  assert.equal(typeof scope.TwScriptsCore.parseVillageAnchor, 'function');
  assert.equal(typeof scope.TwScriptsCore.readIncomingCommands, 'function');
  assert.equal(typeof scope.TwScriptsCore.renameCommand, 'function');
  assert.equal(scope.TwScriptsCore.addTag('Ram', 'SNIPE'), '[SNIPE] Ram');
  assert.equal(scope.TwScriptsCore.distanceBand(15, [10, 20]), 1);
  assert.equal(scope.TwScriptsCore.relativePosition(15, 10, 20), 0.5);
});

test('the village renamer loads through $.getScript like a quickbar link without sending requests', async (context) => {
  const projectDirectory = await mkdtemp(join(tmpdir(), 'tw-scripts-build-'));
  context.after(() => rm(projectDirectory, { recursive: true, force: true }));
  await buildProject({ outputDirectory: projectDirectory, logLevel: 'silent' });
  const renamer = await readFile(join(projectDirectory, 'scripts', 'village-renamer', 'village-renamer.js'), 'utf8');
  const jquery = await readFile(createRequire(import.meta.url).resolve('jquery'), 'utf8');
  const window = new Window({ url: 'https://world.example/game.php?screen=overview_villages', settings: { enableJavaScriptEvaluation: true, suppressInsecureJavaScriptEnvironmentWarning: true } });
  window.document.body.innerHTML = '<span class="quickedit-vn" data-id="1" data-length="32"><span class="quickedit-label" data-text="Old">Old (430|414) K44</span></span>';
  let renameRequests = 0;
  window.fetch = () => { renameRequests += 1; throw new Error('Unexpected request'); };
  window.eval(jquery);
  const requestedUrls = [];
  window.$.ajaxTransport('+script', (options) => ({
    send: (_headers, complete) => { requestedUrls.push(options.url); complete(200, 'success', { text: renamer }, 'Content-Type: text/javascript'); },
    abort: () => {},
  }));
  const url = 'https://b4ldr.github.io/tw-scripts/js/scripts/village-renamer/village-renamer.js';
  await new Promise((resolve, reject) => {
    window.$.getScript(url).done(resolve).fail((_request, status) => reject(new Error(status)));
  });
  assert.equal(requestedUrls.length, 1);
  assert.ok(requestedUrls[0].startsWith(url));
  assert.ok(window.document.querySelector('[data-apply]'));
  assert.equal(renameRequests, 0);
});

test('assembles the published site with the landing page, scripts and mock pages', async (context) => {
  const projectDirectory = await mkdtemp(join(tmpdir(), 'tw-scripts-site-'));
  context.after(() => rm(projectDirectory, { recursive: true, force: true }));
  const site = await buildSite({ siteDirectory: join(projectDirectory, '_site'), logLevel: 'silent' });
  for (const path of [
    'index.html', 'landing.mjs', 'site.css', '.nojekyll',
    'js/scripts/farm-shaper/farm-shaper.js', 'js/scripts/support-distance/support-distance.js', 'js/scripts/village-renamer/village-renamer.js', 'js/shared/tribal-wars.js',
    'test-site/farm-shaper-test.html', 'test-site/farm-shaper-mock.mjs', 'test-site/village-renamer-test.html',
    'test-site/support-distance-test.html', 'test-site/support-distance-mock.mjs',
    'js/scripts/watchtower-highlight/watchtower-highlight.js', 'test-site/watchtower-highlight-test.html', 'test-site/watchtower-highlight-mock.mjs', 'test-site/incomings-examples.mjs',
    'js/scripts/incoming-tagger/incoming-tagger.js', 'test-site/incoming-tagger-test.html', 'test-site/incoming-tagger-mock.mjs', 'test/fixtures/watchtower-highlight/incomings.html', 'test/fixtures/support-distance/units-home.html', 'test/fixtures/support-distance/support-overview.html',
    'js/scripts/relic-planner/relic-planner.js', 'test-site/relic-planner-test.html', 'test-site/relic-planner-mock.mjs', 'test/fixtures/relic-planner/relic_inventory.html',
    'src/scripts/farm-shaper/report-ui.mjs', 'src/shared/report.mjs',
    'test/fixtures/farm-shaper/scout-report.html', 'test/fixtures/village-renamer/village_names.txt',
  ]) await access(join(site, path));
  await assert.rejects(access(join(site, 'dist')), undefined, 'no legacy dist/ folder');
  const landing = await readFile(join(site, 'landing.mjs'), 'utf8');
  const { SCRIPTS } = await import(`data:text/javascript,${encodeURIComponent(landing)}`);
  for (const script of SCRIPTS) {
    await access(join(site, script.path));
    for (const link of script.tests) await access(join(site, link.href));
  }
});

test('the built Relic Planner finds the game\'s RelicSystem, which the game declares with a top-level let', async (context) => {
  const projectDirectory = await mkdtemp(join(tmpdir(), 'tw-scripts-relics-'));
  const outputDirectory = join(projectDirectory, 'js');
  context.after(() => rm(projectDirectory, { recursive: true, force: true }));
  await buildProject({ outputDirectory, logLevel: 'silent' });
  const script = await readFile(join(outputDirectory, 'scripts', 'relic-planner', 'relic-planner.js'), 'utf8');
  // Plain V8 scripts share top-level let names, as browser scripts do (happy-dom's eval does not).
  const page = createContext({ URLSearchParams, URL });
  const log = [];
  page.record = (entry) => log.push(entry);
  runInContext(`
    globalThis.window = globalThis;
    globalThis.location = { href: 'https://world.example/game.php?village=9&screen=relic_system#tw-relic=equip:1:9', pathname: '/game.php', search: '?village=9&screen=relic_system', hash: '#tw-relic=equip:1:9' };
    globalThis.history = { state: null, replaceState() {} };
    globalThis.document = { defaultView: globalThis };
    globalThis.UI = { SuccessMessage: (message) => record(message), ErrorMessage: (message) => record('error: ' + message) };
    globalThis.alert = (message) => record('alert: ' + message);
  `, page);
  runInContext(`let RelicSystem; RelicSystem = { Inventory: { village_id: 9, can_equip: true, village_relic: null, all_relics: [{ id: 1, name: 'Relic 1', quality: 'polished', range: 2, village_id: null, main_stat: { name: '+5% wood production' }, sub_stats: [] }], RelicDetailsPanel: { equipRelicClick: (id) => record('equip ' + id) } } };`, page);
  assert.equal(runInContext('typeof window.RelicSystem', page), 'undefined');
  runInContext(script, page);
  assert.deepEqual(log, ['equip 1', 'Relic Planner: Confirm in the game\'s box to equip Relic 1.']);
});
