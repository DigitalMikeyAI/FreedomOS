/**
 * FreedomOS - Plan scheduler: places tasks into a 12-month year.
 *
 * Ported from the land planner prototype. Each task goes in the first month
 * (counting from the start month) that:
 *   - is inside the task's calendar window, if it has one,
 *   - does not have frozen ground, if the task needs thawed ground,
 *   - still has room for the task's effort under the person's weekly hours,
 *   - comes on or after every task listed in `after` (plus any extra gap).
 * Tasks that fit nowhere move to "year two".
 */

import { FROST, isGroundFrozen, inWindow, wrapMonth } from './calendar.js';
import { HOURS_CAPACITY, normalizeAnswers } from './questions.js';
import { buildTasks } from './rules.js';

/** Extra months to wait after a task before anything that depends on it. */
const GAP_AFTER = Object.freeze({ contam: 1 });

const YEAR_TWO_REASON = 'It did not fit in year one with your time or season, so it moves to year two.';

/**
 * Build the whole first-year plan from questionnaire answers.
 *
 * @param {object} rawAnswers answers as saved by the questionnaire
 * @param {{today?: Date}} [options] `today` sets the default start month
 * @returns {{
 *   answers: object,
 *   months: {index:number, month:number, used:number, tasks:object[]}[],
 *   deferred: {title:string, why:string}[],
 *   banners: object[],
 *   capacity: number,
 *   lastFrost: number,
 *   firstFrost: number,
 * }}
 */
export function buildPlan(rawAnswers, options = {}) {
  const answers = normalizeAnswers(rawAnswers, options);
  const capacity = HOURS_CAPACITY[answers.hours];
  const [lastFrost, firstFrost] = FROST[answers.zone];
  const { tasks, later, banners, food, shopping } = buildTasks(answers);

  const ids = new Set(tasks.map((t) => t.id));
  const months = Array.from({ length: 12 }, (_, index) => ({
    index,
    month: wrapMonth(answers.startMonth + index),
    used: 0,
    tasks: [],
  }));
  const placedAt = new Map();
  const deferred = [...later];

  const dependenciesMet = (task, index) =>
    task.after.every((dep) => {
      if (!ids.has(dep)) return true; // that task is not in this plan
      const at = placedAt.get(dep);
      return at !== undefined && index >= at + (GAP_AFTER[dep] ?? 0);
    });

  const tryPlace = (task) => {
    const effort = Math.min(task.load, capacity);
    for (const slot of months) {
      if (task.fixedMonthIndex !== null) {
        if (slot.index !== task.fixedMonthIndex) continue;
      } else {
        if (task.window && !inWindow(slot.month, task.window[0], task.window[1])) continue;
        if (task.needsThawedGround && isGroundFrozen(answers.zone, slot.month)) continue;
        if (slot.used + effort > capacity) continue;
      }
      if (!dependenciesMet(task, slot.index)) continue;
      slot.tasks.push(task);
      slot.used += task.fixedMonthIndex !== null ? 0 : effort;
      placedAt.set(task.id, slot.index);
      return true;
    }
    return false;
  };

  const placePhase = (phase) => {
    for (const task of tasks.filter((t) => t.phase === phase)) {
      if (!tryPlace(task)) deferred.push({ title: task.title, why: YEAR_TWO_REASON });
    }
  };

  placePhase(1);

  // Weekly care from the first planting month until the first fall frost.
  if (food && !shopping) {
    const plantings = ['plant-cool', 'plant-warm'].filter((id) => placedAt.has(id)).map((id) => placedAt.get(id));
    if (plantings.length > 0) {
      for (let index = Math.min(...plantings) + 1; index < 12; index += 1) {
        const slot = months[index];
        slot.tasks.push({
          id: `care-${index}`, title: 'Weekly check: water, weed, mulch', why: 'Small, regular visits beat big weekend rescues.',
          load: 1, kind: 'care', order: 1000, notes: [], lesson: null, after: [],
        });
        slot.used += 1;
        if (slot.month === firstFrost) break;
      }
    }
  }

  placePhase(2);

  // Before the first digging task: call the utility-locating service.
  const digMonths = tasks.filter((t) => t.digs && placedAt.has(t.id)).map((t) => placedAt.get(t.id));
  if (digMonths.length > 0) {
    months[Math.min(...digMonths)].tasks.push({
      id: '811', title: 'Call 811 and wait for utilities to mark their lines',
      why: 'Call a few business days before you dig, even for a small hole. It is free, and a hit gas or power line is not.',
      lesson: 'soil', load: 0, kind: 'safety', order: -1, notes: [], after: [], pinned: true,
    });
  }

  for (const slot of months) {
    slot.tasks.sort((x, y) => (y.pinned ? 1 : 0) - (x.pinned ? 1 : 0) || x.order - y.order);
  }

  return { answers, months, deferred, banners, capacity, lastFrost, firstFrost };
}
