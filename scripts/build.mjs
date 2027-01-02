import { cp, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { readVersions } from './versions.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));

// One standalone in-game script per entry: built to js/scripts/<name>/<name>.js.
export const SCRIPT_ENTRIES = {
  'farm-shaper': 'src/scripts/farm-shaper/entry.mjs',
  'support-distance': 'src/scripts/support-distance/entry.mjs',
  'watchtower-highlight': 'src/scripts/watchtower-highlight/entry.mjs',
  'incoming-tagger': 'src/scripts/incoming-tagger/entry.mjs',
  'village-renamer': 'src/scripts/village-renamer/entry.mjs',
  'relic-planner': 'src/scripts/relic-planner/entry.mjs',
  'nukes-to-clear': 'src/scripts/nukes-to-clear/entry.mjs',
};

// The optional shared library, built to js/shared/tribal-wars.js and exposed as `TwScriptsCore`.
export const SHARED_ENTRY = 'src/shared/index.mjs';

// Everything versioned, by its name in versions.json. Each built file starts with a `// Version:` line from
// there; `npm run bump` updates it (see scripts/versions.mjs).
export const VERSION_TARGETS = {
  shared: SHARED_ENTRY,
  ...Object.fromEntries(Object.entries(SCRIPT_ENTRIES).map(([name, entry]) => [`scripts/${name}`, entry])),
};

function versionOf(versions, name) {
  const version = versions[name]?.version;
  if (!version) throw new Error(`${name} has no version in versions.json. Run npm run bump.`);
  return version;
}

// The first line is read by the landing page and test/build.test.mjs; keep it first.
const banner = (version) => ({ js: [`// Version: ${version}`, '// Copyright (c) 2026, John Bond. SPDX-License-Identifier: BSD-3-Clause', '// Source: https://github.com/b4ldr/tw-scripts'].join('\n') });

// Everything GitHub Pages serves is assembled here; it is build output and is not committed.
export const defaultSiteDirectory = '_site';
export const defaultOutputDirectory = join(defaultSiteDirectory, 'js');

// Builds the standalone in-game scripts and the optional shared bundle into `outputDirectory` (served as /js/).
export async function buildProject({ outputDirectory = defaultOutputDirectory, logLevel = 'info' } = {}) {
  const common = { bundle: true, format: 'iife', logLevel, absWorkingDir: root };
  const versions = await readVersions(root);
  for (const [name, entry] of Object.entries(SCRIPT_ENTRIES)) {
    await build({ ...common, banner: banner(versionOf(versions, `scripts/${name}`)), entryPoints: [entry], outfile: resolve(root, outputDirectory, 'scripts', name, `${name}.js`) });
  }
  await build({ ...common, banner: banner(versionOf(versions, 'shared')), entryPoints: [SHARED_ENTRY], outfile: resolve(root, outputDirectory, 'shared', 'tribal-wars.js'), globalName: 'TwScriptsCore' });
}

// Builds the whole published site: landing page, built scripts, and the mock test pages with the
// source modules and fixtures they import (kept at the same relative paths as in the repository).
export async function buildSite({ siteDirectory = defaultSiteDirectory, logLevel = 'info' } = {}) {
  const site = resolve(root, siteDirectory);
  await rm(site, { recursive: true, force: true });
  await buildProject({ outputDirectory: join(site, 'js'), logLevel });
  await cp(resolve(root, 'site'), site, { recursive: true });
  await cp(resolve(root, 'test-site'), join(site, 'test-site'), { recursive: true });
  await cp(resolve(root, 'src'), join(site, 'src'), { recursive: true });
  await cp(resolve(root, 'test', 'fixtures'), join(site, 'test', 'fixtures'), { recursive: true });
  await writeFile(join(site, '.nojekyll'), '');
  return site;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) await buildSite();
