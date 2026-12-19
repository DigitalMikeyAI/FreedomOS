/**
 * Tests for the season tracker rules (src/plan/tracker.js): where today falls
 * in the plan, what one month shows, and which earlier tasks are carried.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  PLAN_MONTHS, clampIndex, monthBadges, monthView, planPosition, yearOfIndex,
} from '../src/plan/tracker.js';
import { buildPlan } from '../src/plan/schedule.js';
import { SAMPLE_ANSWERS, normalizeAnswers } from '../src/plan/questions.js';

/** Sam's plan, starting March 2027 (zone 6). */
const samPlan = () => buildPlan({ ...SAMPLE_ANSWERS, startMonth: 2, startYear: 2027 });
const ids = (list) => list.map((x) => (x.task ?? x).id);

test('planPosition: during the plan year', () => {
  const a = normalizeAnswers({ startMonth: 2, startYear: 2027 });
  const pos = planPosition(a, new Date(2027, 5, 15)); // June 2027
  assert.deepEqual(pos, { index: 3, shownIndex: 3, phase: 'during', startYear: 2027, assumedYear: false });
});

test('planPosition: counts across New Year', () => {
  const a = normalizeAnswers({ startMonth: 10, startYear: 2026 }); // November 2026
  assert.equal(planPosition(a, new Date(2027, 1, 3)).index, 3); // February 2027
  assert.equal(planPosition(a, new Date(2026, 10, 30)).index, 0); // the start month itself
});

test('planPosition: before the plan starts, open on the first month', () => {
  const a = normalizeAnswers({ startMonth: 2, startYear: 2027 });
  const pos = planPosition(a, new Date(2026, 11, 19));
  assert.equal(pos.phase, 'before');
  assert.equal(pos.index, -3);
  assert.equal(pos.shownIndex, 0);
});

test('planPosition: after year one, open on the last month', () => {
  const a = normalizeAnswers({ startMonth: 2, startYear: 2025 });
  const pos = planPosition(a, new Date(2026, 11, 19));
  assert.equal(pos.phase, 'after');
  assert.equal(pos.index, 21);
  assert.equal(pos.shownIndex, 11);
  // Exactly 12 months on is already "after".
  assert.equal(planPosition(a, new Date(2026, 2, 1)).phase, 'after');
  assert.equal(planPosition(a, new Date(2026, 1, 28)).phase, 'during');
});

test('planPosition: an old save with no year uses the migration guess and says so', () => {
  const a = normalizeAnswers({ startMonth: 11 }); // saved before the year question
  const pos = planPosition(a, new Date(2027, 2, 1)); // March 2027
  assert.equal(pos.startYear, 2026);
  assert.equal(pos.assumedYear, true);
  assert.equal(pos.index, 3);
  assert.equal(pos.phase, 'during');
});

test('clampIndex keeps indexes inside the plan year', () => {
  assert.equal(PLAN_MONTHS, 12);
  for (const [input, out] of [[-1, 0], [0, 0], [5, 5], [11, 11], [12, 11], [99, 11], [1.5, 0], [NaN, 0], ['3', 0]]) {
    assert.equal(clampIndex(input), out, String(input));
  }
});

test('yearOfIndex gives the calendar year of a plan month', () => {
  assert.equal(yearOfIndex(10, 2026, 0), 2026); // November 2026
  assert.equal(yearOfIndex(10, 2026, 1), 2026); // December 2026
  assert.equal(yearOfIndex(10, 2026, 2), 2027); // January 2027
  assert.equal(yearOfIndex(0, 2027, 11), 2027); // December 2027
});

test('monthView shows the month, its season, frost and tasks', () => {
  const plan = samPlan();
  const view = monthView(plan, 0, {});
  assert.equal(view.month, 2); // March
  assert.equal(view.season, 'spring');
  assert.equal(view.frost, 'risk'); // zone 6, March
  assert.deepEqual(ids(view.tasks), ids(plan.months[0].tasks));
  assert.deepEqual(view.carried, []); // nothing came before month 0
  assert.equal(monthView(plan, 99).index, 11);
});

test('monthBadges match the frost months', () => {
  assert.deepEqual(monthBadges(6, 0, 3, 9), ['Ground frozen']);
  assert.deepEqual(monthBadges(6, 3, 3, 9), ['Last spring frost about now']);
  assert.deepEqual(monthBadges(6, 9, 3, 9), ['First fall frost about now']);
  assert.deepEqual(monthBadges(9, 6, 1, 11), []);
});

test('carried tasks: unticked tasks from earlier months, oldest first', () => {
  const plan = samPlan();
  const view = monthView(plan, 2, {});
  const expected = [...plan.months[0].tasks, ...plan.months[1].tasks].map((t) => t.id);
  assert.deepEqual(ids(view.carried), expected);
  assert.equal(view.carried[0].fromIndex, 0);
  assert.equal(view.carried[0].fromMonth, 2); // March
  // Tasks of the month being viewed are never carried into it.
  for (const t of plan.months[2].tasks) assert.ok(!ids(view.carried).includes(t.id));
});

test('carried tasks: ticked tasks are dropped', () => {
  const plan = samPlan();
  const first = plan.months[0].tasks.map((t) => t.id);
  const done = Object.fromEntries(first.map((id) => [id, true]));
  const view = monthView(plan, 2, done);
  for (const id of first) assert.ok(!ids(view.carried).includes(id), id);
  assert.ok(view.carried.length > 0);
  // Only the value true counts as ticked.
  assert.equal(monthView(plan, 1, { [first[0]]: 'yes' }).carried[0].task.id, first[0]);
});

test('carried tasks: weekly care is never carried, safety tasks are', () => {
  const plan = samPlan();
  const view = monthView(plan, 11, {});
  assert.ok(view.carried.every(({ task }) => task.kind !== 'care'));
  const allCare = plan.months.slice(0, 11).flatMap((m) => m.tasks).filter((t) => t.kind === 'care');
  assert.ok(allCare.length > 0, 'the sample plan has weekly care to test with');
  assert.ok(view.carried.some(({ task }) => task.kind === 'safety'));
});

test('the tracker never changes the plan', () => {
  const plan = samPlan();
  const before = JSON.stringify(plan);
  monthView(plan, 11, {});
  planPosition(plan.answers, new Date(2027, 8, 1));
  assert.equal(JSON.stringify(plan), before);
});
