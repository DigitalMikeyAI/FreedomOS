/**
 * Tests for the article schema and collection validation.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  validateArticle,
  validateArticleCollection,
  SCHEMA_VERSION,
  REVIEW_STATUSES,
  EXPERIENCE_LEVELS,
} from '../src/library/schema.js';

/** Build a minimal valid article, overriding fields as needed. */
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
    content: [{ type: 'paragraph', text: 'Body text.' }],
    traditionalMethods: [{ type: 'paragraph', text: 'Old way.' }],
    modernMethods: [{ type: 'paragraph', text: 'New way.' }],
    safetyConsiderations: [{ type: 'list', items: ['Be careful.'] }],
    sources: [{ title: 'A source', verification: 'pending-verification' }],
    relatedArticleIds: [],
    relatedToolIds: [],
    contentVersion: 1,
    reviewStatus: 'draft',
    lastReviewedDate: null,
    ...overrides,
  };
}

test('a complete article validates', () => {
  const { valid, errors } = validateArticle(makeArticle());
  assert.equal(valid, true, errors.join('; '));
  assert.deepEqual(errors, []);
});

test('non-object input is rejected', () => {
  for (const bad of [null, undefined, 42, 'x', []]) {
    const { valid } = validateArticle(bad);
    assert.equal(valid, false);
  }
});

test('missing required fields produce actionable errors', () => {
  const article = makeArticle();
  delete article.title;
  delete article.summary;
  const { valid, errors } = validateArticle(article);
  assert.equal(valid, false);
  assert.ok(errors.some((e) => e.startsWith('title:')));
  assert.ok(errors.some((e) => e.startsWith('summary:')));
});

test('missing content is rejected', () => {
  const article = makeArticle();
  delete article.content;
  const { valid, errors } = validateArticle(article);
  assert.equal(valid, false);
  assert.ok(errors.some((e) => e.startsWith('content:')));
});

test('empty content array is rejected', () => {
  const { valid, errors } = validateArticle(makeArticle({ content: [] }));
  assert.equal(valid, false);
  assert.ok(errors.some((e) => e.includes('at least one content block')));
});

test('invalid slug and id formats are rejected', () => {
  const { valid, errors } = validateArticle(
    makeArticle({ id: 'Bad ID', slug: 'Bad Slug!' }),
  );
  assert.equal(valid, false);
  assert.ok(errors.some((e) => e.startsWith('id:')));
  assert.ok(errors.some((e) => e.startsWith('slug:')));
});

test('invalid experience level is rejected', () => {
  const { valid, errors } = validateArticle(
    makeArticle({ experienceLevel: 'expert' }),
  );
  assert.equal(valid, false);
  assert.ok(errors.some((e) => e.startsWith('experienceLevel:')));
});

test('invalid review status is rejected; all valid ones accepted', () => {
  assert.equal(validateArticle(makeArticle({ reviewStatus: 'bogus' })).valid, false);
  for (const status of REVIEW_STATUSES) {
    const overrides = { reviewStatus: status };
    if (status === 'reviewed') overrides.lastReviewedDate = '2026-01-01';
    assert.equal(validateArticle(makeArticle(overrides)).valid, true, status);
  }
});

test('draft article may have null lastReviewedDate', () => {
  assert.equal(
    validateArticle(makeArticle({ reviewStatus: 'draft', lastReviewedDate: null })).valid,
    true,
  );
});

test('lastReviewedDate must be null or a possible ISO calendar date', () => {
  assert.equal(validateArticle(makeArticle({ lastReviewedDate: 'yesterday' })).valid, false);
  assert.equal(
    validateArticle(
      makeArticle({ reviewStatus: 'reviewed', lastReviewedDate: '2026-02-15' }),
    ).valid,
    true,
  );
  for (const impossible of ['2026-02-29', '2024-02-30', '2026-04-31', '2026-13-01']) {
    assert.equal(
      validateArticle(
        makeArticle({ reviewStatus: 'reviewed', lastReviewedDate: impossible }),
      ).valid,
      false,
      impossible,
    );
  }
  assert.equal(
    validateArticle(
      makeArticle({ reviewStatus: 'reviewed', lastReviewedDate: '2024-02-29' }),
    ).valid,
    true,
  );
  const missing = makeArticle();
  delete missing.lastReviewedDate;
  assert.equal(validateArticle(missing).valid, false);
});

test('reviewed articles require a valid date and unfinished reviews require null', () => {
  for (const lastReviewedDate of [null, 'not-a-date', '2026-02-29']) {
    const { valid, errors } = validateArticle(
      makeArticle({ reviewStatus: 'reviewed', lastReviewedDate }),
    );
    assert.equal(valid, false);
    assert.ok(errors.some((e) => e.includes('reviewed articles require')));
  }
  for (const reviewStatus of ['draft', 'in-review']) {
    const { valid, errors } = validateArticle(
      makeArticle({ reviewStatus, lastReviewedDate: '2026-01-01' }),
    );
    assert.equal(valid, false);
    assert.ok(errors.some((e) => e.includes(`reviewStatus is ${reviewStatus}`)));
  }
});

test('content blocks must have valid type and shape', () => {
  assert.equal(
    validateArticle(makeArticle({ content: [{ type: 'script', text: 'x' }] })).valid,
    false,
  );
  assert.equal(
    validateArticle(makeArticle({ content: [{ type: 'paragraph' }] })).valid,
    false,
  );
  assert.equal(
    validateArticle(makeArticle({ content: [{ type: 'list', items: [] }] })).valid,
    false,
  );
  assert.equal(
    validateArticle(makeArticle({ content: [{ type: 'list', items: ['ok'] }] })).valid,
    true,
  );
});

test('source requires title and valid verification', () => {
  assert.equal(
    validateArticle(makeArticle({ sources: [{ verification: 'pending-verification' }] })).valid,
    false,
  );
  assert.equal(
    validateArticle(makeArticle({ sources: [{ title: 'x', verification: 'made-up' }] })).valid,
    false,
  );
});

test('schemaVersion is required, integer, and supported', () => {
  const missing = makeArticle();
  delete missing.schemaVersion;
  for (const article of [missing, makeArticle({ schemaVersion: '1' }), makeArticle({ schemaVersion: 999 })]) {
    const { valid, errors } = validateArticle(article);
    assert.equal(valid, false);
    assert.ok(errors.some((e) => e.startsWith('schemaVersion:')));
  }
});

test('experience levels enum is complete and used', () => {
  for (const level of EXPERIENCE_LEVELS) {
    assert.equal(validateArticle(makeArticle({ experienceLevel: level })).valid, true, level);
  }
});

// --- Collection-level integrity ---

test('a valid collection passes', () => {
  const a = makeArticle({ id: 'a', slug: 'a', relatedArticleIds: ['b'] });
  const b = makeArticle({ id: 'b', slug: 'b', relatedArticleIds: ['a'] });
  const { valid, errors } = validateArticleCollection([a, b]);
  assert.equal(valid, true, errors.join('; '));
});

test('duplicate ids are rejected', () => {
  const a = makeArticle({ id: 'dup', slug: 'a' });
  const b = makeArticle({ id: 'dup', slug: 'b' });
  const { valid, errors } = validateArticleCollection([a, b]);
  assert.equal(valid, false);
  assert.ok(errors.some((e) => e.includes('duplicate article id')));
});

test('duplicate slugs are rejected', () => {
  const a = makeArticle({ id: 'a', slug: 'dup' });
  const b = makeArticle({ id: 'b', slug: 'dup' });
  const { valid, errors } = validateArticleCollection([a, b]);
  assert.equal(valid, false);
  assert.ok(errors.some((e) => e.includes('duplicate article slug')));
});

test('dangling related-article references are rejected', () => {
  const a = makeArticle({ id: 'a', slug: 'a', relatedArticleIds: ['does-not-exist'] });
  const { valid, errors } = validateArticleCollection([a]);
  assert.equal(valid, false);
  assert.ok(errors.some((e) => e.includes('unknown article id')));
});

test('self related-article reference is rejected', () => {
  const a = makeArticle({ id: 'a', slug: 'a', relatedArticleIds: ['a'] });
  const { valid, errors } = validateArticleCollection([a]);
  assert.equal(valid, false);
  assert.ok(errors.some((e) => e.includes('must not reference itself')));
});

test('non-array collection is rejected', () => {
  const { valid } = validateArticleCollection('nope');
  assert.equal(valid, false);
});
