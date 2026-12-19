import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { createContext, runInContext, Script } from 'node:vm';
import { Window } from 'happy-dom';
import { buildProject, defaultOutputDirectory } from '../scripts/build.mjs';

test('builds standalone scripts and preserves existing public paths', async (context) => {
  const projectDirectory = await mkdtemp(join(tmpdir(), 'tw-scripts-build-'));
  const outputDirectory = join(projectDirectory, 'docs', 'js');
  const compatibilityDirectory = join(projectDirectory, 'docs', 'dist');
  context.after(() => rm(projectDirectory, { recursive: true, force: true }));
  assert.equal(defaultOutputDirectory, join('docs', 'js'));
  await buildProject({ outputDirectory, logLevel: 'silent' });
  for (const name of ['preview', 'canary', 'bulk']) {
    const grouped = await readFile(join(outputDirectory, 'scripts', 'village-renamer', `${name}.js`), 'utf8');
    const legacy = await readFile(join(compatibilityDirectory, `village-renamer-${name}.js`), 'utf8');
    const legacyGrouped = await readFile(join(compatibilityDirectory, 'scripts', 'village-renamer', `${name}.js`), 'utf8');
    assert.equal(legacy, grouped);
    assert.equal(legacyGrouped, grouped);
    assert.match(grouped, /^\/\/ Version: \d+\.\d+\.\d+\n/);
    assert.doesNotThrow(() => new Script(legacy));
  }

  const shared = await readFile(join(outputDirectory, 'shared', 'tribal-wars.js'), 'utf8');
  assert.equal(await readFile(join(compatibilityDirectory, 'shared', 'tribal-wars.js'), 'utf8'), shared);
  const scope = createContext({ URLSearchParams });
  runInContext(shared, scope);
  assert.equal(scope.TwScriptsCore.isGameScreen({ pathname: '/game.php', search: '?screen=main' }, 'main'), true);
  assert.equal(typeof scope.TwScriptsCore.ensureGameScreen, 'function');
  assert.equal(typeof scope.TwScriptsCore.postGameAction, 'function');

  const canary = await readFile(join(compatibilityDirectory, 'village-renamer-canary.js'), 'utf8');
  const jquery = await readFile(createRequire(import.meta.url).resolve('jquery'), 'utf8');
  const window = new Window({ url: 'https://world.example/game.php?screen=overview_villages', settings: { enableJavaScriptEvaluation: true, suppressInsecureJavaScriptEnvironmentWarning: true } });
  window.document.body.innerHTML = '<span class="quickedit-vn" data-id="1" data-length="32"><span class="quickedit-label" data-text="Old">Old (430|414) K44</span></span>';
  let renameRequests = 0;
  window.fetch = () => { renameRequests += 1; throw new Error('Unexpected request'); };
  window.eval(jquery);
  const requestedUrls = [];
  window.$.ajaxTransport('+script', (options) => ({
    send: (_headers, complete) => { requestedUrls.push(options.url); complete(200, 'success', { text: canary }, 'Content-Type: text/javascript'); },
    abort: () => {},
  }));
  await new Promise((resolve, reject) => {
    window.$.getScript('https://b4ldr.github.io/tw-scripts/dist/village-renamer-canary.js').done(resolve).fail((_request, status) => reject(new Error(status)));
  });
  assert.equal(requestedUrls.length, 1);
  assert.match(requestedUrls[0], /^https:\/\/b4ldr\.github\.io\/tw-scripts\/dist\/village-renamer-canary\.js/);
  assert.ok(window.document.querySelector('[data-rename]'));
  assert.equal(renameRequests, 0);
});
