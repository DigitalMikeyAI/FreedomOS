/** Tests for source, claim, evidence-link, and assessment contracts. */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  evidenceLinkQualifies,
  validateArticleEvidence,
  validateEvidenceBundle,
  validateSourceRecord,
  validateVerificationHistory,
} from '../src/library/evidence.js';

function source(overrides = {}) {
  return {
    id: 'soil-guide', revision: 1, kind: 'source', sourceType: 'extension-guidance',
    title: 'Soil Guide', provenance: { description: 'Publisher catalog and document.' },
    bibliographic: { authors: ['A. Expert'], publisher: 'Extension', publicationDate: '2025', url: 'https://example.test/soil', identifiers: ['doc-1'] },
    limitations: ['Regional guidance.'], availability: { status: 'available', notices: [] },
    standing: { status: 'clear', notices: [] }, traditionalKnowledge: null, ...overrides,
  };
}
function check(overrides = {}) {
  return {
    id: 'check-soil-guide', sourceId: 'soil-guide', sourceRevision: 1,
    checkType: 'content-match', result: 'passed', checkedBy: 'reviewer-a',
    checkedAt: '2026-10-24T12:00:00Z', notes: 'The cited passage was checked.', ...overrides,
  };
}
function article(overrides = {}) {
  return {
    content: [{ id: 'content-001', type: 'paragraph', text: 'Soil contains mineral particles.' }],
    traditionalMethods: [], modernMethods: [], safetyConsiderations: [],
    claims: [{ id: 'claim-001', blockId: 'content-001', statement: 'Soil contains mineral particles.', traditionalKnowledge: null }],
    evidenceLinks: [{ id: 'evidence-001', claimId: 'claim-001', sourceId: 'soil-guide', sourceRevision: 1, relationship: 'supports', notes: 'Direct support.' }],
    claimAssessments: [{ claimId: 'claim-001', status: 'supported', assessedBy: 'reviewer-b', assessedAt: '2026-10-24T13:00:00Z', rationale: 'Supported by the cited source.', reviewRecordIds: ['assessment-review-001'] }],
    ...overrides,
  };
}

test('valid real source revision and exact successful check validate and qualify', () => {
  const bundle = { sources: [source()], checks: [check()] };
  assert.equal(validateEvidenceBundle(bundle).valid, true);
  assert.equal(evidenceLinkQualifies(article().evidenceLinks[0], bundle), true);
});

test('unresolved placeholders validate but never qualify as verified evidence', () => {
  const placeholder = source({
    kind: 'placeholder', sourceType: 'unresolved',
    bibliographic: { authors: [], publisher: null, publicationDate: null, url: null, identifiers: [] },
    availability: { status: 'unknown', notices: [] }, standing: { status: 'unassessed', notices: [] },
  });
  assert.equal(validateSourceRecord(placeholder).valid, true);
  assert.equal(evidenceLinkQualifies(article().evidenceLinks[0], { sources: [placeholder], checks: [] }), false);
  const invalid = validateEvidenceBundle({ sources: [placeholder], checks: [check()] });
  assert.equal(invalid.valid, false);
  assert.ok(invalid.errors.some((error) => error.includes('placeholder sources cannot')));
});

test('duplicate source revisions, check IDs, and dangling checks are rejected', () => {
  assert.equal(validateEvidenceBundle({ sources: [source(), source()], checks: [] }).valid, false);
  assert.equal(validateEvidenceBundle({ sources: [source()], checks: [check(), check()] }).valid, false);
  assert.equal(validateEvidenceBundle({ sources: [], checks: [check()] }).valid, false);
});

test('invalid source checks cannot qualify', () => {
  for (const bad of [
    check({ sourceRevision: 2 }),
    check({ checkedAt: 'yesterday' }),
    check({ checkType: 'automatic-trust' }),
  ]) {
    const bundle = { sources: [source()], checks: [bad] };
    assert.equal(validateEvidenceBundle(bundle).valid, false);
    assert.equal(evidenceLinkQualifies(article().evidenceLinks[0], bundle), false);
  }
  const inconclusive = check({ result: 'inconclusive' });
  const bundle = { sources: [source()], checks: [inconclusive] };
  assert.equal(validateEvidenceBundle(bundle).valid, true);
  assert.equal(evidenceLinkQualifies(article().evidenceLinks[0], bundle), false);
});

test('claim, block, source, and assessment-review dangling references are rejected', () => {
  const bundle = { sources: [source()], checks: [check()] };
  const result = validateArticleEvidence(
    article({
      claims: [{ id: 'claim-001', blockId: 'missing-block', statement: 'Claim.', traditionalKnowledge: null }],
      evidenceLinks: [{ id: 'evidence-001', claimId: 'missing-claim', sourceId: 'missing-source', sourceRevision: 1, relationship: 'supports', notes: 'No.' }],
    }),
    bundle,
    [],
  );
  assert.equal(result.valid, false);
  assert.ok(result.errors.some((error) => error.includes('unknown block')));
  assert.ok(result.errors.some((error) => error.includes('unknown claim')));
  assert.ok(result.errors.some((error) => error.includes('unknown source revision')));
  assert.ok(result.errors.some((error) => error.includes('unknown assessment review')));
});

test('duplicate claims and contradictory relationships are rejected', () => {
  const base = article();
  const result = validateArticleEvidence({
    ...base,
    claims: [base.claims[0], base.claims[0]],
    evidenceLinks: [
      base.evidenceLinks[0],
      { ...base.evidenceLinks[0], id: 'evidence-002', relationship: 'contradicts' },
    ],
  }, { sources: [source()], checks: [check()] }, ['assessment-review-001']);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some((error) => error.includes('duplicate identity')));
  assert.ok(result.errors.some((error) => error.includes('both support and contradict')));
});

test('contradictory relationships are rejected in every ordering with contextual links between them', () => {
  const base = article();
  const supports = base.evidenceLinks[0];
  const contradicts = { ...supports, id: 'evidence-002', relationship: 'contradicts' };
  const contextualizes = { ...supports, id: 'evidence-003', relationship: 'contextualizes' };
  for (const links of [
    [supports, contextualizes, contradicts],
    [contradicts, contextualizes, supports],
    [contextualizes, supports, contradicts],
    [contextualizes, contradicts, supports],
  ]) {
    const result = validateArticleEvidence(
      { ...base, evidenceLinks: links },
      { sources: [source()], checks: [check()] },
      ['assessment-review-001'],
    );
    assert.equal(result.valid, false);
    assert.ok(result.errors.some((error) => error.includes('cannot both support and contradict')));
  }
});

test('later failed check supersedes the earlier successful check of the same type', () => {
  const bundle = {
    sources: [source()],
    checks: [
      check(),
      check({ id: 'check-failed-later', result: 'failed', checkedAt: '2026-10-24T13:00:00Z' }),
    ],
  };
  assert.equal(validateEvidenceBundle(bundle).valid, true);
  assert.equal(evidenceLinkQualifies(article().evidenceLinks[0], bundle), false);
});

test('verification ambiguity uses normalized instants across fractional and offset forms', () => {
  for (const equivalent of ['2026-10-24T12:00:00.000Z', '2026-10-24T08:00:00-04:00']) {
    for (const checks of [
      [check(), check({ id: 'check-equivalent', result: 'failed', checkedAt: equivalent })],
      [check({ id: 'check-equivalent', result: 'failed', checkedAt: equivalent }), check()],
    ]) {
      const result = validateVerificationHistory({ sources: [source()], checks });
      assert.equal(result.valid, false);
      assert.ok(result.errors.some((error) => error.includes('ambiguous ordering')));
    }
  }
});

test('an explicitly revoked successful check remains history but no longer qualifies', () => {
  const revoked = check({
    revokedAt: '2026-10-24T13:00:00Z',
    revocationReason: 'The verification conclusion was withdrawn.',
  });
  const bundle = { sources: [source()], checks: [revoked] };
  assert.equal(validateEvidenceBundle(bundle).valid, true);
  assert.equal(evidenceLinkQualifies(article().evidenceLinks[0], bundle), false);
  assert.equal(
    validateEvidenceBundle({
      sources: [source()],
      checks: [check({ revokedAt: '2026-10-24T11:00:00Z', revocationReason: 'Invalid chronology.' })],
    }).valid,
    false,
  );
});

test('verification timestamps reject impossible dates and invalid clock or offset components', () => {
  for (const checkedAt of [
    '2026-02-29T12:00:00Z',
    '2024-02-30T12:00:00Z',
    '2026-10-24T24:00:00Z',
    '2026-10-24T12:60:00Z',
    '2026-10-24T12:00:60Z',
    '2026-10-24T12:00:00+24:00',
    '2026-10-24T12:00:00+05:60',
  ]) {
    assert.equal(validateEvidenceBundle({ sources: [source()], checks: [check({ checkedAt })] }).valid, false, checkedAt);
  }
  assert.equal(
    validateEvidenceBundle({ sources: [source()], checks: [check({ checkedAt: '2024-02-29T23:59:59-05:00' })] }).valid,
    true,
  );
});

test('traditional knowledge requires explicit attribution/sharing metadata without efficacy claims', () => {
  const valid = source({
    sourceType: 'traditional-knowledge',
    traditionalKnowledge: {
      attributionStatus: 'identified', attributedTo: 'Example community',
      provenanceContext: 'Recorded with the identified community.', sharingStatus: 'restricted',
      sharingRestrictions: ['Do not redistribute ceremonial details.'], permissionStatement: null,
      efficacyEstablished: false,
    },
  });
  assert.equal(validateSourceRecord(valid).valid, true);
  const invalid = validateSourceRecord({
    ...valid,
    traditionalKnowledge: { ...valid.traditionalKnowledge, efficacyEstablished: true },
  });
  assert.equal(invalid.valid, false);
});

test('traditional-knowledge metadata is validated on every source classification', () => {
  const metadata = {
    attributionStatus: 'identified', attributedTo: 'Example community', provenanceContext: null,
    sharingStatus: 'unknown', sharingRestrictions: [], permissionStatement: null,
    efficacyEstablished: false,
  };
  const result = validateSourceRecord(source({ sourceType: 'oral-history', traditionalKnowledge: metadata }));
  assert.equal(result.valid, true);
});

test('evidence qualification requires permitted sharing and never treats restricted permission text as an override', () => {
  const link = { ...article().evidenceLinks[0], relationship: 'derived-from' };
  const metadata = {
    attributionStatus: 'identified', attributedTo: 'Example community',
    provenanceContext: 'Recorded with the identified community.',
    sharingStatus: 'restricted',
    sharingRestrictions: ['Internal community circulation only. No public redistribution.'],
    permissionStatement: 'Permission is limited to internal community circulation.',
    efficacyEstablished: false,
  };
  const restricted = source({ sourceType: 'book', traditionalKnowledge: metadata });
  assert.equal(evidenceLinkQualifies(link, { sources: [restricted], checks: [check()] }), false);

  const permitted = source({
    sourceType: 'book',
    traditionalKnowledge: {
      ...metadata,
      sharingStatus: 'permitted',
      sharingRestrictions: [],
      permissionStatement: 'The community explicitly permits public redistribution.',
    },
  });
  assert.equal(evidenceLinkQualifies(link, { sources: [permitted], checks: [check()] }), true);
});

test('standalone validators return errors for null nested records instead of throwing', () => {
  const bundle = { sources: [null], checks: [check()] };
  assert.doesNotThrow(() => validateEvidenceBundle(bundle));
  assert.equal(validateEvidenceBundle(bundle).valid, false);
  assert.doesNotThrow(() => validateArticleEvidence(
    article({ sourceReferences: [null] }),
    { sources: [source()], checks: [check()] },
    ['assessment-review-001'],
  ));
  assert.equal(validateArticleEvidence(
    article({ sourceReferences: [null] }),
    { sources: [source()], checks: [check()] },
    ['assessment-review-001'],
  ).valid, false);
});

test('blocking standing or availability conditions prevent evidence qualification', () => {
  for (const blocked of [
    source({ standing: { status: 'retracted', notices: [] } }),
    source({ availability: { status: 'unavailable', notices: [] } }),
  ]) {
    assert.equal(evidenceLinkQualifies(article().evidenceLinks[0], { sources: [blocked], checks: [check()] }), false);
  }
});