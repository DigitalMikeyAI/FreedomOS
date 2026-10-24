/** Tests for strict article schema version 2. */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  EXPERIENCE_LEVELS,
  REVIEW_POLICY_VERSION,
  REVIEW_STATUSES,
  SCHEMA_VERSION,
  validateArticle,
  validateArticleCollection,
} from '../src/library/schema.js';

function makeArticle(overrides = {}) {
  return {
    schemaVersion: SCHEMA_VERSION,
    id: 'test-article',
    slug: 'test-article',
    title: 'Test Article',
    summary: 'A short summary.',
    primaryCategory: 'Land & Ecology',
    categories: ['Land & Ecology'],
    tags: ['soil'],
    topic: 'Soil Basics',
    experienceLevel: 'beginner',
    learningObjectives: ['Learn something.'],
    content: [{ id: 'content-001', type: 'paragraph', text: 'Body text.' }],
    traditionalMethods: [{ id: 'traditional-001', type: 'paragraph', text: 'Old way.' }],
    modernMethods: [{ id: 'modern-001', type: 'paragraph', text: 'New way.' }],
    safetyConsiderations: [{ id: 'safety-001', type: 'list', items: ['Be careful.'] }],
    sourceReferences: [], claims: [], evidenceLinks: [], claimAssessments: [],
    safetyClassification: {
      riskLevel: 'unassessed', actionability: 'unassessed', domainTags: [],
      rationale: 'Not assessed.', assessedBy: null, assessedAt: null,
    },
    sources: [], relatedArticleIds: [], relatedToolIds: [], contentVersion: 1,
    reviewPolicyVersion: REVIEW_POLICY_VERSION, reviewStatus: 'draft',
    lastReviewedDate: null, publicationStatus: 'unpublished',
    ...overrides,
  };
}

test('a complete schema-version-2 article validates', () => {
  const result = validateArticle(makeArticle());
  assert.equal(result.valid, true, result.errors.join('; '));
});

test('strict schema rejects missing version-2 integrity fields', () => {
  for (const field of ['sourceReferences', 'claims', 'evidenceLinks', 'claimAssessments', 'safetyClassification', 'reviewPolicyVersion', 'publicationStatus']) {
    const article = makeArticle(); delete article[field];
    assert.equal(validateArticle(article).valid, false, field);
  }
});

test('schema version 1, missing versions, and unsupported versions are rejected', () => {
  const missing = makeArticle(); delete missing.schemaVersion;
  for (const article of [missing, makeArticle({ schemaVersion: 1 }), makeArticle({ schemaVersion: 999 })]) {
    const result = validateArticle(article);
    assert.equal(result.valid, false);
    assert.ok(result.errors.some((error) => error.startsWith('schemaVersion:')));
  }
});

test('content blocks require unique stable IDs and valid shapes', () => {
  assert.equal(validateArticle(makeArticle({ content: [{ type: 'paragraph', text: 'No id.' }] })).valid, false);
  assert.equal(validateArticle(makeArticle({ traditionalMethods: [{ id: 'content-001', type: 'paragraph', text: 'Duplicate.' }] })).valid, false);
  assert.equal(validateArticle(makeArticle({ content: [] })).valid, false);
  assert.equal(validateArticle(makeArticle({ content: [{ id: 'content-001', type: 'script', text: 'x' }] })).valid, false);
  assert.equal(validateArticle(makeArticle({ content: [{ id: 'content-001', type: 'list', items: [] }] })).valid, false);
});

test('review and publication states remain separate validated fields', () => {
  for (const state of REVIEW_STATUSES) {
    const overrides = { reviewStatus: state };
    if (state === 'reviewed') overrides.lastReviewedDate = '2026-01-01';
    assert.equal(validateArticle(makeArticle(overrides)).valid, true, state);
  }
  assert.equal(validateArticle(makeArticle({ reviewStatus: 'published' })).valid, false);
  assert.equal(validateArticle(makeArticle({ publicationStatus: 'reviewed' })).valid, false);
});

test('reviewed articles require possible dates and unfinished reviews require null', () => {
  assert.equal(validateArticle(makeArticle({ reviewStatus: 'reviewed', lastReviewedDate: null })).valid, false);
  assert.equal(validateArticle(makeArticle({ reviewStatus: 'reviewed', lastReviewedDate: '2026-02-29' })).valid, false);
  assert.equal(validateArticle(makeArticle({ reviewStatus: 'reviewed', lastReviewedDate: '2024-02-29' })).valid, true);
  assert.equal(validateArticle(makeArticle({ lastReviewedDate: '2026-01-01' })).valid, false);
});

test('experience levels remain supported', () => {
  for (const level of EXPERIENCE_LEVELS) assert.equal(validateArticle(makeArticle({ experienceLevel: level })).valid, true);
  assert.equal(validateArticle(makeArticle({ experienceLevel: 'expert' })).valid, false);
});

test('collection validation rejects duplicate and dangling identities', () => {
  const valid = validateArticleCollection([
    makeArticle({ id: 'a', slug: 'a', relatedArticleIds: ['b'] }),
    makeArticle({ id: 'b', slug: 'b', relatedArticleIds: ['a'] }),
  ]);
  assert.equal(valid.valid, true, valid.errors.join('; '));
  assert.equal(validateArticleCollection([makeArticle({ id: 'a', slug: 'a' }), makeArticle({ id: 'a', slug: 'b' })]).valid, false);
  assert.equal(validateArticleCollection([makeArticle({ relatedArticleIds: ['missing'] })]).valid, false);
  assert.equal(validateArticleCollection('nope').valid, false);
});

test('legacy display sources remain optional compatibility data', () => {
  const without = makeArticle(); delete without.sources;
  assert.equal(validateArticle(without).valid, true);
  assert.equal(validateArticle(makeArticle({ sources: [{ title: 'Pending', verification: 'pending-verification' }] })).valid, true);
});