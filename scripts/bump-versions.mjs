// npm run bump [-- --minor | --major]: bumps the version of the shared bundle and of every script whose
// bundled sources changed since versions.json was last written. A change in src/shared/ bumps the shared
// bundle and each script that imports the changed module.
import { fileURLToPath } from 'node:url';
import { VERSION_TARGETS } from './build.mjs';
import { LEVELS, bumpVersions } from './versions.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const flags = process.argv.slice(2);
const unknown = flags.filter((flag) => !LEVELS.some((level) => flag === `--${level}`));
if (unknown.length) {
  console.error(`Unknown option: ${unknown.join(' ')}. Use --minor or --major (patch is the default).`);
  process.exit(1);
}
const level = LEVELS.find((name) => flags.includes(`--${name}`) && name !== 'patch') ?? 'patch';
const bumps = await bumpVersions(root, VERSION_TARGETS, { level });
if (bumps.length === 0) console.log('Nothing changed: no versions bumped.');
for (const { name, from, to } of bumps) console.log(`${name}: ${from ?? 'new'} -> ${to}`);
