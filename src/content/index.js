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
import sources from './sources.js';
import { attachLegacySourceDisplay } from '../library/migrate-v1.js';

const migratedArticles = [
  readingYourLand,
  understandingSoil,
  introductionToPermaculture,
];

/**
 * Schema-version-2 records with a compatibility-only source display adapter.
 * The adapter preserves the local prototype UI; it is not publication filtering.
 */
export const articles = migratedArticles.map((article) =>
  attachLegacySourceDisplay(article, sources),
);

export default articles;
