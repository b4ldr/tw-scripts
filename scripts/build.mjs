import { copyFile, mkdir } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const scripts = {
  preview: 'src/scripts/village-renamer/game-entry.mjs',
  canary: 'src/scripts/village-renamer/canary-entry.mjs',
  bulk: 'src/scripts/village-renamer/bulk-entry.mjs',
};

const version = '0.1.6';
const banner = { js: `// Version: ${version}` };

export const defaultOutputDirectory = join('docs', 'js');

export async function buildProject({ outputDirectory = defaultOutputDirectory, compatibilityDirectory = join(dirname(outputDirectory), 'dist'), logLevel = 'info' } = {}) {
  const renamerDirectory = join(outputDirectory, 'scripts', 'village-renamer');
  await build({
    entryPoints: scripts,
    outdir: renamerDirectory,
    bundle: true,
    format: 'iife',
    banner,
    logLevel,
  });

  await build({
    entryPoints: ['src/shared/index.mjs'],
    outfile: join(outputDirectory, 'shared', 'tribal-wars.js'),
    bundle: true,
    format: 'iife',
    globalName: 'TwScriptsCore',
    banner,
    logLevel,
  });

  const compatibilityScripts = join(compatibilityDirectory, 'scripts', 'village-renamer');
  const compatibilityShared = join(compatibilityDirectory, 'shared');
  await mkdir(compatibilityScripts, { recursive: true });
  await mkdir(compatibilityShared, { recursive: true });
  for (const name of Object.keys(scripts)) {
    const source = join(renamerDirectory, `${name}.js`);
    await copyFile(source, join(compatibilityDirectory, `village-renamer-${name}.js`));
    await copyFile(source, join(compatibilityScripts, `${name}.js`));
  }
  await copyFile(join(outputDirectory, 'shared', 'tribal-wars.js'), join(compatibilityShared, 'tribal-wars.js'));
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) await buildProject();
