/**
 * Tests for the planner questionnaire: choices, defaults and step checks.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  checkStep, HOURS_CAPACITY, labelFor, normalizeAnswers, OPTIONS, SAMPLE_ANSWERS, STEPS,
} from '../src/plan/questions.js';

test('every pick-one and pick-any question has answer choices with unique values', () => {
  for (const step of STEPS) {
    for (const q of step.questions) {
      const choices = q.type === 'select' ? q.choices : OPTIONS[q.id];
      assert.ok(Array.isArray(choices) && choices.length > 0, q.id);
      const values = choices.map(([value]) => value);
      assert.equal(new Set(values).size, values.length, `${q.id} has duplicate values`);
    }
  }
});

test('every hours choice has a monthly capacity', () => {
  for (const [value] of OPTIONS.hours) assert.ok(HOURS_CAPACITY[value] > 0, value);
});

test('labelFor shows the label a person picked, or the raw value if unknown', () => {
  assert.equal(labelFor('tenure', 'rent'), 'I rent it');
  assert.equal(labelFor('tenure', 'mystery'), 'mystery');
});

test('empty answers get safe defaults and an assumed zone 6', () => {
  const a = normalizeAnswers({}, { today: new Date(2026, 4, 10) });
  assert.equal(a.zone, 6);
  assert.equal(a.assumedZone, true);
  assert.equal(a.hours, '3-6');
  assert.equal(a.startMonth, 4); // May, from `today`
  assert.equal(a.tenure, 'own');
  assert.deepEqual(a.goals, []);
});

test('missing or broken saved answers do not crash', () => {
  assert.equal(normalizeAnswers(null).zone, 6);
  const a = normalizeAnswers({ goals: 'veg', water: 7, hours: 'lots', startMonth: 13 });
  assert.deepEqual(a.goals, []);
  assert.deepEqual(a.water, []);
  assert.equal(a.hours, '3-6');
  assert.equal(a.startMonth, 1);
});

test('a zone saved as text is understood and not marked assumed', () => {
  const a = normalizeAnswers({ zone: '7' });
  assert.equal(a.zone, 7);
  assert.equal(a.assumedZone, false);
  assert.equal(normalizeAnswers({ zone: 2 }).assumedZone, true); // outside the table
});

test('checkStep lists required answers that are missing', () => {
  assert.deepEqual(checkStep(0, {}).missing, ['How much land?', 'Your situation']);
  assert.deepEqual(checkStep(0, { acres: '1-3', tenure: 'own' }).missing, []);
  assert.deepEqual(checkStep(2, { goals: [] }).missing, ['What do you want from the land?']);
});

test('checkStep flags more than three goals', () => {
  const four = { goals: ['veg', 'trees', 'chickens', 'skills'] };
  assert.deepEqual(checkStep(2, four).tooMany, ['What do you want from the land?']);
  assert.deepEqual(checkStep(2, { goals: ['veg', 'trees', 'chickens'] }).tooMany, []);
});

test('checkStep refuses a step that does not exist', () => {
  assert.throws(() => checkStep(9, {}), RangeError);
});

test('the sample answers pass every questionnaire step', () => {
  STEPS.forEach((_, i) => {
    const result = checkStep(i, SAMPLE_ANSWERS);
    assert.deepEqual(result, { missing: [], tooMany: [] }, `step ${i}`);
  });
});
