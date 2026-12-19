/**
 * FreedomOS - Season tracker rules.
 *
 * Plain if/then logic, no AI, no DOM. Given a plan from buildPlan() and
 * today's date, these rules say which month of the plan "now" is, what that
 * month looks like (season, frost, badges, tasks) and which tasks from
 * earlier months are still open.
 *
 * Carried tasks are only SHOWN again (owner decision, 2026-12-19). The plan
 * is never rescheduled. Weekly care tasks are not carried: each one belongs
 * to its own month.
 */

import { frostStatus, isGroundFrozen, seasonOf } from './calendar.js';
import { guessStartYear, isPlanYear } from './questions.js';

/** Number of months in a plan year. */
export const PLAN_MONTHS = 12;

/** Keep a plan month index inside 0..11. Anything odd becomes 0. */
export function clampIndex(n) {
  if (!Number.isInteger(n) || n < 0) return 0;
  return Math.min(n, PLAN_MONTHS - 1);
}

/**
 * Where today falls in the plan.
 *
 * @param {object} answers plan.answers (from normalizeAnswers)
 * @param {Date} [today]
 * @returns {{
 *   index: number,          months from the start month to today (may be <0 or >11)
 *   shownIndex: number,     the plan month to open on (index kept inside 0..11)
 *   phase: 'before'|'during'|'after',
 *   startYear: number,
 *   assumedYear: boolean,   true if the year was guessed (old save)
 * }}
 */
export function planPosition(answers, today = new Date()) {
  const startMonth = answers.startMonth;
  const assumedYear = !isPlanYear(answers.startYear);
  const startYear = assumedYear ? guessStartYear(startMonth, today) : answers.startYear;
  const index = today.getFullYear() * 12 + today.getMonth() - (startYear * 12 + startMonth);
  let phase = 'during';
  if (index < 0) phase = 'before';
  else if (index >= PLAN_MONTHS) phase = 'after';
  return { index, shownIndex: clampIndex(index), phase, startYear, assumedYear };
}

/** The calendar year of plan month `index`, for labels like "March 2027". */
export function yearOfIndex(startMonth, startYear, index) {
  return startYear + Math.floor((startMonth + index) / 12);
}

/** The small badges for a month: frozen ground and the typical frost months. */
export function monthBadges(zone, month, lastFrost, firstFrost) {
  const badges = [];
  if (isGroundFrozen(zone, month)) badges.push('Ground frozen');
  if (month === lastFrost) badges.push('Last spring frost about now');
  if (month === firstFrost) badges.push('First fall frost about now');
  return badges;
}

/**
 * Everything the "This month" panel shows for one plan month.
 *
 * @param {object} plan from buildPlan()
 * @param {number} index plan month 0..11 (clamped if outside)
 * @param {object} [done] { taskId: true } for ticked tasks
 * @returns {{
 *   index: number, month: number, season: string, frost: 'frozen'|'risk'|'free',
 *   badges: string[], tasks: object[],
 *   carried: {task: object, fromIndex: number, fromMonth: number}[],
 * }}
 */
export function monthView(plan, index, done = {}) {
  const at = clampIndex(index);
  const slot = plan.months[at];
  const zone = plan.answers.zone;
  const carried = [];
  for (const earlier of plan.months.slice(0, at)) {
    for (const task of earlier.tasks) {
      if (task.kind === 'care') continue; // weekly care belongs to its own month
      if (done[task.id] === true) continue;
      carried.push({ task, fromIndex: earlier.index, fromMonth: earlier.month });
    }
  }
  return {
    index: at,
    month: slot.month,
    season: seasonOf(slot.month),
    frost: frostStatus(zone, slot.month),
    badges: monthBadges(zone, slot.month, plan.lastFrost, plan.firstFrost),
    tasks: slot.tasks,
    carried,
  };
}
