/**
 * FreedomOS Freedom Library - Seed content index.
 *
 * Aggregates all seed articles into a single exported array. This is the only
 * content entry point the application and tests import, so adding a category or
 * article is a one-line change here.
 */

import readingYourLand from './land-ecology/reading-your-land.js';
import understandingSoil from './land-ecology/understanding-soil.js';
import introductionToPermaculture from './land-ecology/introduction-to-permaculture.js';

/** @type {object[]} all seed articles, in no particular order */
export const articles = [
  readingYourLand,
  understandingSoil,
  introductionToPermaculture,
];

export default articles;
