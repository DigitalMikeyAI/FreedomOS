/**
 * Tests for planner calendar helpers (months, seasons, frost, frozen ground).
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  FROST, frostStatus, inWindow, isGroundFrozen, MONTHS, MONTHS_LONG, seasonOf, wrapMonth,
} from '../src/plan/calendar.js';

test('there are twelve short and long month names', () => {
  assert.equal(MONTHS.length, 12);
  assert.equal(MONTHS_LONG.length, 12);
  assert.equal(MONTHS_LONG[0], 'January');
});

test('wrapMonth wraps any whole number onto 0..11', () => {
  assert.equal(wrapMonth(-1), 11);
  assert.equal(wrapMonth(12), 0);
  assert.equal(wrapMonth(25), 1);
  assert.equal(wrapMonth(5), 5);
});

test('inWindow handles normal windows and windows that wrap past December', () => {
  assert.ok(inWindow(4, 3, 6));
  assert.ok(!inWindow(7, 3, 6));
  assert.ok(inWindow(11, 10, 1)); // Nov..Feb
  assert.ok(inWindow(0, 10, 1));
  assert.ok(!inWindow(5, 10, 1));
});

test('seasonOf follows northern-hemisphere seasons', () => {
  assert.deepEqual(
    [0, 2, 5, 8, 11].map(seasonOf),
    ['winter', 'spring', 'summer', 'fall', 'winter'],
  );
});

test('ground freezes longer in colder zones and never in zone 8 and warmer', () => {
  assert.ok(isGroundFrozen(5, 2) && isGroundFrozen(5, 11));
  assert.ok(!isGroundFrozen(5, 3));
  assert.ok(isGroundFrozen(7, 1) && !isGroundFrozen(7, 2));
  for (const zone of [8, 9, 10]) {
    for (let m = 0; m < 12; m += 1) assert.ok(!isGroundFrozen(zone, m), `zone ${zone} month ${m}`);
  }
});

test('every zone has its last spring frost before its first fall frost', () => {
  for (const [zone, [last, first]] of Object.entries(FROST)) {
    assert.ok(last < first, `zone ${zone}`);
  }
});

test('frostStatus marks frozen, frost-possible and frost-free months', () => {
  // Zone 6: last frost April (3), first frost October (9).
  assert.equal(frostStatus(6, 0), 'frozen');
  assert.equal(frostStatus(6, 3), 'risk');
  assert.equal(frostStatus(6, 4), 'free');
  assert.equal(frostStatus(6, 8), 'free');
  assert.equal(frostStatus(6, 9), 'risk');
});
