#!/usr/bin/env node
/**
 * FreedomOS article checker (read-only).
 *
 * Shows each article's fingerprint and everything that still blocks it from
 * being published. It never changes any file.
 *
 * Usage:
 *   node tools/check-article.js              (check every article)
 *   node tools/check-article.js <slug>       (check one article)
 */

import { articles } from '../src/content/index.js';
import { evidenceBundle } from '../src/content/sources.js';
import editorialRecords from '../src/content/editorial-records.js';
import { fingerprintArticle } from '../src/library/integrity.js';
import { validateArticle } from '../src/library/schema.js';
import { validateArticleEvidence } from '../src/library/evidence.js';
import { evaluatePublicationEligibilityPolicy } from '../src/library/editorial.js';

/** Checks one article and returns a plain report object (no printing, easy to test). */
export async function checkArticle(article, bundle, records) {
  const reviews = records?.reviews ?? [];
  const decisions = records?.publicationDecisions ?? [];
  const reviewIds = reviews.map((record) => record?.id).filter(Boolean);
  const blockers = [];

  let fingerprint = null;
  try {
    fingerprint = await fingerprintArticle(article, bundle);
  } catch (error) {
    blockers.push(`Could not calculate the fingerprint: ${error.message}`);
  }

  const schema = validateArticle(article, { evidenceBundle: bundle, reviewRecordIds: reviewIds });
  if (!schema.valid) blockers.push(...schema.errors);
  const evidence = validateArticleEvidence(article, bundle, reviewIds);
  if (!evidence.valid) blockers.push(...evidence.errors);

  if (fingerprint) {
    const eligibility = evaluatePublicationEligibilityPolicy(
      article, fingerprint, bundle, reviews, decisions,
    );
    blockers.push(...(eligibility.reasons ?? []));
  }

  return {
    slug: article.slug,
    title: article.title,
    fingerprint,
    reviewStatus: article.reviewStatus,
    publicationStatus: article.publicationStatus,
    reviewCount: reviews.filter((r) => r?.articleId === article.id).length,
    decisionCount: decisions.filter((r) => r?.articleId === article.id).length,
    blockers: [...new Set(blockers)],
    ready: blockers.length === 0,
  };
}

function print(report) {
  console.log('='.repeat(70));
  console.log(report.title);
  console.log(`slug: ${report.slug}`);
  console.log(`fingerprint: ${report.fingerprint ?? '(could not be calculated)'}`);
  console.log(`review status: ${report.reviewStatus} | publication status: ${report.publicationStatus}`);
  console.log(`review records: ${report.reviewCount} | publish decisions: ${report.decisionCount}`);
  if (report.ready) {
    console.log('\nRESULT: nothing is blocking this article.');
  } else {
    console.log(`\nRESULT: NOT READY - ${report.blockers.length} thing(s) blocking:`);
    report.blockers.forEach((reason, i) => console.log(`  ${i + 1}. ${reason}`));
  }
}

async function main() {
  const wanted = process.argv[2];
  const list = wanted ? articles.filter((a) => a.slug === wanted) : articles;
  if (list.length === 0) {
    console.error(`No article with slug "${wanted}". Available: ${articles.map((a) => a.slug).join(', ')}`);
    process.exitCode = 1;
    return;
  }
  for (const article of list) print(await checkArticle(article, evidenceBundle, editorialRecords));
}

import { pathToFileURL } from 'node:url';
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
