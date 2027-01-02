import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { VERSION_TARGETS } from '../scripts/build.mjs';
import { FIRST_VERSION, NOTICE, VERSIONS_FILE, bumpVersion, bumpVersions, checkVersions, fingerprint, readVersions } from '../scripts/versions.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));

test('every script and the shared bundle has an up-to-date version', async () => {
  const recorded = await readVersions(root);
  assert.deepEqual(Object.keys(recorded).sort(), Object.keys(VERSION_TARGETS).sort(), `${VERSIONS_FILE} lists exactly the built files`);
  const stale = (await checkVersions(root, VERSION_TARGETS)).filter((result) => result.changed).map((result) => result.name);
  assert.deepEqual(stale, [], `Sources changed without a version bump: ${stale.join(', ')}. Run npm run bump.`);
});

test('bumps patch, minor and major versions', () => {
  assert.equal(bumpVersion('0.5.0'), '0.5.1');
  assert.equal(bumpVersion('0.5.3', 'minor'), '0.6.0');
  assert.equal(bumpVersion('0.5.3', 'major'), '1.0.0');
  assert.throws(() => bumpVersion('1.2'), /Not a version/);
  assert.throws(() => bumpVersion('1.2.3', 'huge'), /Unknown bump level/);
});

// A small project: two shared modules, a shared index exporting both, and two scripts using one each.
async function project(context) {
  const directory = await mkdtemp(join(tmpdir(), 'tw-scripts-versions-'));
  context.after(() => rm(directory, { recursive: true, force: true }));
  const files = {
    'src/shared/a.mjs': 'export const a = 1;\n',
    'src/shared/b.mjs': 'export const b = 2;\n',
    'src/shared/index.mjs': "export { a } from './a.mjs';\nexport { b } from './b.mjs';\n",
    'src/scripts/x/entry.mjs': "import { a } from '../../shared/a.mjs';\nconsole.log(a);\n",
    'src/scripts/y/entry.mjs': "import { b } from '../../shared/b.mjs';\nconsole.log(b);\n",
  };
  for (const [path, content] of Object.entries(files)) {
    await mkdir(join(directory, path, '..'), { recursive: true });
    await writeFile(join(directory, path), content);
  }
  return directory;
}
const targets = { shared: 'src/shared/index.mjs', 'scripts/x': 'src/scripts/x/entry.mjs', 'scripts/y': 'src/scripts/y/entry.mjs' };
const versions = async (directory) => Object.fromEntries(Object.entries(await readVersions(directory)).map(([name, record]) => [name, record.version]));

test('a change to a shared module bumps the shared bundle and only the scripts that import it', async (context) => {
  const directory = await project(context);
  assert.deepEqual(await bumpVersions(directory, targets), [
    { name: 'shared', from: null, to: FIRST_VERSION },
    { name: 'scripts/x', from: null, to: FIRST_VERSION },
    { name: 'scripts/y', from: null, to: FIRST_VERSION },
  ]);
  assert.deepEqual(await bumpVersions(directory, targets), [], 'nothing changed');

  await writeFile(join(directory, 'src/shared/a.mjs'), 'export const a = 3;\n');
  assert.deepEqual((await checkVersions(directory, targets)).map((result) => [result.name, result.changed]), [['shared', true], ['scripts/x', true], ['scripts/y', false]]);
  assert.deepEqual(await bumpVersions(directory, targets), [{ name: 'shared', from: '0.1.0', to: '0.1.1' }, { name: 'scripts/x', from: '0.1.0', to: '0.1.1' }]);
  assert.deepEqual(await versions(directory), { shared: '0.1.1', 'scripts/x': '0.1.1', 'scripts/y': '0.1.0' });

  await writeFile(join(directory, 'src/scripts/y/entry.mjs'), "import { b } from '../../shared/b.mjs';\nconsole.log(b + 1);\n");
  assert.deepEqual(await bumpVersions(directory, targets, { level: 'minor' }), [{ name: 'scripts/y', from: '0.1.0', to: '0.2.0' }], 'a script-only change leaves the shared bundle alone');
});

test('a script that starts importing another shared module is bumped, and removed targets are dropped', async (context) => {
  const directory = await project(context);
  await bumpVersions(directory, targets);
  await writeFile(join(directory, 'src/scripts/y/entry.mjs'), "import { a } from '../../shared/a.mjs';\nimport { b } from '../../shared/b.mjs';\nconsole.log(a, b);\n");
  await writeFile(join(directory, 'src/shared/a.mjs'), 'export const a = 4;\n');
  const { 'scripts/x': _removed, ...remaining } = targets;
  assert.deepEqual((await bumpVersions(directory, remaining)).map((bump) => bump.name), ['shared', 'scripts/y']);
  assert.deepEqual(Object.keys(await readVersions(directory)), ['shared', 'scripts/y']);
  assert.match(await readFile(join(directory, VERSIONS_FILE), 'utf8'), /\n$/);
  await assert.rejects(bumpVersions(directory, remaining, { level: 'huge' }), /Unknown bump level/);
});

test('the fingerprint covers the licence notice, so changing it bumps every file', async (context) => {
  const directory = await project(context);
  const inputs = ['src/shared/a.mjs'];
  assert.equal(await fingerprint(directory, inputs), await fingerprint(directory, inputs, NOTICE));
  assert.notEqual(await fingerprint(directory, inputs), await fingerprint(directory, inputs, ['// Other notice']));
});
