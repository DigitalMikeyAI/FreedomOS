/**
 * Tests for the plan rules (rules.js) and the scheduler (schedule.js).
 *
 * The first group checks one rule at a time with hand-picked answers. The
 * second group runs many generated answer sets and checks promises that must
 * hold for every plan (no digging in frozen ground, effort fits the hours,
 * dependencies come first, and so on).
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { buildPlan } from '../src/plan/schedule.js';
import { buildTasks } from '../src/plan/rules.js';
import { normalizeAnswers, OPTIONS, SAMPLE_ANSWERS } from '../src/plan/questions.js';
import { FROST, inWindow, isGroundFrozen } from '../src/plan/calendar.js';
import { LESSONS } from '../src/plan/lessons.js';

/** Sam's answers, starting in January, with any changes on top. */
const plan = (changes = {}) => buildPlan({ ...SAMPLE_ANSWERS, startMonth: 0, ...changes });
const placedTasks = (p) => p.months.flatMap((m) => m.tasks);
const ids = (p) => placedTasks(p).map((t) => t.id);
const monthIndexOf = (p, id) => p.months.findIndex((m) => m.tasks.some((t) => t.id === id));
const taskById = (p, id) => placedTasks(p).find((t) => t.id === id);
const bannerHeadings = (p) => p.banners.map((b) => b.heading);

// ---------- one rule at a time ----------

test('the same answers always give the same plan', () => {
  assert.deepEqual(plan(), plan());
});

test('the start month decides which calendar month comes first', () => {
  const p = plan({ startMonth: 8 });
  assert.deepEqual(p.months.map((m) => m.month), [8, 9, 10, 11, 0, 1, 2, 3, 4, 5, 6, 7]);
});

test('Sam\'s sample plan: observe first, soil before beds, review last', () => {
  const p = plan();
  assert.deepEqual(p.months[0].tasks.map((t) => t.id), ['permaculture', 'observe-sun', 'observe-water', 'base-map']);
  assert.ok(monthIndexOf(p, 'soil-feel') < monthIndexOf(p, 'bed'));
  assert.ok(monthIndexOf(p, 'bed') <= monthIndexOf(p, 'plant-cool'));
  assert.equal(monthIndexOf(p, 'review'), 11);
});

test('renters must get written permission first; owners do not see that task', () => {
  const rent = plan({ tenure: 'rent' });
  assert.equal(taskById(rent, 'landlord').kind, 'safety');
  assert.ok(!ids(plan()).includes('landlord'));
});

test('people still shopping get buying checks and practice, but no building', () => {
  const p = plan({ tenure: 'shopping' });
  const got = ids(p);
  for (const id of ['buying', 'contam', 'practice']) assert.ok(got.includes(id), id);
  for (const id of ['bed', 'base-map', 'soil-lab', 'coop', 'plant-cool']) assert.ok(!got.includes(id), id);
  assert.ok(bannerHeadings(p).includes('You are still shopping.'));
});

for (const flag of ['industrial', 'oldpaint', 'unknown']) {
  test(`contamination sign "${flag}" adds a soil test, a warning and a raised bed with bought soil`, () => {
    const p = plan({ flags: [flag] });
    assert.equal(taskById(p, 'contam').kind, 'safety');
    assert.match(taskById(p, 'bed').title, /purchased soil/);
    assert.ok(bannerHeadings(p).includes('Test before you grow.'));
  });
}

test('an existing bed on possibly contaminated ground waits a month after the test', () => {
  const p = plan({ flags: ['oldpaint'], have: ['bed'] });
  assert.ok(monthIndexOf(p, 'bed') >= monthIndexOf(p, 'contam') + 1);
});

test('no contamination signs means no contamination test', () => {
  assert.ok(!ids(plan({ flags: ['clay'] })).includes('contam'));
});

test('a very small budget gets a no-dig bed', () => {
  assert.match(taskById(plan({ budget: 'tiny' }), 'bed').title, /no-dig/);
});

test('rain as the only water adds catchment and a warning; rain plus city does not', () => {
  const rainOnly = plan({ water: ['rain'] });
  assert.ok(ids(rainOnly).includes('catchment'));
  assert.ok(bannerHeadings(rainOnly).includes('Rain is your only water.'));
  assert.ok(!ids(plan({ water: ['rain', 'city'] })).includes('catchment'));
});

test('well water is tested when it will water food crops', () => {
  assert.equal(taskById(plan(), 'well').kind, 'safety');
  assert.ok(!ids(plan({ goals: ['chickens'] })).includes('well'));
});

test('the utility call comes first in the month of the first digging task', () => {
  const p = plan({ experience: 'some', goals: ['chickens', 'trees'] });
  const digMonths = placedTasks(p).filter((t) => t.digs).map((t) => monthIndexOf(p, t.id));
  const callMonth = monthIndexOf(p, '811');
  assert.equal(callMonth, Math.min(...digMonths));
  assert.equal(p.months[callMonth].tasks[0].id, '811');
  assert.equal(placedTasks(p).filter((t) => t.id === '811').length, 1);
});

test('no digging task means no utility-call task', () => {
  assert.ok(!ids(plan({ goals: ['veg'] })).includes('811'));
});

test('beginners with chickens learn first and get chicks next year', () => {
  const p = plan();
  assert.ok(ids(p).includes('chicken-learn'));
  assert.ok(!ids(p).includes('chicks'));
  assert.ok(p.deferred.some((d) => /first chicks next spring/.test(d.title)));
});

test('experienced keepers with time get chicks after the coop is built', () => {
  const p = plan({ experience: 'some', hours: '7+' });
  assert.ok(monthIndexOf(p, 'coop') !== -1);
  assert.ok(monthIndexOf(p, 'chicks') >= monthIndexOf(p, 'coop'));
});

test('when the chick window is already full, chicks move to year two instead of vanishing', () => {
  // 3-6 hours: June holds the coop plus weekly care, and the window closes.
  const p = plan({ experience: 'some' });
  assert.equal(monthIndexOf(p, 'chicks'), -1);
  assert.ok(p.deferred.some((d) => d.title === 'Bring home your first chicks'));
});

test('warm-season crops go in after the last frost', () => {
  for (const zone of Object.keys(FROST).map(Number)) {
    const p = plan({ zone, goals: ['veg'] });
    const at = monthIndexOf(p, 'plant-warm');
    if (at === -1) continue; // moved to year two
    assert.ok(p.months[at].month > FROST[zone][0], `zone ${zone}`);
  }
});

test('weekly care runs from after the first planting until the first fall frost', () => {
  const p = plan({ goals: ['veg'] });
  const careMonths = p.months.filter((m) => m.tasks.some((t) => t.kind === 'care'));
  assert.ok(careMonths.length > 0);
  assert.ok(careMonths[0].index > monthIndexOf(p, 'plant-cool'));
  assert.equal(careMonths.at(-1).month, p.firstFrost);
});

test('no zone picked means zone 6 with a visible warning', () => {
  const p = plan({ zone: '' });
  assert.equal(p.answers.zone, 6);
  assert.ok(bannerHeadings(p).includes('Zone assumed.'));
});

test('goal tasks appear only for the goals picked', () => {
  const p = plan({ goals: ['emergency', 'income', 'skills'] });
  for (const id of ['emergency', 'selling', 'skill']) assert.ok(ids(p).includes(id), id);
  assert.ok(p.deferred.some((d) => /market stall/.test(d.title)));
  for (const id of ['emergency', 'selling', 'skill']) assert.ok(!ids(plan({ goals: ['veg'] })).includes(id), id);
});

// ---------- promises that hold for every plan ----------

/** Many varied answer sets from a fixed seed, so runs are repeatable. */
function generatedAnswers(count) {
  let seed = 7;
  const random = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const pick = (arr) => arr[Math.floor(random() * arr.length)];
  const some = (arr) => arr.filter(() => random() < 0.35);
  const values = (key) => OPTIONS[key].map(([v]) => v);
  return Array.from({ length: count }, () => ({
    zone: pick(['', 3, 4, 5, 6, 7, 8, 9, 10]), acres: pick(values('acres')), tenure: pick(values('tenure')),
    cover: some(values('cover')), terrain: pick(values('terrain')), water: some(values('water')),
    flags: some(values('flags')), goals: some(values('goals')).slice(0, 3), experience: pick(values('experience')),
    have: some(values('have')), hours: pick(values('hours')), budget: pick(values('budget')),
    startMonth: Math.floor(random() * 12),
  }));
}

const CASES = generatedAnswers(400).map((answers) => ({ answers, p: buildPlan(answers) }));

test('every plan: tasks needing thawed ground never land in a frozen month', () => {
  for (const { answers, p } of CASES) {
    for (const m of p.months) {
      for (const t of m.tasks) {
        if (t.needsThawedGround) assert.ok(!isGroundFrozen(p.answers.zone, m.month), JSON.stringify({ answers, id: t.id }));
      }
    }
  }
});

test('every plan: tasks with a season window stay inside it', () => {
  for (const { p } of CASES) {
    for (const m of p.months) {
      for (const t of m.tasks) {
        if (t.window) assert.ok(inWindow(m.month, t.window[0], t.window[1]), t.id);
      }
    }
  }
});

test('every plan: planned work (not counting weekly care) fits the hours given', () => {
  // Weekly care is added on top, like in the prototype, so it is not counted here.
  for (const { p } of CASES) {
    for (const m of p.months) {
      const effort = m.tasks
        .filter((t) => t.kind !== 'care' && t.fixedMonthIndex == null)
        .reduce((sum, t) => sum + Math.min(t.load, p.capacity), 0);
      assert.ok(effort <= p.capacity, `month ${m.index}: ${effort} > ${p.capacity}`);
    }
  }
});

test('every plan: a task never comes before a task it depends on', () => {
  for (const { p } of CASES) {
    for (const t of placedTasks(p)) {
      for (const dep of t.after ?? []) {
        const depAt = monthIndexOf(p, dep);
        if (depAt !== -1) assert.ok(monthIndexOf(p, t.id) >= depAt, `${t.id} before ${dep}`);
      }
    }
  }
});

test('every plan: each task is placed once or moved to year two, never lost', () => {
  for (const { p } of CASES) {
    const { tasks, later } = buildTasks(p.answers);
    const placed = ids(p);
    assert.equal(new Set(placed).size, placed.length, 'a task was placed twice');
    const deferredTitles = new Set(p.deferred.map((d) => d.title));
    for (const t of tasks) assert.ok(placed.includes(t.id) || deferredTitles.has(t.title), t.id);
    assert.equal(p.deferred.length, later.length + tasks.filter((t) => !placed.includes(t.id)).length);
  }
});

test('every plan: the year review is always in the twelfth month', () => {
  for (const { p } of CASES) assert.equal(monthIndexOf(p, 'review'), 11);
});

test('every plan: each task points to a lesson that exists, or to none', () => {
  for (const { p } of CASES) {
    for (const t of placedTasks(p)) {
      if (t.lesson != null) assert.ok(LESSONS[t.lesson], `${t.id} -> ${t.lesson}`);
    }
  }
});

test('every plan: does not depend on today\'s date once a start month is saved', () => {
  const answers = { ...SAMPLE_ANSWERS, startMonth: 3 };
  assert.deepEqual(
    buildPlan(answers, { today: new Date(2026, 0, 1) }),
    buildPlan(answers, { today: new Date(2026, 6, 1) }),
  );
  assert.equal(normalizeAnswers(answers).startMonth, 3);
});
