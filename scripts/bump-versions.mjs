// npm run bump [-- --minor | --major]: makes the shared bundle and every script whose bundled sources changed
// since versions.json was last written a release candidate of its next version (0.1.17 -> 0.1.18_rc1, then
// _rc2, ...). A change in src/shared/ bumps the shared bundle and each script that imports the changed module.
// npm run bump -- --release [id,...]: turns release candidates into releases (0.1.18_rc2 -> 0.1.18): every
// candidate, or only the named ones (script ids such as relic-planner, or shared).
import { fileURLToPath } from 'node:url';
import { VERSION_TARGETS } from './build.mjs';
import { LEVELS, bumpVersions, releaseVersions } from './versions.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const args = process.argv.slice(2);
try {
  if (args[0] === '--release') {
    if (args.length > 2) throw new Error(`Unknown option: ${args.slice(2).join(' ')}`);
    const names = args[1] ? args[1].split(',').filter(Boolean).map((id) => (id === 'shared' ? id : `scripts/${id}`)) : null;
    const releases = await releaseVersions(root, VERSION_TARGETS, { names });
    if (releases.length === 0) console.log('No release candidates: nothing released.');
    for (const { name, from, to } of releases) console.log(`${name}: ${from} -> ${to}`);
  } else {
    const unknown = args.filter((flag) => !LEVELS.some((level) => flag === `--${level}`));
    if (unknown.length) throw new Error(`Unknown option: ${unknown.join(' ')}. Use --minor, --major or --release [id,...].`);
    const level = LEVELS.find((name) => args.includes(`--${name}`) && name !== 'patch') ?? 'patch';
    const bumps = await bumpVersions(root, VERSION_TARGETS, { level });
    if (bumps.length === 0) console.log('Nothing changed: no versions bumped.');
    for (const { name, from, to } of bumps) console.log(`${name}: ${from ?? 'new'} -> ${to}`);
  }
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
