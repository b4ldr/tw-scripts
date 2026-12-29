// Prepares script-approval submissions (see APPROVAL.md).
//
//   node scripts/approval.mjs                         writes _approval/: one folder per script whose current
//                                                     version is not the approved one in approvals.json
//   node scripts/approval.mjs --mark <id>[@<version>[@<commit>]][,...]
//                                                     records that version (default: the current one, at HEAD)
//                                                     as approved in approvals.json
//
// Only the standalone scripts need approval: they bundle the shared code they use.
import { execFile } from 'node:child_process';
import { copyFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { SCRIPTS, quickbarCode } from '../site/landing.mjs';
import { SCRIPT_ENTRIES, buildProject } from './build.mjs';
import { bundleInputs, readVersions } from './versions.mjs';

export const APPROVALS_FILE = 'approvals.json';
export const OUTPUT_DIRECTORY = '_approval';
export const SITE_URL = 'https://b4ldr.github.io/tw-scripts/';
export const REPO_URL = 'https://github.com/b4ldr/tw-scripts';

const VERSION = /^\d+\.\d+\.\d+$/;
const COMMIT = /^[0-9a-f]{7,40}$/;

export async function readApprovals(root) {
  try {
    return JSON.parse(await readFile(join(root, APPROVALS_FILE), 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return {};
    throw error;
  }
}

export async function writeApprovals(root, approvals) {
  const sorted = Object.fromEntries(Object.keys(approvals).sort().map((id) => [id, approvals[id]]));
  await writeFile(join(root, APPROVALS_FILE), `${JSON.stringify(sorted, null, 2)}\n`);
}

// The scripts whose current version (versions.json) is not the approved one (approvals.json).
export function pendingScripts(scripts, versions, approvals) {
  return scripts
    .map((script) => ({ script, version: versions[`scripts/${script.id}`]?.version ?? null, approved: approvals[script.id] ?? null }))
    .filter(({ version, approved }) => version && approved?.version !== version);
}

// The hidden line that ties an issue to one script version: <!-- approval: <id>@<version>@<commit> -->.
export function approvalMarker(id, version, commit) {
  return `<!-- approval: ${id}@${version}@${commit} -->`;
}

// Parses `<id>[@<version>[@<commit>]]`. Throws on an unknown id or a malformed version or commit.
export function parseApprovalRef(ref, knownIds) {
  const [id, version, commit, ...rest] = String(ref).trim().split('@');
  if (rest.length || !knownIds.includes(id)) throw new Error(`Unknown script: ${ref}. Use one of: ${knownIds.join(', ')}.`);
  if (version !== undefined && !VERSION.test(version)) throw new Error(`Not a version: ${version}`);
  if (commit !== undefined && !COMMIT.test(commit)) throw new Error(`Not a commit: ${commit}`);
  return { id, version: version ?? null, commit: commit ?? null };
}

// Steps on the landing page are trusted HTML; reviewers get them as plain text.
export function htmlToText(html) {
  const entities = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&nbsp;': ' ' };
  return String(html)
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&(?:amp|lt|gt|quot|#39|nbsp);/g, (entity) => entities[entity]);
}

// The submission for one script, in Markdown: what to paste into the form, then the changes since the
// approved version. `changes` is a list of `<hash> <subject>` lines, or null when unknown.
export function submissionText({ script, version, approved, commit, changes, siteUrl = SITE_URL, repoUrl = REPO_URL, runUrl = null }) {
  const scriptUrl = new URL(script.path, siteUrl).href;
  const file = `${script.id}-${version}.js`;
  const lines = [
    approvalMarker(script.id, version, commit),
    `# ${script.name} ${version}`,
    '',
    '## Submission',
    '',
    `- **Name:** ${script.name}`,
    `- **Version:** ${version}`,
    `- **Script URL:** ${scriptUrl}`,
    `- **Quickbar code:** \`${quickbarCode(scriptUrl)}\``,
    `- **Source code:** ${repoUrl}/tree/${commit}/src/scripts/${script.id} (the built file is \`${file}\`${runUrl ? ` in the [workflow run](${runUrl})'s \`script-approval\` artifact` : ''})`,
    '',
    `**Description:** ${script.summary}`,
    '',
    `**Where it runs:** ${script.where}`,
    '',
    `**What it does:** ${script.effect}`,
    '',
    `**Changes game state:** ${script.risk === 'changes' ? 'Yes, one action per user click.' : 'No.'}`,
    '',
    '**How to use:**',
    '',
    ...script.steps.map((step, index) => `${index + 1}. ${htmlToText(step)}`),
    '',
    '## Changes since the approved version',
    '',
    approved ? `Last approved: ${approved.version}${approved.date ? ` on ${approved.date}` : ''}${approved.commit ? ` (${approved.commit.slice(0, 7)})` : ''}.` : 'Not approved yet.',
    '',
    ...(!approved ? [] : changes === null ? ['The commits since then are unknown (no commit recorded for the approved version).'] : changes.length ? changes.map((change) => `- ${change}`) : ['No commits touch its sources.']),
    ...(approved ? [''] : []),
    '## Steps',
    '',
    `- [ ] Download \`${file}\`${runUrl ? ` from the [workflow run](${runUrl})` : ''} and check its first line reads \`// Version: ${version}\`.`,
    '- [ ] Submit it in-game as described in APPROVAL.md.',
    '- [ ] When it is approved, add the `approved` label to this issue: a pull request then records the approval in `approvals.json`.',
  ];
  return `${lines.join('\n')}\n`;
}

const run = promisify(execFile);
async function git(root, ...args) {
  return (await run('git', args, { cwd: root })).stdout.trim();
}

// `<hash> <subject>` of each commit since `commit` that touched any of `inputs`, newest first; null if unknown.
export async function changesSince(root, commit, inputs) {
  if (!commit) return null;
  try {
    const log = await git(root, 'log', '--format=%h %s', `${commit}..HEAD`, '--', ...inputs);
    return log ? log.split('\n') : [];
  } catch {
    return null;
  }
}

// Builds the scripts and writes, for each pending one, `<id>/<id>-<version>.js` and `<id>/submission.md`,
// plus `pending.json` (for the workflow) and `summary.md`. Returns the pending list.
export async function prepareSubmissions(root, { outputDirectory = OUTPUT_DIRECTORY, scripts = SCRIPTS, repoUrl = REPO_URL, runUrl = null } = {}) {
  const output = resolve(root, outputDirectory);
  await rm(output, { recursive: true, force: true });
  const built = join(output, '.build');
  await buildProject({ outputDirectory: built, logLevel: 'warning' });
  const commit = await git(root, 'rev-parse', 'HEAD');
  const pending = pendingScripts(scripts, await readVersions(root), await readApprovals(root));
  const list = [];
  for (const { script, version, approved } of pending) {
    const directory = join(output, script.id);
    await mkdir(directory, { recursive: true });
    const file = `${script.id}-${version}.js`;
    await copyFile(join(built, 'scripts', script.id, `${script.id}.js`), join(directory, file));
    const changes = await changesSince(root, approved?.commit, await bundleInputs(root, SCRIPT_ENTRIES[script.id]));
    await writeFile(join(directory, 'submission.md'), submissionText({ script, version, approved, commit, changes, repoUrl, runUrl }));
    list.push({ id: script.id, name: script.name, version, approvedVersion: approved?.version ?? null, commit, file: `${script.id}/${file}`, submission: `${script.id}/submission.md` });
  }
  await rm(built, { recursive: true, force: true });
  await writeFile(join(output, 'pending.json'), `${JSON.stringify(list, null, 2)}\n`);
  const summary = list.length
    ? ['# Scripts awaiting approval', '', '| Script | Version | Approved |', '| --- | --- | --- |', ...list.map((item) => `| ${item.name} | ${item.version} | ${item.approvedVersion ?? 'never'} |`)]
    : ['# Scripts awaiting approval', '', 'None: every script\'s current version is approved.'];
  await writeFile(join(output, 'summary.md'), `${summary.join('\n')}\n`);
  return list;
}

// Records each ref (`<id>[@<version>[@<commit>]]`) as approved. The version defaults to the current one,
// the commit to HEAD.
export async function markApproved(root, refs, { scripts = SCRIPTS, today = new Date().toISOString().slice(0, 10) } = {}) {
  const ids = scripts.map((script) => script.id);
  const versions = await readVersions(root);
  const approvals = await readApprovals(root);
  const marked = [];
  for (const ref of refs) {
    const { id, version, commit } = parseApprovalRef(ref, ids);
    const record = { version: version ?? versions[`scripts/${id}`]?.version, commit: commit ?? (await git(root, 'rev-parse', 'HEAD')), date: today };
    if (!record.version) throw new Error(`${id} has no version in versions.json.`);
    approvals[id] = record;
    marked.push({ id, ...record });
  }
  await writeApprovals(root, approvals);
  return marked;
}

async function main() {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const args = process.argv.slice(2);
  if (args[0] === '--mark') {
    const refs = (args[1] ?? '').split(',').filter(Boolean);
    if (!refs.length || args.length > 2) throw new Error('Usage: node scripts/approval.mjs --mark <id>[@<version>[@<commit>]][,...]');
    for (const { id, version, commit } of await markApproved(root, refs)) console.log(`${id}: ${version} approved (${commit.slice(0, 7)})`);
    return;
  }
  if (args.length) throw new Error(`Unknown option: ${args.join(' ')}`);
  const env = process.env;
  const repoUrl = env.GITHUB_REPOSITORY ? `${env.GITHUB_SERVER_URL}/${env.GITHUB_REPOSITORY}` : REPO_URL;
  const runUrl = env.GITHUB_RUN_ID ? `${repoUrl}/actions/runs/${env.GITHUB_RUN_ID}` : null;
  const list = await prepareSubmissions(root, { repoUrl, runUrl });
  if (!list.length) console.log('Every script\'s current version is approved.');
  for (const item of list) console.log(`${item.name} ${item.version} (approved: ${item.approvedVersion ?? 'never'}): ${OUTPUT_DIRECTORY}/${item.submission}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}
