/** Security and public-asset tests for the local development server. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';

import { createDevServer, HOST, resolvePublicFile } from '../tools/serve.js';

function get(port, path, method = 'GET') {
  return new Promise((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port, path, method }, (res) => {
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => {
        resolve({
          status: res.statusCode,
          headers: res.headers,
          body: Buffer.concat(chunks).toString('utf8'),
        });
      });
    });
    req.on('error', reject);
    req.end();
  });
}

test('development server defaults to the IPv4 loopback interface', () => {
  assert.equal(HOST, '127.0.0.1');
});

test('public path resolver permits only the entry point and src assets', () => {
  assert.ok(resolvePublicFile('/'));
  assert.ok(resolvePublicFile('/index.html'));
  assert.ok(resolvePublicFile('/src/main.js'));
  assert.ok(resolvePublicFile('/src/ui/styles.css'));
  for (const path of [
    '/.git/HEAD',
    '/.git/config',
    '/test/app.test.js',
    '/tools/serve.js',
    '/package.json',
    '/docs/contracts.md',
    '/src/.hidden/file.js',
    '/src/private.test.js',
    '/src/tests/helper.js',
    '/../package.json',
    '/%2e%2e/package.json',
    '/%252e%252e%252fpackage.json',
    '/src/%2e%2e/%2e%2e/.git/HEAD',
    '/src%5c..%5c.git%5cconfig',
    '/src/main.js%00.css',
  ]) {
    assert.equal(resolvePublicFile(path), null, path);
  }
});

test('development server blocks private paths and keeps public assets available', async (t) => {
  const server = createDevServer();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const { port, address } = server.address();
  assert.equal(address, '127.0.0.1');

  const publicCases = [
    ['/', 'text/html', '<!doctype html>'],
    ['/index.html', 'text/html', '<main id="app-content"'],
    ['/src/main.js', 'text/javascript', "import { createApp }"],
    ['/src/ui/styles.css', 'text/css', '.skip-link'],
  ];
  for (const [path, contentType, expectedText] of publicCases) {
    const response = await get(port, path);
    assert.equal(response.status, 200, path);
    assert.match(response.headers['content-type'], new RegExp(contentType), path);
    assert.ok(response.body.includes(expectedText), path);
  }

  for (const path of [
    '/.git/HEAD',
    '/.git/config',
    '/test/app.test.js',
    '/package.json',
    '/%2e%2e/package.json',
    '/%252e%252e%252f.git%252fHEAD',
    '/src/%2e%2e/%2e%2e/.git/config',
  ]) {
    const response = await get(port, path);
    assert.ok(response.status === 403 || response.status === 404, path);
    assert.ok(!response.body.includes('repositoryformatversion'), path);
    assert.ok(!response.body.includes('Initial commit'), path);
  }

  const missing = await get(port, '/src/does-not-exist.js');
  assert.equal(missing.status, 404);
  const post = await get(port, '/', 'POST');
  assert.equal(post.status, 405);
  const head = await get(port, '/src/main.js', 'HEAD');
  assert.equal(head.status, 200);
  assert.equal(head.body, '');
});