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
export const VERSIONS_FILE = 'versions.json';
export const FIRST_VERSION = '0.1.0';
export const LEVELS = ['patch', 'minor', 'major'];

export function bumpVersion(version, level = 'patch') {
  const match = String(version).match(/^(\d+)\.(\d+)\.(\d+)$/);
  if (!match) throw new Error(`Not a version: ${version}`);
  const [major, minor, patch] = match.slice(1).map(Number);
  if (level === 'major') return `${major + 1}.0.0`;
  if (level === 'minor') return `${major}.${minor + 1}.0`;
  if (level === 'patch') return `${major}.${minor}.${patch + 1}`;
  throw new Error(`Unknown bump level: ${level}`);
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
