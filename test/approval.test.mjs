import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SCRIPTS } from '../site/landing.mjs';
import { APPROVALS_FILE, approvalMarker, compareVersions, stableIndex, writeStableIndex, htmlToText, markApproved, parseApprovalRef, pendingScripts, prepareSubmissions, readApprovals, releaseTag, stablePath, submissionText } from '../scripts/approval.mjs';
import { isReleaseCandidate, readVersions, releaseVersion } from '../scripts/versions.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const script = { id: 'x', name: 'Script X', path: 'js/scripts/x/x.js', summary: 'Does X.', where: 'Anywhere.', effect: 'Reads only.', risk: 'safe', steps: ['Click <strong>Run</strong> &amp; wait.', 'Done.'] };

async function directory(context) {
  const path = await mkdtemp(join(tmpdir(), 'tw-scripts-approval-'));
  context.after(() => rm(path, { recursive: true, force: true }));
  return path;
}

test('approvals.json names only published scripts, each with a version no newer than its current one', async () => {
  const approvals = await readApprovals(root);
  const versions = await readVersions(root);
  const ids = SCRIPTS.map((entry) => entry.id);
  const parts = (version) => releaseVersion(version).split('.').map(Number);
  for (const [id, record] of Object.entries(approvals)) {
    assert.ok(ids.includes(id), `${APPROVALS_FILE}: unknown script ${id}`);
    assert.match(record.version, /^\d+\.\d+\.\d+$/);
    const [approved, current] = [parts(record.version), parts(versions[`scripts/${id}`].version)];
    const newer = approved.findIndex((value, index) => value !== current[index]);
    assert.ok(newer === -1 || approved[newer] < current[newer], `${id}: approved ${record.version} is newer than ${versions[`scripts/${id}`].version}`);
  }
});

test('a script is pending until its current version is approved', () => {
  const versions = { 'scripts/x': { version: '1.0.1' }, 'scripts/y': { version: '2.0.0' } };
  const y = { ...script, id: 'y' };
  assert.deepEqual(pendingScripts([script, y], versions, {}).map((item) => item.script.id), ['x', 'y']);
  const pending = pendingScripts([script, y], versions, { x: { version: '1.0.0' }, y: { version: '2.0.0' } });
  assert.deepEqual(pending, [{ script, version: '1.0.1', approved: { version: '1.0.0' } }]);
  const candidates = { 'scripts/x': { version: '1.0.2_rc1' }, 'scripts/y': { version: '2.0.0' } };
  assert.deepEqual(pendingScripts([script, y], candidates, {}).map((item) => item.script.id), ['y'], 'a release candidate is never pending');
});

test('parses approval refs and rejects anything else', () => {
  assert.deepEqual(parseApprovalRef('x', ['x']), { id: 'x', version: null, commit: null });
  assert.deepEqual(parseApprovalRef('x@1.2.3@abcdef1', ['x']), { id: 'x', version: '1.2.3', commit: 'abcdef1' });
  assert.throws(() => parseApprovalRef('y@1.2.3', ['x']), /Unknown script/);
  assert.throws(() => parseApprovalRef('x@1.2', ['x']), /Not a version/);
  assert.throws(() => parseApprovalRef('x@1.2.3@main; rm', ['x']), /Not a commit/);
  assert.throws(() => parseApprovalRef('x@1.2.3@abcdef1@more', ['x']), /Unknown script/);
});

test('turns step HTML into plain text', () => {
  assert.equal(htmlToText('Click <strong>Run</strong> &amp; <code>1/13</code>&#39;s<br>next'), "Click Run & 1/13's\nnext");
});

test('names releases and their stable paths', () => {
  assert.equal(releaseTag('farm-shaper', '0.5.5'), 'farm-shaper-v0.5.5');
  assert.equal(stablePath('farm-shaper', '0.5.5'), 'stable/farm-shaper/farm-shaper-0.5.5.js');
  assert.equal(stablePath('farm-shaper'), 'stable/farm-shaper/farm-shaper.js');
});

test('the submission starts with the approval marker and lists the steps and changes', () => {
  const text = submissionText({ script, version: '1.0.1', approved: { version: '1.0.0', commit: '0123456789abcdef', date: '2026-12-01' }, commit: 'fedcba9', changes: ['abc1234 Fix X'] });
  assert.ok(text.startsWith(`${approvalMarker('x', '1.0.1', 'fedcba9')}\n# Script X 1.0.1\n`));
  assert.ok(text.includes("javascript:$.getScript('https://b4ldr.github.io/tw-scripts/stable/x/x-1.0.1.js');"), 'the quickbar code loads the released file');
  assert.ok(text.includes('https://github.com/b4ldr/tw-scripts/tree/x-v1.0.1/src/scripts/x'));
  assert.ok(text.includes('https://github.com/b4ldr/tw-scripts/releases/tag/x-v1.0.1'));
  assert.match(text, /\n1\. Click Run & wait\.\n2\. Done\.\n/);
  assert.match(text, /Last approved: 1\.0\.0 on 2026-12-01 \(0123456\)\.\n\n- abc1234 Fix X\n/);
  assert.match(text, /\*\*Changes game state:\*\* No\./);
  assert.match(submissionText({ script, version: '1.0.0', approved: null, commit: 'fedcba9', changes: null }), /Not approved yet\.\n\n## Steps/);
});

test('records approvals in approvals.json', async (context) => {
  const path = await directory(context);
  await writeFile(join(path, 'versions.json'), JSON.stringify({ 'scripts/x': { version: '1.0.1' } }));
  const marked = await markApproved(path, ['x@1.0.0@abcdef1'], { scripts: [script], today: '2026-12-29' });
  assert.deepEqual(marked, [{ id: 'x', version: '1.0.0', commit: 'abcdef1', date: '2026-12-29' }]);
  assert.deepEqual(JSON.parse(await readFile(join(path, APPROVALS_FILE), 'utf8')), { x: { version: '1.0.0', commit: 'abcdef1', date: '2026-12-29' } });
  await assert.rejects(markApproved(path, ['nope'], { scripts: [script] }), /Unknown script/);
});

test('writes the built file and the submission for each pending script', async (context) => {
  const output = await directory(context);
  const list = await prepareSubmissions(root, { outputDirectory: output });
  const pending = pendingScripts(SCRIPTS, await readVersions(root), await readApprovals(root));
  assert.deepEqual(list.map((item) => item.id), pending.map((item) => item.script.id));
  assert.deepEqual(JSON.parse(await readFile(join(output, 'pending.json'), 'utf8')), list);
  for (const item of list) {
    assert.ok((await readFile(join(output, item.file), 'utf8')).startsWith(`// Version: ${item.version}\n`));
    assert.match(await readFile(join(output, item.submission), 'utf8'), new RegExp(`^<!-- approval: ${item.id}@${item.version.replace(/\./g, '\\.')}@[0-9a-f]{40} -->`));
  }
  assert.match(await readFile(join(output, 'summary.md'), 'utf8'), /^# Scripts\n/);
});

test('writes only the scripts asked for, approved or not, and refuses release candidates', async (context) => {
  const output = await directory(context);
  const versions = await readVersions(root);
  const version = (id) => versions[`scripts/${id}`].version;
  const released = SCRIPTS.find(({ id }) => !isReleaseCandidate(version(id)));
  const candidate = SCRIPTS.find(({ id }) => isReleaseCandidate(version(id)));
  if (released) {
    const list = await prepareSubmissions(root, { ids: [released.id], outputDirectory: output });
    assert.deepEqual(list.map((item) => [item.id, item.tag]), [[released.id, releaseTag(released.id, version(released.id))]]);
  }
  if (candidate) await assert.rejects(prepareSubmissions(root, { ids: [candidate.id], outputDirectory: output }), /a release candidate\. Release it first: npm run bump -- --release/);
  await assert.rejects(prepareSubmissions(root, { ids: ['nope'], outputDirectory: output }), /Unknown script: nope/);
});

test('indexes the released files: newest release and approved version', () => {
  assert.ok(compareVersions('0.1.10', '0.1.9') > 0);
  assert.equal(compareVersions('1.0.0', '1.0.0'), 0);
  const files = ['x/x-0.1.9.js', 'x/x-0.1.10.js', 'x/x.js', 'y/y-1.0.0.js', 'z/other.js', 'index.json'];
  assert.deepEqual(stableIndex(files, { x: { version: '0.1.9' }, y: { version: '2.0.0' } }), {
    x: { latest: '0.1.10', approved: '0.1.9', stable: '0.1.9' },
    y: { latest: '1.0.0', approved: null, stable: '1.0.0' },
  });
});

test('writes the stable index and the fixed-URL copy', async (context) => {
  const path = await directory(context);
  await mkdir(join(path, 'stable', 'x'), { recursive: true });
  await writeFile(join(path, 'stable', 'x', 'x-1.0.0.js'), '// Version: 1.0.0\n');
  await writeFile(join(path, 'stable', 'x', 'x-1.0.1.js'), '// Version: 1.0.1\n');
  await writeFile(join(path, APPROVALS_FILE), JSON.stringify({ x: { version: '1.0.0' } }));
  assert.deepEqual(await writeStableIndex(path, 'stable'), { x: { latest: '1.0.1', approved: '1.0.0', stable: '1.0.0' } });
  assert.equal(await readFile(join(path, 'stable', 'x', 'x.js'), 'utf8'), '// Version: 1.0.0\n');
  assert.deepEqual(JSON.parse(await readFile(join(path, 'stable', 'index.json'), 'utf8')), { x: { latest: '1.0.1', approved: '1.0.0', stable: '1.0.0' } });
});

test('the fixed URL serves the newest release while none is approved', async (context) => {
  const path = await directory(context);
  await mkdir(join(path, 'stable', 'x'), { recursive: true });
  await writeFile(join(path, 'stable', 'x', 'x-1.0.0.js'), '// Version: 1.0.0\n');
  await writeFile(join(path, 'stable', 'x', 'x-1.0.1.js'), '// Version: 1.0.1\n');
  await writeFile(join(path, APPROVALS_FILE), '{}');
  assert.deepEqual(await writeStableIndex(path, 'stable'), { x: { latest: '1.0.1', approved: null, stable: '1.0.1' } });
  assert.equal(await readFile(join(path, 'stable', 'x', 'x.js'), 'utf8'), '// Version: 1.0.1\n');
});
