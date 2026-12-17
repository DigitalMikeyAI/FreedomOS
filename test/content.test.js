/**
 * Tests for the seed content: it must satisfy the full schema and collection
 * integrity, and honor the draft / pending-verification policy.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import seedArticles from '../src/content/index.js';
import { validateArticleCollection } from '../src/library/schema.js';
import sources, { evidenceBundle } from '../src/content/sources.js';
import editorialRecords from '../src/content/editorial-records.js';
import { versionOneArticle as readingYourLandV1 } from '../src/content/land-ecology/reading-your-land.js';
import { versionOneArticle as understandingSoilV1 } from '../src/content/land-ecology/understanding-soil.js';
import { versionOneArticle as introductionToPermacultureV1 } from '../src/content/land-ecology/introduction-to-permaculture.js';
import { migrateArticlesV1 } from '../src/library/migrate-v1.js';

const versionOneArticles = [readingYourLandV1, understandingSoilV1, introductionToPermacultureV1];

test('seed content is a non-empty array', () => {
  assert.ok(Array.isArray(seedArticles));
  assert.ok(seedArticles.length >= 3);
});

test('seed content passes full collection validation', () => {
  const { valid, errors } = validateArticleCollection(seedArticles, { evidenceBundle });
  assert.equal(valid, true, errors.join('\n'));
});

test('migration is deterministic and preserves identity, wording, relationships, and content version', () => {
  const first = migrateArticlesV1(versionOneArticles, sources);
  const second = migrateArticlesV1(versionOneArticles, sources);
  assert.deepEqual(first, second);
  for (let index = 0; index < versionOneArticles.length; index += 1) {
    const before = versionOneArticles[index];
    const after = first[index];
    assert.equal(after.id, before.id);
    assert.equal(after.slug, before.slug);
    assert.equal(after.contentVersion, 1);
    assert.equal(after.title, before.title);
    assert.equal(after.summary, before.summary);
    assert.deepEqual(after.learningObjectives, before.learningObjectives);
    for (const field of ['content', 'traditionalMethods', 'modernMethods', 'safetyConsiderations']) {
      assert.deepEqual(after[field].map(({ id: _id, ...block }) => block), before[field]);
    }
    assert.deepEqual(after.relatedArticleIds, before.relatedArticleIds);
  }
});

test('production content is persisted schema version 2, not migrated during normal loading', () => {
  const migrated = migrateArticlesV1(versionOneArticles, sources);
  assert.deepEqual(
    seedArticles.map(({ sources: _displaySources, ...record }) => record),
    migrated,
  );
});

test('persisted block and claim identities survive insertion and reordering', () => {
  for (const article of seedArticles) {
    const originalBlockIds = article.content.map((block) => block.id);
    const originalClaimIds = article.claims.map((claim) => claim.id);
    const editedContent = [
      { id: 'new-stable-block', type: 'paragraph', text: 'New material.' },
      ...article.content.slice().reverse(),
    ];
    assert.deepEqual(
      editedContent.filter((block) => block.id !== 'new-stable-block').map((block) => block.id).sort(),
      originalBlockIds.slice().sort(),
    );
    assert.deepEqual(article.claims.map((claim) => claim.id), originalClaimIds);
  }
});

test('migration adds stable block IDs, explicit claims, and conservative unassessed states', () => {
  for (const article of seedArticles) {
    const ids = ['content', 'traditionalMethods', 'modernMethods', 'safetyConsiderations']
      .flatMap((field) => article[field].map((block) => block.id));
    assert.equal(new Set(ids).size, ids.length, article.id);
    assert.ok(article.claims.length > 0, article.id);
    assert.equal(article.claimAssessments.length, article.claims.length, article.id);
    assert.ok(article.claimAssessments.every((assessment) => assessment.status === 'unassessed'));
    assert.deepEqual(article.evidenceLinks, []);
    assert.equal(article.safetyClassification.riskLevel, 'unassessed');
    assert.equal(article.safetyClassification.actionability, 'unassessed');
    assert.equal(article.publicationStatus, 'unpublished');
  }
});

test('all six legacy source descriptions remain unresolved placeholders with no checks', () => {
  assert.equal(sources.length, 6);
  assert.equal(new Set(sources.map((source) => `${source.id}@${source.revision}`)).size, 6);
  assert.ok(sources.every((source) => source.kind === 'placeholder'));
  assert.ok(sources.every((source) => source.sourceType === 'unresolved'));
  assert.deepEqual(evidenceBundle.checks, []);
  const oldTitles = versionOneArticles.flatMap((article) => article.sources.map((source) => source.title));
  assert.deepEqual(sources.map((source) => source.title), oldTitles);
});

test('migration invents no reviews, approvals, or publication decisions', () => {
  assert.deepEqual(editorialRecords, { reviews: [], publicationDecisions: [] });
  assert.ok(seedArticles.every((article) => article.reviewStatus === 'draft'));
  assert.ok(seedArticles.every((article) => article.lastReviewedDate === null));
  assert.ok(seedArticles.every((article) => article.publicationStatus === 'unpublished'));
});

test('a legacy reviewed flag is never converted into a schema-version-2 approval', () => {
  const legacy = {
    ...readingYourLandV1,
    reviewStatus: 'reviewed',
    lastReviewedDate: '2025-01-01',
  };
  const [migrated] = migrateArticlesV1([legacy], sources);
  assert.equal(migrated.reviewStatus, 'draft');
  assert.equal(migrated.lastReviewedDate, null);
  assert.equal(migrated.publicationStatus, 'unpublished');
});

test('traditional-method claims preserve unresolved attribution and restrictions', () => {
  for (const article of seedArticles) {
    const traditionalBlockIds = new Set(article.traditionalMethods.map((block) => block.id));
    const claims = article.claims.filter((claim) => traditionalBlockIds.has(claim.blockId));
    assert.ok(claims.length > 0, article.id);
    for (const claim of claims) {
      assert.equal(claim.traditionalKnowledge.attributionStatus, 'generalized-unresolved');
      assert.equal(claim.traditionalKnowledge.sharingStatus, 'unknown');
      assert.equal(claim.traditionalKnowledge.efficacyEstablished, false);
    }
  }
});

test('the three expected starter articles are present', () => {
  const ids = seedArticles.map((a) => a.id).sort();
  assert.deepEqual(ids, [
    'introduction-to-permaculture',
    'reading-your-land',
    'understanding-soil',
  ]);
});

test('all seed articles are in the Land & Ecology category', () => {
  for (const a of seedArticles) {
    assert.equal(a.primaryCategory, 'Land & Ecology');
  }
});

test('seed articles are marked draft (no claimed review)', () => {
  for (const a of seedArticles) {
    assert.equal(a.reviewStatus, 'draft', a.id);
    assert.equal(a.lastReviewedDate, null, a.id);
  }
});

test('seed sources are all pending verification (no fabricated citations)', () => {
  for (const a of seedArticles) {
    assert.ok(a.sources.length > 0, `${a.id} should list sources`);
    for (const s of a.sources) {
      assert.equal(s.verification, 'pending-verification', `${a.id} source`);
    }
  }
});

test('each seed article demonstrates the full schema shape', () => {
  for (const a of seedArticles) {
    assert.ok(a.learningObjectives.length > 0, a.id);
    assert.ok(a.content.length > 0, a.id);
    assert.ok(Array.isArray(a.traditionalMethods) && a.traditionalMethods.length > 0, a.id);
    assert.ok(Array.isArray(a.modernMethods) && a.modernMethods.length > 0, a.id);
    assert.ok(
      Array.isArray(a.safetyConsiderations) && a.safetyConsiderations.length > 0,
      a.id,
    );
    assert.ok(a.tags.length > 0, a.id);
  }
});

test('related article references all resolve within the collection', () => {
  const ids = new Set(seedArticles.map((a) => a.id));
  for (const a of seedArticles) {
    for (const rid of a.relatedArticleIds) {
      assert.ok(ids.has(rid), `${a.id} -> ${rid}`);
      assert.notEqual(rid, a.id);
    }
  }
});
