/**
 * Tests for the future account/property contract enums. These assert the
 * documented vocabulary exists and is frozen; no behavior is implemented.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { WORKSPACE_ROLES, DATA_SENSITIVITY } from '../src/accounts/contracts.js';

test('workspace roles vocabulary is as documented and frozen', () => {
  assert.deepEqual(WORKSPACE_ROLES, ['owner', 'member', 'worker']);
  assert.ok(Object.isFrozen(WORKSPACE_ROLES));
});

test('data sensitivity levels include private-financial and are frozen', () => {
  assert.deepEqual(DATA_SENSITIVITY, ['shared', 'restricted', 'private-financial']);
  assert.ok(Object.isFrozen(DATA_SENSITIVITY));
  assert.ok(DATA_SENSITIVITY.includes('private-financial'));
});

test('contracts module exposes only documentation-level enums (no auth logic)', async () => {
  const mod = await import('../src/accounts/contracts.js');
  // Only the two enums are exported; nothing executable/stateful.
  assert.deepEqual(Object.keys(mod).sort(), ['DATA_SENSITIVITY', 'WORKSPACE_ROLES']);
});
