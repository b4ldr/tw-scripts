// Serves a folder (default _site) at http://127.0.0.1:8000 for trying the mock pages. Local use only: it binds to
// 127.0.0.1 and tells the browser not to cache, so a reload always shows the latest build.
// Usage: node scripts/serve.mjs [folder] [port]
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
};

// The file a URL path names inside root (index.html for a folder), or null for a path outside root.
export function resolvePath(root, urlPath) {
  let path;
  try {
    path = decodeURIComponent(new URL(urlPath, 'http://localhost').pathname);
  } catch {
    return null;
  }
  const file = resolve(root, `.${path}`);
  return file === root || file.startsWith(root + sep) ? file : null;
}

export function createStaticServer(folder) {
  const root = resolve(folder);
  return createServer(async (request, response) => {
    const send = (status, body, type = 'text/plain; charset=utf-8') => {
      response.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store' });
      response.end(body);
    };
    if (request.method !== 'GET' && request.method !== 'HEAD') return send(405, 'Method not allowed');
    let file = resolvePath(root, request.url);
    if (!file) return send(404, 'Not found');
    try {
      if ((await stat(file)).isDirectory()) {
        if (!request.url.split('?')[0].endsWith('/')) {
          response.writeHead(301, { Location: `${request.url.split('?')[0]}/`, 'Cache-Control': 'no-store' });
          return response.end();
        }
        file = join(file, 'index.html');
      }
      const body = await readFile(file);
      send(200, request.method === 'HEAD' ? undefined : body, TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream');
    } catch {
      send(404, 'Not found');
    }
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const folder = process.argv[2] ?? '_site';
  const port = Number(process.argv[3] ?? 8000);
  createStaticServer(folder).listen(port, '127.0.0.1', () => console.log(`Serving ${resolve(folder)} at http://127.0.0.1:${port}/`));
}
