import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { VERSION_TARGETS } from '../scripts/build.mjs';
import { FIRST_VERSION, NOTICE, VERSIONS_FILE, bumpVersion, bumpVersions, checkVersions, fingerprint, isReleaseCandidate, parseVersion, readVersions, releaseVersion, releaseVersions } from '../scripts/versions.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));

test('every script and the shared bundle has an up-to-date version', async () => {
  const recorded = await readVersions(root);
  assert.deepEqual(Object.keys(recorded).sort(), Object.keys(VERSION_TARGETS).sort(), `${VERSIONS_FILE} lists exactly the built files`);
  const stale = (await checkVersions(root, VERSION_TARGETS)).filter((result) => result.changed).map((result) => result.name);
  assert.deepEqual(stale, [], `Sources changed without a version bump: ${stale.join(', ')}. Run npm run bump.`);
});

test('a bump makes a release candidate of the next version; more bumps count the candidates up', () => {
  assert.equal(bumpVersion('0.5.0'), '0.5.1_rc1');
  assert.equal(bumpVersion('0.5.3', 'minor'), '0.6.0_rc1');
  assert.equal(bumpVersion('0.5.3', 'major'), '1.0.0_rc1');
  assert.equal(bumpVersion('0.5.1_rc1'), '0.5.1_rc2');
  assert.equal(bumpVersion('0.5.1_rc9'), '0.5.1_rc10');
  assert.equal(bumpVersion('0.5.1_rc2', 'minor'), '0.6.0_rc1', 'a bigger step starts a new candidate');
  assert.equal(bumpVersion('0.6.0_rc1', 'minor'), '0.6.0_rc2', 'already a minor step');
  assert.equal(bumpVersion('0.6.0_rc1', 'major'), '1.0.0_rc1');
  assert.equal(bumpVersion('1.0.0_rc3', 'major'), '1.0.0_rc4');
  assert.throws(() => bumpVersion('1.2'), /Not a version/);
  assert.throws(() => bumpVersion('1.2.3-rc1'), /Not a version/);
  assert.throws(() => bumpVersion('1.2.3', 'huge'), /Unknown bump level/);
});

test('reads releases and release candidates', () => {
  assert.deepEqual(parseVersion('0.1.18_rc2'), { major: 0, minor: 1, patch: 18, rc: 2 });
  assert.deepEqual(parseVersion('0.1.18'), { major: 0, minor: 1, patch: 18, rc: null });
  assert.equal(isReleaseCandidate('0.1.18_rc2'), true);
  assert.equal(isReleaseCandidate('0.1.18'), false);
  assert.equal(releaseVersion('0.1.18_rc2'), '0.1.18');
  assert.equal(releaseVersion('0.1.18'), '0.1.18');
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
  assert.deepEqual(await bumpVersions(directory, targets), [{ name: 'shared', from: '0.1.0_rc1', to: '0.1.0_rc2' }, { name: 'scripts/x', from: '0.1.0_rc1', to: '0.1.0_rc2' }]);
  assert.deepEqual(await versions(directory), { shared: '0.1.0_rc2', 'scripts/x': '0.1.0_rc2', 'scripts/y': '0.1.0_rc1' });

  await writeFile(join(directory, 'src/scripts/y/entry.mjs'), "import { b } from '../../shared/b.mjs';\nconsole.log(b + 1);\n");
  assert.deepEqual(await bumpVersions(directory, targets, { level: 'major' }), [{ name: 'scripts/y', from: '0.1.0_rc1', to: '1.0.0_rc1' }], 'a script-only change leaves the shared bundle alone');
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

test('a release turns candidates into releases, only for the named targets, and only if nothing changed since', async (context) => {
  const directory = await project(context);
  await bumpVersions(directory, targets);
  assert.deepEqual(await releaseVersions(directory, targets, { names: ['scripts/x'] }), [{ name: 'scripts/x', from: '0.1.0_rc1', to: '0.1.0' }]);
  assert.deepEqual(await versions(directory), { shared: '0.1.0_rc1', 'scripts/x': '0.1.0', 'scripts/y': '0.1.0_rc1' });
  assert.deepEqual((await checkVersions(directory, targets)).filter((result) => result.changed), [], 'the fingerprints stay as they were');
  assert.deepEqual(await releaseVersions(directory, targets, { names: ['scripts/x'] }), [], 'already a release');

  await writeFile(join(directory, 'src/scripts/x/entry.mjs'), "import { a } from '../../shared/a.mjs';\nconsole.log(a + 1);\n");
  assert.deepEqual(await bumpVersions(directory, targets), [{ name: 'scripts/x', from: '0.1.0', to: '0.1.1_rc1' }], 'the next change after a release is a new candidate');
  await writeFile(join(directory, 'src/shared/b.mjs'), 'export const b = 5;\n');
  await assert.rejects(releaseVersions(directory, targets), /Sources changed since the last bump: shared, scripts\/y/, 'an untested change is never released');
  await assert.rejects(releaseVersions(directory, targets, { names: ['scripts/z'] }), /Unknown target: scripts\/z/);
  await bumpVersions(directory, targets);
  assert.deepEqual((await releaseVersions(directory, targets)).map(({ name, to }) => [name, to]), [['shared', '0.1.0'], ['scripts/x', '0.1.1'], ['scripts/y', '0.1.0']], 'every candidate by default');
});
