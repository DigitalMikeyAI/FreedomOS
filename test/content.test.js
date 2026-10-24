/**
 * Tests for the seed content: it must satisfy the full schema and collection
 * integrity, and honor the draft / pending-verification policy.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import seedArticles from '../src/content/index.js';
import { validateArticleCollection } from '../src/library/schema.js';

test('seed content is a non-empty array', () => {
  assert.ok(Array.isArray(seedArticles));
  assert.ok(seedArticles.length >= 3);
});

test('seed content passes full collection validation', () => {
  const { valid, errors } = validateArticleCollection(seedArticles);
  assert.equal(valid, true, errors.join('\n'));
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
