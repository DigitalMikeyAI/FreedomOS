/** Tests for canonical serialization and SHA-256 article integrity. */
import test from 'node:test';
import assert from 'node:assert/strict';

import seedArticles from '../src/content/index.js';
import { evidenceBundle } from '../src/content/sources.js';
import { canonicalSerialize, fingerprintArticle } from '../src/library/integrity.js';

test('canonical serialization sorts object keys and preserves array ordering', () => {
  assert.equal(canonicalSerialize({ z: 1, a: { d: 2, c: 3 } }), '{"a":{"c":3,"d":2},"z":1}');
  assert.equal(canonicalSerialize({ values: [3, 2, 1] }), '{"values":[3,2,1]}');
  assert.notEqual(canonicalSerialize({ values: [1, 2] }), canonicalSerialize({ values: [2, 1] }));
});

test('canonical serialization rejects ambiguous or non-JSON-compatible values', () => {
  const sparse = []; sparse[1] = 'x';
  const cyclic = {}; cyclic.self = cyclic;
  const symbolArray = [1]; symbolArray[Symbol('x')] = 2;
  const namedArray = [1]; namedArray.extra = 2;
  for (const value of [
    { x: undefined }, { x: Number.NaN }, { x: Infinity }, { x: -0 }, { x: 1n }, sparse,
    new Date(), cyclic, { [Symbol('x')]: 1 }, symbolArray, namedArray,
  ]) {
    assert.throws(() => canonicalSerialize(value), TypeError);
  }
});

test('canonical serialization rejects every non-index array property including numeric-looking boundaries', () => {
  const maximumUint32 = [1];
  maximumUint32['4294967295'] = undefined;
  const beyondLength = [1];
  beyondLength['1'] = undefined;
  const leadingZero = [1];
  leadingZero['01'] = 2;
  const nested = [[1]];
  nested[0]['4294967295'] = 2;
  for (const value of [maximumUint32, beyondLength, leadingZero, nested]) {
    assert.throws(() => canonicalSerialize(value), TypeError);
  }
  assert.equal(canonicalSerialize([1]), '[1]');
});

test('canonical serialization preserves own __proto__ values in nested objects', () => {
  const first = JSON.parse('{"nested":{"__proto__":{"value":1}}}');
  const second = JSON.parse('{"nested":{"__proto__":{"value":2}}}');
  assert.equal(canonicalSerialize(first), '{"nested":{"__proto__":{"value":1}}}');
  assert.notEqual(canonicalSerialize(first), canonicalSerialize(second));
});

test('fingerprints are deterministic 64-character SHA-256 digests', async () => {
  const article = seedArticles[0];
  const first = await fingerprintArticle(article, evidenceBundle);
  const second = await fingerprintArticle(JSON.parse(JSON.stringify(article)), evidenceBundle);
  assert.match(first, /^[a-f0-9]{64}$/);
  assert.equal(first, second);
});

test('fingerprint changes for material content, claims, safety, policy, or source revisions', async () => {
  const article = seedArticles[0];
  const baseline = await fingerprintArticle(article, evidenceBundle);
  const variants = [
    { ...article, title: article.title + ' changed' },
    { ...article, claims: article.claims.map((claim, index) => index === 0 ? { ...claim, statement: claim.statement + ' changed' } : claim) },
    { ...article, safetyClassification: { ...article.safetyClassification, rationale: 'Changed assessment input.' } },
    { ...article, reviewPolicyVersion: 'knowledge-integrity-v2' },
  ];
  for (const variant of variants) assert.notEqual(await fingerprintArticle(variant, evidenceBundle), baseline);

  const changedSources = {
    ...evidenceBundle,
    sources: evidenceBundle.sources.map((source, index) => index === 0 ? { ...source, revision: 2 } : source),
  };
  await assert.rejects(() => fingerprintArticle(article, changedSources), /Unknown source revision/);
});

test('editorial and publication decisions do not change content fingerprints', async () => {
  const article = seedArticles[0];
  const baseline = await fingerprintArticle(article, evidenceBundle);
  const changed = {
    ...article,
    reviewStatus: 'reviewed', lastReviewedDate: '2026-10-24', publicationStatus: 'published',
    claimAssessments: article.claimAssessments.map((assessment) => ({ ...assessment, reviewRecordIds: ['review-001'] })),
  };
  assert.equal(await fingerprintArticle(changed, evidenceBundle), baseline);
});

test('effective verification outcomes, including inconclusive results, affect the approval basis', async () => {
  const article = seedArticles[0];
  const baseline = await fingerprintArticle(article, evidenceBundle);
  const inconclusive = { id: 'check-ignored', sourceId: article.sourceReferences[0].sourceId, sourceRevision: 1, checkType: 'content-match', result: 'inconclusive', checkedBy: 'reviewer', checkedAt: '2026-10-24T12:00:00Z', notes: 'Not conclusive.' };
  assert.notEqual(await fingerprintArticle(article, { ...evidenceBundle, checks: [inconclusive] }), baseline);
});