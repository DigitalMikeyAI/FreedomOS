/**
 * Tests for saving a plan on the person's device. Saved data is untrusted:
 * broken or odd values must be dropped, never crash the planner.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  NOTE_MAX_LENGTH,
  STORAGE_KEY,
  cleanAnswers,
  emptyStore,
  loadStore,
  parseStore,
  saveStore,
} from '../src/plan/storage.js';
import { SAMPLE_ANSWERS } from '../src/plan/questions.js';

const memoryStorage = () => {
  const map = new Map();
  return { getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)), map };
};

test('missing, broken or wrong-shaped saved text gives an empty store', () => {
  for (const text of [null, '', 'not json', '[]', '42', 'null', '"text"']) {
    assert.deepEqual(parseStore(text), emptyStore(), String(text));
  }
});

test('cleanAnswers keeps the sample answers', () => {
  const clean = cleanAnswers({ ...SAMPLE_ANSWERS, startMonth: 2 });
  assert.equal(clean.zone, '6');
  assert.equal(clean.acres, '1-3');
  assert.deepEqual(clean.goals, ['veg', 'chickens']);
  assert.equal(clean.startMonth, 2);
});

test('cleanAnswers drops unknown values, extra fields and too many goals', () => {
  const clean = cleanAnswers({
    zone: '99', acres: 'huge', tenure: 'own', hours: '<b>', water: ['well', 'ocean', 'well'],
    goals: ['veg', 'trees', 'chickens', 'income'], startMonth: 14, evil: '<script>',
  });
  assert.equal(clean.zone, '');
  assert.equal(clean.acres, undefined);
  assert.equal(clean.hours, undefined);
  assert.equal(clean.tenure, 'own');
  assert.deepEqual(clean.water, ['well']);
  assert.deepEqual(clean.goals, ['veg', 'trees', 'chickens']);
  assert.equal(clean.startMonth, undefined);
  assert.equal(clean.evil, undefined);
  assert.equal(cleanAnswers('nope'), null);
  assert.equal(cleanAnswers(['a']), null);
});

test('done and notes keep only plain task ids and the right types', () => {
  const text = JSON.stringify({
    answers: SAMPLE_ANSWERS,
    done: { 'soil-feel': true, 'care-3': true, '811': true, bed: 'yes', 'Bad Id': true, __proto__x: true },
    notes: { bed: 'Built it!', 'soil-feel': '   ', coop: 7, long: 'x'.repeat(NOTE_MAX_LENGTH + 50) },
  });
  const store = parseStore(text);
  assert.deepEqual(Object.keys(store.done).sort(), ['811', 'care-3', 'soil-feel']);
  assert.deepEqual(Object.keys(store.notes).sort(), ['bed', 'long']);
  assert.equal(store.notes.long.length, NOTE_MAX_LENGTH);
});

test('a saved "__proto__" key cannot change the store object', () => {
  const store = parseStore('{"done":{"__proto__":{"polluted":true}},"notes":{"__proto__":"x"}}');
  assert.equal(Object.getPrototypeOf(store.done), Object.prototype);
  assert.equal({}.polluted, undefined);
  assert.deepEqual(store.done, {});
});

test('save then load gives the same plan back', () => {
  const storage = memoryStorage();
  const store = { answers: { ...SAMPLE_ANSWERS, startMonth: 3 }, done: { bed: true }, notes: { bed: 'Done in April' } };
  assert.equal(saveStore(storage, store), true);
  assert.ok(storage.map.has(STORAGE_KEY));
  const back = loadStore(storage);
  assert.deepEqual(back.done, { bed: true });
  assert.deepEqual(back.notes, { bed: 'Done in April' });
  assert.equal(back.answers.startMonth, 3);
});

test('blocked or full storage never crashes the planner', () => {
  const broken = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('full'); } };
  assert.deepEqual(loadStore(broken), emptyStore());
  assert.deepEqual(loadStore(null), emptyStore());
  assert.equal(saveStore(broken, emptyStore()), false);
  assert.equal(saveStore(null, emptyStore()), false);
});

test('migration: a plan saved before the start-year question still loads', () => {
  // Exactly the shape saved before the season tracker existed.
  const old = JSON.stringify({ answers: { ...SAMPLE_ANSWERS, startMonth: 3 }, done: { bed: true }, notes: {} });
  const back = parseStore(old);
  assert.equal(back.answers.startMonth, 3);
  assert.equal('startYear' in back.answers, false); // filled in later by normalizeAnswers
  assert.deepEqual(back.done, { bed: true });
});

test('cleanAnswers keeps a good start year and drops bad ones', () => {
  assert.equal(cleanAnswers({ startYear: 2026 }).startYear, 2026);
  assert.equal(cleanAnswers({ startYear: '2026' }).startYear, 2026); // text from a form field
  for (const bad of [1999, 2101, 2026.5, 'soon', '', null, true, [2026], { y: 2026 }]) {
    assert.equal(cleanAnswers({ startYear: bad }).startYear, undefined, JSON.stringify(bad));
  }
});

test('save then load keeps the start year', () => {
  const storage = memoryStorage();
  saveStore(storage, { answers: { ...SAMPLE_ANSWERS, startMonth: 2, startYear: 2027 }, done: {}, notes: {} });
  assert.equal(loadStore(storage).answers.startYear, 2027);
});
