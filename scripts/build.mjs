import { cp, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const root = fileURLToPath(new URL('..', import.meta.url));

// One standalone in-game script per entry: built to js/scripts/<name>/<name>.js.
export const SCRIPT_ENTRIES = {
  'farm-shaper': 'src/scripts/farm-shaper/entry.mjs',
  'support-distance': 'src/scripts/support-distance/entry.mjs',
  'watchtower-highlight': 'src/scripts/watchtower-highlight/entry.mjs',
  'village-renamer': 'src/scripts/village-renamer/entry.mjs',
};

const version = '0.5.0';
const banner = { js: `// Version: ${version}` };

// Everything GitHub Pages serves is assembled here; it is build output and is not committed.
export const defaultSiteDirectory = '_site';
export const defaultOutputDirectory = join(defaultSiteDirectory, 'js');

// Builds the standalone in-game scripts and the optional shared bundle into `outputDirectory` (served as /js/).
export async function buildProject({ outputDirectory = defaultOutputDirectory, logLevel = 'info' } = {}) {
  const common = { bundle: true, format: 'iife', banner, logLevel, absWorkingDir: root };
  for (const [name, entry] of Object.entries(SCRIPT_ENTRIES)) {
    await build({ ...common, entryPoints: [entry], outfile: resolve(root, outputDirectory, 'scripts', name, `${name}.js`) });
  }
  await build({ ...common, entryPoints: ['src/shared/index.mjs'], outfile: resolve(root, outputDirectory, 'shared', 'tribal-wars.js'), globalName: 'TwScriptsCore' });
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
