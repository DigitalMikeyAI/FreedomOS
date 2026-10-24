/** Tests for exact-revision review and publication invariants. */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  deriveEditorialState,
  evaluatePublicationDecisionPolicy,
  evaluatePublicationEligibilityPolicy,
  publicationState,
  validateEditorialRecords,
} from '../src/library/editorial.js';

const fingerprint = 'a'.repeat(64);
function source() {
  return {
    id: 'source-a', revision: 1, kind: 'source', sourceType: 'extension-guidance', title: 'Source A',
    provenance: { description: 'Known source.' }, bibliographic: { authors: ['Author'], publisher: 'Publisher', publicationDate: '2025', url: 'https://example.test', identifiers: [] },
    limitations: [], availability: { status: 'available', notices: [] }, standing: { status: 'clear', notices: [] }, traditionalKnowledge: null,
  };
}
function check() {
  return { id: 'check-a', sourceId: 'source-a', sourceRevision: 1, checkType: 'content-match', result: 'passed', checkedBy: 'checker', checkedAt: '2026-10-24T10:00:00Z', notes: 'Checked.' };
}
function article(riskLevel = 'low', actionability = 'non-actionable') {
  return {
    id: 'article-a', contentVersion: 1, reviewPolicyVersion: 'knowledge-integrity-v1',
    sourceReferences: [{ sourceId: 'source-a', sourceRevision: 1 }],
    claims: [{ id: 'claim-a' }],
    evidenceLinks: [{ id: 'link-a', claimId: 'claim-a', sourceId: 'source-a', sourceRevision: 1, relationship: 'supports', notes: 'Supports.' }],
    claimAssessments: [{ claimId: 'claim-a', status: 'supported' }],
    safetyClassification: { riskLevel, actionability, domainTags: ['soil'], rationale: 'Assessed.', assessedBy: 'safety-assessor', assessedAt: '2026-10-24T09:00:00Z' },
  };
}
function review(scope, reviewerRef, overrides = {}) {
  return {
    id: `review-${scope}-${reviewerRef}`, articleId: 'article-a', contentVersion: 1, fingerprint,
    policyVersion: 'knowledge-integrity-v1', scope, decision: 'approved', reviewerRef,
    decidedAt: '2026-10-24T12:00:00Z', reason: `${scope} approved.`, revokedAt: null,
    revocationReason: null, ...overrides,
  };
}
function decision(kind, overrides = {}) {
  return {
    id: `decision-${kind}`, articleId: 'article-a', contentVersion: 1, fingerprint,
    policyVersion: 'knowledge-integrity-v1', decision: kind, decidedBy: 'publisher-a',
    decidedAt: '2026-10-24T14:00:00Z', reason: `${kind} decision.`, ...overrides,
  };
}
const bundle = () => ({ sources: [source()], checks: [check()] });

test('review records are exact-version records and do not publish automatically', () => {
  const reviews = [review('editorial', 'editor-a'), review('evidence', 'evidence-a')];
  assert.equal(deriveEditorialState(article(), fingerprint, reviews), 'reviewed');
  assert.equal(publicationState(article(), fingerprint, []), 'unpublished');
  assert.equal(deriveEditorialState({ ...article(), contentVersion: 2 }, fingerprint, reviews), 'draft');
  assert.equal(deriveEditorialState(article(), 'b'.repeat(64), reviews), 'draft');
});

test('unassessed and high-risk actionable material cannot publish', () => {
  const reviews = [review('editorial', 'editor-a'), review('evidence', 'evidence-a')];
  assert.equal(evaluatePublicationEligibilityPolicy(article('unassessed', 'unassessed'), fingerprint, bundle(), reviews).eligible, false);
  const highReviews = [...reviews, review('safety', 'safety-a')];
  const high = evaluatePublicationEligibilityPolicy(article('high', 'actionable'), fingerprint, bundle(), highReviews);
  assert.equal(high.eligible, false);
  assert.ok(high.reasons.some((reason) => reason.includes('remain unpublished')));
});

test('moderate risk requires safety scope and elevated risk requires independence', () => {
  const base = [review('editorial', 'same-reviewer'), review('evidence', 'same-reviewer')];
  assert.equal(evaluatePublicationEligibilityPolicy(article('moderate'), fingerprint, bundle(), base).eligible, false);
  assert.equal(evaluatePublicationEligibilityPolicy(article('moderate'), fingerprint, bundle(), [...base, review('safety', 'same-reviewer')]).eligible, true);
  const elevatedSame = evaluatePublicationEligibilityPolicy(article('elevated'), fingerprint, bundle(), [...base, review('safety', 'same-reviewer')]);
  assert.equal(elevatedSame.eligible, false);
  assert.ok(elevatedSame.reasons.some((reason) => reason.includes('independent reviewer')));
  assert.equal(evaluatePublicationEligibilityPolicy(article('elevated'), fingerprint, bundle(), [...base, review('safety', 'independent-reviewer')]).eligible, true);
});

test('revoked approvals and version/fingerprint mismatches do not count', () => {
  const revoked = review('editorial', 'editor-a', { revokedAt: '2026-10-24T13:00:00Z', revocationReason: 'Withdrawn by reviewer.' });
  const wrongVersion = review('editorial', 'editor-b', { contentVersion: 2 });
  const wrongFingerprint = review('editorial', 'editor-c', { fingerprint: 'b'.repeat(64) });
  const result = evaluatePublicationEligibilityPolicy(article(), fingerprint, bundle(), [revoked, wrongVersion, wrongFingerprint, review('evidence', 'evidence-a')]);
  assert.equal(result.eligible, false);
  assert.ok(result.reasons.includes('missing active editorial approval'));
});

test('malformed matching records never count as approvals or publication decisions', () => {
  const malformedReview = review('editorial', 'editor-a', { decidedAt: 'not-a-date' });
  const malformedDecision = decision('publish', { reason: '' });
  assert.equal(deriveEditorialState(article(), fingerprint, [malformedReview]), 'in-review');
  assert.equal(publicationState(article(), fingerprint, [malformedDecision]), 'unpublished');
});

test('publishing requires a deliberate valid decision after eligibility', () => {
  const records = { reviews: [review('editorial', 'editor-a'), review('evidence', 'evidence-a')], publicationDecisions: [] };
  assert.equal(publicationState(article(), fingerprint, records.publicationDecisions), 'unpublished');
  assert.equal(evaluatePublicationDecisionPolicy(decision('publish'), article(), fingerprint, bundle(), records).allowed, true);
  assert.equal(evaluatePublicationDecisionPolicy(decision('publish', { contentVersion: 2 }), article(), fingerprint, bundle(), records).allowed, false);
});

test('withdrawal is preserved and prevents republishing the exact revision', () => {
  const records = {
    reviews: [review('editorial', 'editor-a'), review('evidence', 'evidence-a')],
    publicationDecisions: [decision('publish'), decision('withdraw')],
  };
  assert.equal(publicationState(article(), fingerprint, records.publicationDecisions), 'withdrawn');
  const eligibility = evaluatePublicationEligibilityPolicy(article(), fingerprint, bundle(), records.reviews, records.publicationDecisions);
  assert.equal(eligibility.eligible, false);
  assert.ok(eligibility.reasons.some((reason) => reason.includes('cannot be republished')));
});

test('blocking source and evidence conditions prevent publication', () => {
  const reviews = [review('editorial', 'editor-a'), review('evidence', 'evidence-a')];
  const placeholder = { ...source(), kind: 'placeholder', sourceType: 'unresolved', bibliographic: { authors: [], publisher: null, publicationDate: null, url: null, identifiers: [] }, availability: { status: 'unknown', notices: [] }, standing: { status: 'unassessed', notices: [] } };
  assert.equal(evaluatePublicationEligibilityPolicy(article(), fingerprint, { sources: [placeholder], checks: [] }, reviews).eligible, false);
  assert.equal(evaluatePublicationEligibilityPolicy({ ...article(), claimAssessments: [{ claimId: 'claim-a', status: 'unassessed' }] }, fingerprint, bundle(), reviews).eligible, false);
});

test('editorial record validation preserves reasons and rejects duplicate identities', () => {
  const records = { reviews: [review('editorial', 'editor-a')], publicationDecisions: [decision('publish')] };
  assert.equal(validateEditorialRecords(records).valid, true);
  assert.equal(validateEditorialRecords({ reviews: [records.reviews[0], records.reviews[0]], publicationDecisions: [] }).valid, false);
  assert.equal(validateEditorialRecords({ reviews: [{ ...records.reviews[0], reason: '' }], publicationDecisions: [] }).valid, false);
});

test('later reviewer decisions supersede earlier decisions deterministically', () => {
  const records = [
    review('editorial', 'editor-a'),
    review('editorial', 'editor-a', {
      id: 'review-editorial-changes', decision: 'changes-requested',
      decidedAt: '2026-10-24T13:00:00Z', reason: 'Changes required.',
    }),
    review('editorial', 'editor-b', { decidedAt: '2026-10-24T14:00:00Z' }),
    review('evidence', 'evidence-a'),
  ];
  const result = evaluatePublicationEligibilityPolicy(article(), fingerprint, bundle(), records);
  assert.equal(result.eligible, false);
  assert.ok(result.reasons.some((reason) => reason.includes('outstanding editorial changes')));
});

test('review ambiguity uses normalized instants across fractional and offset forms', () => {
  for (const equivalent of ['2026-10-24T12:00:00.000Z', '2026-10-24T08:00:00-04:00']) {
    for (const reviews of [
      [review('editorial', 'editor-a'), review('editorial', 'editor-a', {
        id: 'review-equivalent', decision: 'changes-requested', decidedAt: equivalent,
      })],
      [review('editorial', 'editor-a', {
        id: 'review-equivalent', decision: 'changes-requested', decidedAt: equivalent,
      }), review('editorial', 'editor-a')],
    ]) {
      const result = validateEditorialRecords({ reviews, publicationDecisions: [] });
      assert.equal(result.valid, false);
      assert.ok(result.errors.some((error) => error.includes('ambiguous decision ordering')));
    }
  }
});

test('review timestamps reject impossible dates, invalid components, and invalid revocation order', () => {
  for (const decidedAt of [
    '2026-02-29T12:00:00Z',
    '2024-02-30T12:00:00Z',
    '2026-10-24T24:00:00Z',
    '2026-10-24T12:60:00Z',
    '2026-10-24T12:00:60Z',
    '2026-10-24T12:00:00+24:00',
  ]) {
    assert.equal(validateEditorialRecords({ reviews: [review('editorial', 'editor-a', { decidedAt })], publicationDecisions: [] }).valid, false, decidedAt);
  }
  assert.equal(
    validateEditorialRecords({ reviews: [review('editorial', 'editor-a', { decidedAt: '2024-02-29T23:59:59-05:00' })], publicationDecisions: [] }).valid,
    true,
  );
  assert.equal(
    validateEditorialRecords({ reviews: [review('editorial', 'editor-a', { revokedAt: '2026-10-24T11:00:00Z', revocationReason: 'Invalid chronology.' })], publicationDecisions: [] }).valid,
    false,
  );
});