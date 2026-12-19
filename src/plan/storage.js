/**
 * FreedomOS - Saving a person's plan on their own device.
 *
 * The planner keeps three things in the browser's localStorage (a small
 * storage box each website gets on the person's device):
 *   answers  the questionnaire answers, or null before the first plan
 *            (startYear was added later, so old saves may not have it)
 *   done     { taskId: true } for every ticked task
 *   notes    { taskId: 'text' } for every task with a note
 *
 * Anything read back from storage is treated as untrusted: unknown answers,
 * odd task ids and wrong types are dropped instead of crashing the app.
 * Nothing here leaves the device.
 */

import { FROST } from './calendar.js';
import { OPTIONS, STEPS, isPlanYear } from './questions.js';

export const STORAGE_KEY = 'freedomos-planner-v1';

/** Longest note kept, in characters. */
export const NOTE_MAX_LENGTH = 4000;

/** Task ids are short lowercase words with dashes (e.g. "soil-feel", "care-3"). */
const TASK_ID = /^[a-z0-9-]{1,40}$/;

const SINGLE_IDS = ['acres', 'tenure', 'terrain', 'experience', 'hours', 'budget'];
const MULTI_IDS = ['cover', 'water', 'flags', 'goals', 'have'];

const maxFor = (id) =>
  STEPS.flatMap((step) => step.questions).find((q) => q.id === id)?.max ?? Infinity;

const isPlainObject = (value) =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

/** A fresh, empty planner store. */
export function emptyStore() {
  return { answers: null, done: {}, notes: {} };
}

/**
 * Keep only answers the questionnaire could have produced.
 * @param {unknown} raw
 * @returns {object|null} clean answers, or null if there is nothing usable
 */
export function cleanAnswers(raw) {
  if (!isPlainObject(raw)) return null;
  const out = {};
  const zone = String(raw.zone ?? '');
  out.zone = FROST[Number(zone)] && zone !== '' ? String(Number(zone)) : '';
  for (const id of SINGLE_IDS) {
    if (OPTIONS[id].some(([value]) => value === raw[id])) out[id] = raw[id];
  }
  for (const id of MULTI_IDS) {
    if (!Array.isArray(raw[id])) continue;
    const allowed = new Set(OPTIONS[id].map(([value]) => value));
    out[id] = [...new Set(raw[id].filter((v) => allowed.has(v)))].slice(0, maxFor(id));
  }
  const month = Number(raw.startMonth);
  if (raw.startMonth !== '' && raw.startMonth !== null && Number.isInteger(month) && month >= 0 && month <= 11) {
    out.startMonth = month;
  }
  // Added with the season tracker. Plans saved before it have no year; the
  // planner then guesses one (see guessStartYear in questions.js).
  const y = raw.startYear;
  const year = typeof y === 'number' ? y : typeof y === 'string' && /^\d{4}$/.test(y) ? Number(y) : NaN;
  if (isPlanYear(year)) out.startYear = year;
  return out;
}

function cleanDone(raw) {
  const out = {};
  if (!isPlainObject(raw)) return out;
  for (const [id, value] of Object.entries(raw)) {
    if (TASK_ID.test(id) && value === true) out[id] = true;
  }
  return out;
}

function cleanNotes(raw) {
  const out = {};
  if (!isPlainObject(raw)) return out;
  for (const [id, value] of Object.entries(raw)) {
    if (TASK_ID.test(id) && typeof value === 'string' && value.trim() !== '') {
      out[id] = value.slice(0, NOTE_MAX_LENGTH);
    }
  }
  return out;
}

/**
 * Turn saved text back into a clean store. Broken or missing text gives an
 * empty store.
 * @param {string|null} text
 */
export function parseStore(text) {
  if (typeof text !== 'string' || text === '') return emptyStore();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return emptyStore();
  }
  if (!isPlainObject(data)) return emptyStore();
  return { answers: cleanAnswers(data.answers), done: cleanDone(data.done), notes: cleanNotes(data.notes) };
}

/**
 * Read the store from a Storage-like object (window.localStorage in the app).
 * Storage can be switched off in some browsers; that gives an empty store.
 */
export function loadStore(storage) {
  try {
    return parseStore(storage?.getItem(STORAGE_KEY) ?? null);
  } catch {
    return emptyStore();
  }
}

/**
 * Save the store. Returns false if the browser refused (for example, storage
 * is full or switched off); the plan still works for this visit.
 */
export function saveStore(storage, store) {
  try {
    const clean = {
      answers: cleanAnswers(store?.answers),
      done: cleanDone(store?.done),
      notes: cleanNotes(store?.notes),
    };
    storage.setItem(STORAGE_KEY, JSON.stringify(clean));
    return true;
  } catch {
    return false;
  }
}
