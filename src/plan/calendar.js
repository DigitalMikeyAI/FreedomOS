/**
 * FreedomOS - Planner calendar helpers.
 *
 * Months are numbered 0 (January) to 11 (December). Frost months are typical
 * values per USDA hardiness zone, ported unchanged from the land planner
 * prototype. They are a starting point; a local extension office knows the
 * real dates. Northern hemisphere only for now.
 */

export const MONTHS = Object.freeze([
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
]);

export const MONTHS_LONG = Object.freeze([
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]);

/**
 * [typical month of last spring frost, typical month of first fall frost]
 * by USDA zone.
 */
export const FROST = Object.freeze({
  3: Object.freeze([4, 8]),
  4: Object.freeze([4, 8]),
  5: Object.freeze([4, 9]),
  6: Object.freeze([3, 9]),
  7: Object.freeze([3, 10]),
  8: Object.freeze([2, 10]),
  9: Object.freeze([1, 11]),
  10: Object.freeze([0, 11]),
});

/** The zone used when the person did not pick one. */
export const DEFAULT_ZONE = 6;

/** Wrap any whole number onto a month 0..11 (so -1 becomes 11). */
export function wrapMonth(n) {
  return ((n % 12) + 12) % 12;
}

/**
 * Is month `m` inside the window [from, to]? Windows may wrap past December,
 * e.g. [10, 1] means November through February.
 */
export function inWindow(m, from, to) {
  return from <= to ? m >= from && m <= to : m >= from || m <= to;
}

/** Season name for a month (northern hemisphere). */
export function seasonOf(m) {
  if (m >= 2 && m <= 4) return 'spring';
  if (m >= 5 && m <= 7) return 'summer';
  if (m >= 8 && m <= 10) return 'fall';
  return 'winter';
}

/** Is the ground typically frozen in month `m` for this zone? */
export function isGroundFrozen(zone, m) {
  if (zone <= 5) return m === 11 || m <= 2;
  if (zone <= 7) return m === 11 || m <= 1;
  return false;
}

/**
 * Frost status for the year strip: 'frozen', 'free' (between last spring and
 * first fall frost) or 'risk' (frost possible).
 */
export function frostStatus(zone, m) {
  if (isGroundFrozen(zone, m)) return 'frozen';
  const [last, first] = FROST[zone];
  return m > last && m < first ? 'free' : 'risk';
}
