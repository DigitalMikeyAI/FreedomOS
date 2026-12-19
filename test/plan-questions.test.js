/**
 * Tests for the planner questionnaire: choices, defaults and step checks.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  checkStep, guessStartYear, HOURS_CAPACITY, isPlanYear, labelFor, normalizeAnswers, OPTIONS, SAMPLE_ANSWERS, STEPS,
  yearChoices,
} from '../src/plan/questions.js';

test('every pick-one and pick-any question has answer choices with unique values', () => {
  for (const step of STEPS) {
    for (const q of step.questions) {
      // The year question's choices come from today's date (yearChoices).
      const choices = q.yearChoices ? yearChoices(new Date(2026, 11, 19)) : q.type === 'select' ? q.choices : OPTIONS[q.id];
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

test('a saved start year is kept; a missing one stays empty for the tracker to guess', () => {
  assert.equal(normalizeAnswers({ startMonth: 2, startYear: 2025 }).startYear, 2025);
  assert.equal(normalizeAnswers({ startMonth: 2 }).startYear, null);
});

test('migration: an old plan with no start year gets the most recent year its month arrived', () => {
  // March start, today December 2026: March 2026 has already come.
  assert.equal(guessStartYear(2, new Date(2026, 11, 19)), 2026);
  // December start, today March 2027: the last December was 2026.
  assert.equal(guessStartYear(11, new Date(2027, 2, 1)), 2026);
  // Starting this very month counts as this year.
  assert.equal(guessStartYear(11, new Date(2026, 11, 1)), 2026);
});

test('broken start years are not trusted', () => {
  const today = new Date(2026, 11, 19);
  for (const startYear of ['2026', 2026.5, 1999, 2101, NaN, null, -1]) {
    assert.equal(normalizeAnswers({ startMonth: 0, startYear }, { today }).startYear, null, String(startYear));
  }
  assert.equal(isPlanYear(2000), true);
  assert.equal(isPlanYear(2100), true);
});

test('normalizing twice keeps the "assumed zone" mark', () => {
  const once = normalizeAnswers({}, { today: new Date(2026, 11, 19) });
  const twice = normalizeAnswers(once, { today: new Date(2030, 0, 1) });
  assert.equal(twice.assumedZone, true);
  assert.equal(twice.zone, 6);
  assert.equal(twice.startMonth, 11);
});

test('the starting-year question offers last, this and next year, plus a saved older year', () => {
  const today = new Date(2026, 11, 19);
  assert.deepEqual(yearChoices(today).map(([v]) => v), ['2025', '2026', '2027']);
  assert.deepEqual(yearChoices(today, 2022).map(([v]) => v), ['2022', '2025', '2026', '2027']);
  assert.deepEqual(yearChoices(today, 'evil').map(([v]) => v), ['2025', '2026', '2027']);
  const q = STEPS.flatMap((s) => s.questions).find((x) => x.id === 'startYear');
  assert.equal(q.type, 'select');
  assert.ok(!q.required);
});
