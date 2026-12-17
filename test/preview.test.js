import test from 'node:test';
import assert from 'node:assert/strict';

import { isLoopbackOrigin, PreviewSession } from '../src/library/preview.js';

test('loopback detection accepts only explicit HTTP(S) loopback hosts', () => {
  for (const origin of ['http://localhost:4173', 'https://127.0.0.1', 'http://[::1]:8080']) {
    assert.equal(isLoopbackOrigin(origin), true, origin);
  }
  for (const origin of ['https://example.test', 'http://localhost.example.test', 'http://127.0.0.2', 'file:///C:/index.html', 'not an origin']) {
    assert.equal(isLoopbackOrigin(origin), false, origin);
  }
});

test('preview session is in-memory, inactive by default, and requires activation', () => {
  const session = new PreviewSession('http://localhost:4173');
  assert.equal(session.active, false);
  assert.equal(session.activate(), true);
  assert.equal(session.active, true);
  session.exit();
  assert.equal(session.active, false);
});