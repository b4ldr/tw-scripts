import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { build } from 'esbuild';

// versions.json records, for each built file, its version and a fingerprint of every source file bundled
// into it. A script's fingerprint covers the src/shared/ modules it imports, so changing one of those
// changes the fingerprint of the shared bundle and of every script that uses it, and `npm run bump`
// bumps exactly those. The fingerprint also covers NOTICE, the lines build.mjs puts under each file's
// `// Version:` line, so changing the notice bumps everything. test/versions.test.mjs fails while any
// fingerprint is out of date.
// Versions are x.y.z for a release and x.y.z_rcN for a release candidate. `npm run bump` makes a changed
// target a release candidate of its next version (0.1.17 -> 0.1.18_rc1, then 0.1.18_rc2, ...); only
// `npm run bump -- --release` turns candidates into releases (0.1.18_rc2 -> 0.1.18). The Release workflow
// releases only x.y.z versions; candidates are served on the bleeding-edge js/ links alone.
export const VERSIONS_FILE = 'versions.json';
export const FIRST_VERSION = '0.1.0_rc1';
export const LEVELS = ['patch', 'minor', 'major'];
const VERSION_PATTERN = /^(\d+)\.(\d+)\.(\d+)(?:_rc(\d+))?$/;

export function parseVersion(version) {
  const match = String(version).match(VERSION_PATTERN);
  if (!match) throw new Error(`Not a version: ${version}`);
  const [major, minor, patch] = match.slice(1, 4).map(Number);
  return { major, minor, patch, rc: match[4] === undefined ? null : Number(match[4]) };
}

// True for x.y.z_rcN.
export function isReleaseCandidate(version) {
  return parseVersion(version).rc !== null;
}

// x.y.z_rcN -> x.y.z (a release stays as it is).
export function releaseVersion(version) {
  const { major, minor, patch } = parseVersion(version);
  return `${major}.${minor}.${patch}`;
}

// The next release candidate. From a release: the next patch, minor or major version, as rc1. From a
// candidate: the next rc of the same version, unless the level asks for a bigger step than it already is
// (0.1.18_rc2 with minor -> 0.2.0_rc1; 0.2.0_rc1 with minor -> 0.2.0_rc2).
export function bumpVersion(version, level = 'patch') {
  if (!LEVELS.includes(level)) throw new Error(`Unknown bump level: ${level}`);
  const { major, minor, patch, rc } = parseVersion(version);
  const alreadyThere = rc !== null && (level === 'patch' || (level === 'minor' && patch === 0) || (level === 'major' && minor === 0 && patch === 0));
  if (alreadyThere) return `${major}.${minor}.${patch}_rc${rc + 1}`;
  if (level === 'major') return `${major + 1}.0.0_rc1`;
  if (level === 'minor') return `${major}.${minor + 1}.0_rc1`;
  return `${major}.${minor}.${patch + 1}_rc1`;
}

// The source files esbuild bundles for `entry`, relative to `root`, sorted.
export async function bundleInputs(root, entry) {
  const result = await build({ entryPoints: [entry], bundle: true, write: false, metafile: true, format: 'iife', logLevel: 'silent', absWorkingDir: root });
  return Object.keys(result.metafile.inputs).sort();
}

// The licence and source lines under the `// Version:` line of every built file.
export const NOTICE = ['// Copyright (c) 2026, John Bond. SPDX-License-Identifier: BSD-3-Clause', '// Source: https://github.com/b4ldr/tw-scripts'];

// sha256 over NOTICE and each input's path and contents. Line endings are normalised so a checkout with CRLF matches.
export async function fingerprint(root, inputs, notice = NOTICE) {
  const hash = createHash('sha256');
  hash.update(`${notice.join('\n')}\0`);
  for (const input of inputs) {
    const content = (await readFile(join(root, input), 'utf8')).replace(/\r\n/g, '\n');
    hash.update(`${input}\0${content}\0`);
  }
  return `sha256:${hash.digest('hex')}`;
}

export async function readVersions(root) {
  try {
    return JSON.parse(await readFile(join(root, VERSIONS_FILE), 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return {};
    throw error;
  }
}

// `targets` maps a name (for example 'scripts/farm-shaper' or 'shared') to its entry file.
// Returns each target's recorded version and whether its sources changed since it was recorded.
export async function checkVersions(root, targets) {
  const recorded = await readVersions(root);
  const results = [];
  for (const [name, entry] of Object.entries(targets)) {
    const inputs = await bundleInputs(root, entry);
    const hash = await fingerprint(root, inputs);
    const record = recorded[name];
    results.push({ name, version: record?.version ?? null, hash, inputs, changed: record?.hash !== hash });
  }
  return results;
}

// Bumps every target whose sources changed (new targets start at FIRST_VERSION) and rewrites versions.json,
// dropping targets that no longer exist. Returns the bumps made.
export async function bumpVersions(root, targets, { level = 'patch' } = {}) {
  if (!LEVELS.includes(level)) throw new Error(`Unknown bump level: ${level}`);
  const results = await checkVersions(root, targets);
  const next = {};
  const bumps = [];
  for (const { name, version, hash, changed } of results) {
    const newVersion = !version ? FIRST_VERSION : changed ? bumpVersion(version, level) : version;
    next[name] = { version: newVersion, hash };
    if (newVersion !== version) bumps.push({ name, from: version, to: newVersion });
  }
  await writeFile(join(root, VERSIONS_FILE), `${JSON.stringify(next, null, 2)}\n`);
  return bumps;
}

// Turns release candidates into releases (x.y.z_rcN -> x.y.z) and rewrites versions.json. `names` limits it to
// those targets (for example ['scripts/relic-planner']); default: every candidate. Sources must not have
// changed since the last bump, so the release is exactly the candidate that was tested. Returns the changes.
export async function releaseVersions(root, targets, { names = null } = {}) {
  const results = await checkVersions(root, targets);
  for (const name of names ?? []) if (!(name in targets)) throw new Error(`Unknown target: ${name}. Use one of: ${Object.keys(targets).join(', ')}.`);
  const chosen = results.filter(({ name }) => !names || names.includes(name));
  const stale = chosen.filter(({ changed }) => changed).map(({ name }) => name);
  if (stale.length) throw new Error(`Sources changed since the last bump: ${stale.join(', ')}. Run npm run bump and test that candidate first.`);
  const recorded = await readVersions(root);
  const releases = [];
  for (const { name, version } of chosen) {
    if (!version || !isReleaseCandidate(version)) continue;
    const to = releaseVersion(version);
    recorded[name] = { ...recorded[name], version: to };
    releases.push({ name, from: version, to });
  }
  await writeFile(join(root, VERSIONS_FILE), `${JSON.stringify(recorded, null, 2)}\n`);
  return releases;
}
