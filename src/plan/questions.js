/**
 * FreedomOS - Planner questionnaire: questions, answer choices and defaults.
 *
 * Ported from the land planner prototype. Pure data and functions; no DOM.
 * Each choice is [value, label]. Values are what the plan rules read; labels
 * are what a person sees.
 */

import { DEFAULT_ZONE, FROST, MONTHS_LONG, wrapMonth } from './calendar.js';

export const OPTIONS = Object.freeze({
  acres: [['lt1', 'Under 1 acre'], ['1-3', '1 to 3 acres'], ['4-10', '4 to 10 acres'], ['10+', '10+ acres']],
  tenure: [['own', 'I own it'], ['rent', 'I rent it'], ['shopping', 'Still shopping for land']],
  cover: [['lawn', 'Lawn'], ['woods', 'Woods'], ['field', 'Open field'], ['garden', 'Existing garden'], ['buildings', 'Buildings']],
  terrain: [['flat', 'Mostly flat'], ['sloped', 'Sloped'], ['mixed', 'A mix']],
  water: [['city', 'City water'], ['well', 'Well'], ['creek', 'Pond or creek'], ['rain', 'Rain catchment']],
  flags: [
    ['wet', 'Wet spots'], ['clay', 'Heavy clay'], ['sandy', 'Very sandy'], ['shade', 'Mostly shade'],
    ['industrial', 'Past industrial use or dumping'], ['oldpaint', 'Painted buildings from before 1978'],
    ['unknown', 'Old orchard or history unknown'],
  ],
  goals: [
    ['veg', 'Grow most of our vegetables'], ['trees', 'Fruit and nut trees'], ['chickens', 'Chickens'],
    ['grocery', 'Cut grocery costs'], ['emergency', 'Be ready for emergencies'], ['income', 'Earn some income'],
    ['skills', 'Learn skills for later'],
  ],
  experience: [['none', 'Never gardened'], ['some', 'A few seasons'], ['exp', 'Experienced']],
  have: [['tools', 'Basic tools'], ['compost', 'Compost going'], ['bed', 'A garden bed'], ['animals', 'Animals']],
  hours: [['1-2', '1 to 2 hours'], ['3-6', '3 to 6 hours'], ['7+', '7 or more']],
  budget: [['tiny', 'Very small'], ['modest', 'Modest'], ['flex', 'Flexible']],
});

/** Task-load units a person can handle per month, by weekly hours. */
export const HOURS_CAPACITY = Object.freeze({ '1-2': 2, '3-6': 4, '7+': 6 });

export const ZONE_CHOICES = Object.freeze([
  ['', 'Not sure yet'],
  ...[3, 4, 5, 6, 7, 8, 9, 10].map((z) => [
    String(z),
    `Zone ${z}${z === 3 ? ' (coldest winters)' : z === 10 ? ' (rarely freezes)' : ''}`,
  ]),
]);

/**
 * The four questionnaire steps. `type` is 'select', 'single' (pick one) or
 * 'multi' (pick any). `required` answers must be given before moving on;
 * `max` limits how many a multi question accepts.
 */
export const STEPS = Object.freeze([
  {
    title: 'Your land',
    blurb: 'Where it is and what is on it.',
    questions: [
      { id: 'zone', type: 'select', label: 'Hardiness zone', hint: 'It sets your frost dates. Look it up by ZIP on the USDA map if you are not sure.', choices: ZONE_CHOICES },
      { id: 'acres', type: 'single', label: 'How much land?', required: true },
      { id: 'tenure', type: 'single', label: 'Your situation', required: true },
      { id: 'cover', type: 'multi', label: 'What is on it now?' },
    ],
  },
  {
    title: 'Ground and water',
    blurb: 'What you already know about the site.',
    questions: [
      { id: 'terrain', type: 'single', label: 'Shape of the land' },
      { id: 'water', type: 'multi', label: 'Where does your water come from?' },
      { id: 'flags', type: 'multi', label: 'Anything you already know about?', hint: 'Pick all that apply. Skip this if none do.' },
    ],
  },
  {
    title: 'Your goals',
    blurb: 'Pick up to three. The plan puts these first.',
    questions: [{ id: 'goals', type: 'multi', label: 'What do you want from the land?', max: 3, required: true }],
  },
  {
    title: 'You',
    blurb: 'So the plan fits your real life.',
    questions: [
      { id: 'experience', type: 'single', label: 'Growing experience', required: true },
      { id: 'have', type: 'multi', label: 'What do you already have?' },
      { id: 'hours', type: 'single', label: 'Hours per week you can give', required: true },
      { id: 'budget', type: 'single', label: 'Budget for year one' },
      { id: 'startMonth', type: 'select', label: 'Starting in', choices: MONTHS_LONG.map((m, i) => [String(i), m]) },
      { id: 'startYear', type: 'select', label: 'Starting year', yearChoices: true },
    ],
  },
]);

/** The sample person ("Sam") shown on the landing page. */
export const SAMPLE_ANSWERS = Object.freeze({
  zone: 6, acres: '1-3', tenure: 'own', cover: ['lawn'], terrain: 'flat', water: ['well'], flags: [],
  goals: ['veg', 'chickens'], experience: 'none', have: ['tools'], hours: '3-6', budget: 'modest',
});

/** The label a person sees for an answer value (falls back to the value). */
export function labelFor(questionId, value) {
  const found = (OPTIONS[questionId] ?? []).find(([v]) => v === value);
  return found ? found[1] : value;
}

/** Earliest and latest start year the planner accepts. */
export const YEAR_MIN = 2000;
export const YEAR_MAX = 2100;

/** Is `n` a start year the planner accepts (a whole number, 2000 to 2100)? */
export function isPlanYear(n) {
  return Number.isInteger(n) && n >= YEAR_MIN && n <= YEAR_MAX;
}

/**
 * Migration rule for plans saved before the year question existed: the most
 * recent year in which the start month has already arrived. Start month March
 * and today December 2026 gives 2026; start month December and today March
 * 2027 gives 2026.
 */
export function guessStartYear(startMonth, today = new Date()) {
  const year = today.getFullYear();
  return today.getMonth() >= startMonth ? year : year - 1;
}

/**
 * Choices for the "Starting year" question: last year, this year and next
 * year, plus an already saved year if it is outside that range.
 */
export function yearChoices(today = new Date(), current = null) {
  const year = today.getFullYear();
  const years = new Set([year - 1, year, year + 1]);
  if (isPlanYear(current)) years.add(current);
  return [...years].sort((x, y) => x - y).map((y) => [String(y), String(y)]);
}

const list = (value) => (Array.isArray(value) ? value : []);

/**
 * Fill in defaults so the plan rules always get a complete set of answers.
 * A missing or unknown zone becomes zone 6 and is marked `assumedZone`.
 * A missing start year stays null; the season tracker guesses it (the plan
 * itself never depends on today's date once a start month is saved).
 *
 * @param {object} raw answers as saved by the questionnaire
 * @param {{today?: Date}} [options] `today` decides the default start month
 */
export function normalizeAnswers(raw, { today = new Date() } = {}) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const zone = Number(r.zone);
  const knownZone = Boolean(FROST[zone]);
  const startMonth = Number.isInteger(r.startMonth) ? wrapMonth(r.startMonth) : today.getMonth();
  return {
    ...r,
    zone: knownZone ? zone : DEFAULT_ZONE,
    // Keep an earlier "assumed" mark, so normalizing twice gives the same result.
    assumedZone: !knownZone || r.assumedZone === true,
    goals: list(r.goals),
    flags: list(r.flags),
    water: list(r.water),
    have: list(r.have),
    cover: list(r.cover),
    hours: HOURS_CAPACITY[r.hours] ? r.hours : '3-6',
    startMonth,
    startYear: isPlanYear(r.startYear) ? r.startYear : null,
    experience: r.experience || 'none',
    budget: r.budget || 'modest',
    tenure: r.tenure || 'own',
    terrain: r.terrain || 'flat',
    acres: r.acres || '1-3',
  };
}

/**
 * Check one questionnaire step before moving on.
 * @returns {{missing: string[], tooMany: string[]}} question labels with problems
 */
export function checkStep(stepIndex, draft) {
  const step = STEPS[stepIndex];
  if (!step) throw new RangeError(`No questionnaire step ${stepIndex}`);
  const d = draft ?? {};
  const answered = (q) => (Array.isArray(d[q.id]) ? d[q.id].length > 0 : Boolean(d[q.id]));
  return {
    missing: step.questions.filter((q) => q.required && !answered(q)).map((q) => q.label),
    tooMany: step.questions
      .filter((q) => q.max && Array.isArray(d[q.id]) && d[q.id].length > q.max)
      .map((q) => q.label),
  };
}
