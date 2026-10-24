/**
 * FreedomOS - Minimal static file server for local development only.
 *
 * The server exposes only the application entry point and public assets under
 * /src. Repository metadata, tests, tools, documentation, hidden paths, and
 * other private files are intentionally outside the public allowlist.
 */

import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
export const HOST = process.env.HOST || '127.0.0.1';
export const PORT = Number(process.env.PORT) || 4173;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

const PUBLIC_EXTENSIONS = new Set(Object.keys(MIME).filter((extension) => extension !== '.html'));

function decodePath(rawPath) {
  let decoded = rawPath;
  for (let i = 0; i < 4; i += 1) {
    const next = decodeURIComponent(decoded);
    if (next === decoded) return decoded;
    decoded = next;
  }
  return decoded;
}

/** Resolve an allowed request path to a contained public file. */
export function resolvePublicFile(requestUrl) {
  if (typeof requestUrl !== 'string') return null;
  const queryIndex = requestUrl.indexOf('?');
  const rawPath = queryIndex === -1 ? requestUrl : requestUrl.slice(0, queryIndex);

  let pathname;
  try {
    pathname = decodePath(rawPath || '/');
  } catch {
    return null;
  }

  if (pathname === '/') pathname = '/index.html';
  if (
    !pathname.startsWith('/') ||
    pathname.includes('\\') ||
    pathname.includes('\0') ||
    pathname.includes('//')
  ) {
    return null;
  }

  const segments = pathname.slice(1).split('/');
  const fileName = segments.at(-1).toLowerCase();
  if (
    segments.some(
      (segment) =>
        segment === '' ||
        segment === '.' ||
        segment === '..' ||
        segment.startsWith('.') ||
        segment.toLowerCase() === 'test' ||
        segment.toLowerCase() === 'tests',
    ) ||
    /(?:^|\.)(?:test|spec)\.[^.]+$/i.test(fileName)
  ) {
    return null;
  }

  const isEntryPoint = pathname === '/index.html';
  const isPublicAsset =
    segments[0] === 'src' &&
    segments.length > 1 &&
    PUBLIC_EXTENSIONS.has(extname(pathname).toLowerCase());
  if (!isEntryPoint && !isPublicAsset) return null;

  const filePath = resolve(ROOT, ...segments);
  if (filePath !== ROOT && !filePath.startsWith(ROOT + sep)) return null;
  return filePath;
}

function sendText(res, status, message) {
  res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' }).end(message);
}

export function createDevServer() {
  return createServer(async (req, res) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.setHeader('Allow', 'GET, HEAD');
      sendText(res, 405, 'Method Not Allowed');
      return;
    }

    const filePath = resolvePublicFile(req.url);
    if (!filePath) {
      sendText(res, 403, 'Forbidden');
      return;
    }

    try {
      const info = await stat(filePath);
      if (!info.isFile()) {
        sendText(res, 404, '404 Not Found');
        return;
      }
      const body = await readFile(filePath);
      const headers = { 'Content-Type': MIME[extname(filePath).toLowerCase()] };
      res.writeHead(200, headers).end(req.method === 'HEAD' ? undefined : body);
    } catch {
      sendText(res, 404, '404 Not Found');
    }
  });
}

export function startDevServer({ host = HOST, port = PORT } = {}) {
  const server = createDevServer();
  server.listen(port, host, () => {
    // eslint-disable-next-line no-console
    console.log(`FreedomOS dev server running at http://${host}:${port}/`);
  });
  return server;
}

const isDirectRun = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isDirectRun) startDevServer();
