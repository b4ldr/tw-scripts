import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createStaticServer, resolvePath } from '../scripts/serve.mjs';

test('keeps paths inside the served folder', () => {
  assert.equal(resolvePath('/site', '/test-site/a.html?screen=report'), '/site/test-site/a.html');
  assert.equal(resolvePath('/site', '/'), '/site');
  assert.equal(resolvePath('/site', '/../secret.txt'), '/site/secret.txt', 'the URL parser drops leading ..');
  assert.equal(resolvePath('/site', '/%2e%2e/secret.txt'), '/site/secret.txt', 'and encoded dots');
  assert.equal(resolvePath('/site', '/a%2F..%2F..%2Fsecret.txt'), null, 'an encoded slash that leaves the folder is refused');
  assert.equal(resolvePath('/site', '/%E0%A4%A'), null, 'a broken escape is refused');
});

test('serves files with their type, index.html for a folder, and tells the browser not to cache', async (context) => {
  const folder = await mkdtemp(join(tmpdir(), 'tw-scripts-serve-'));
  await mkdir(join(folder, 'test-site'));
  await writeFile(join(folder, 'index.html'), '<p>home</p>');
  await writeFile(join(folder, 'test-site', 'mock.mjs'), 'export const a = 1;');
  const server = createStaticServer(folder);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  context.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await rm(folder, { recursive: true, force: true });
  });
  const base = `http://127.0.0.1:${server.address().port}`;

  const home = await fetch(`${base}/`);
  assert.equal(await home.text(), '<p>home</p>');
  assert.match(home.headers.get('content-type'), /text\/html/);
  assert.equal(home.headers.get('cache-control'), 'no-store');

  const module = await fetch(`${base}/test-site/mock.mjs?v=1`);
  assert.match(module.headers.get('content-type'), /text\/javascript/, 'modules need a JavaScript type to load');
  assert.equal(module.headers.get('cache-control'), 'no-store');

  const folderWithoutSlash = await fetch(`${base}/test-site`, { redirect: 'manual' });
  assert.equal(folderWithoutSlash.status, 301);
  assert.equal(folderWithoutSlash.headers.get('location'), '/test-site/');

  assert.equal((await fetch(`${base}/missing.html`)).status, 404);
  assert.equal((await fetch(`${base}/`, { method: 'POST' })).status, 405);
});
