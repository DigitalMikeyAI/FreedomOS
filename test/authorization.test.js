/** Integration tests for the authoritative publication boundary. */
import test from 'node:test';
import assert from 'node:assert/strict';

import { authorizePublication } from '../src/library/authorization.js';
import { fingerprintArticle } from '../src/library/integrity.js';

function source(overrides = {}) {
  return {
    id: 'soil-source',
    revision: 1,
    kind: 'source',
    sourceType: 'extension-guidance',
    title: 'Verified Soil Source',
    provenance: { description: 'Publisher copy inspected directly.' },
    bibliographic: {
      authors: ['A. Expert'],
      publisher: 'Public Extension',
      publicationDate: '2025',
      url: 'https://example.test/soil',
      identifiers: ['soil-1'],
    },
    limitations: ['Regional guidance.'],
    availability: { status: 'available', notices: [] },
    standing: { status: 'clear', notices: [] },
    traditionalKnowledge: null,
    ...overrides,
  };
}

function check(overrides = {}) {
  return {
    id: 'check-content-match',
    sourceId: 'soil-source',
    sourceRevision: 1,
    checkType: 'content-match',
    result: 'passed',
    checkedBy: 'checker-a',
    checkedAt: '2026-10-20T10:00:00Z',
    notes: 'The exact cited content supports the claim.',
    ...overrides,
  };
}

function article(overrides = {}) {
  return {
    schemaVersion: 2,
    id: 'soil-basics',
    slug: 'soil-basics',
    title: 'Soil Basics',
    summary: 'A complete low-risk publication fixture.',
    primaryCategory: 'Land & Ecology',
    categories: ['Land & Ecology'],
    tags: ['soil'],
    topic: 'Soil Basics',
    experienceLevel: 'beginner',
    learningObjectives: ['Understand a basic soil fact.'],
    content: [{ id: 'soil-composition', type: 'paragraph', text: 'Soil contains mineral particles.' }],
    traditionalMethods: [],
    modernMethods: [],
    safetyConsiderations: [{ id: 'soil-safety', type: 'paragraph', text: 'Wash hands after handling soil.' }],
    sourceReferences: [{ sourceId: 'soil-source', sourceRevision: 1 }],
    claims: [{
      id: 'soil-mineral-claim',
      blockId: 'soil-composition',
      statement: 'Soil contains mineral particles.',
      traditionalKnowledge: null,
    }],
    evidenceLinks: [{
      id: 'soil-mineral-evidence',
      claimId: 'soil-mineral-claim',
      sourceId: 'soil-source',
      sourceRevision: 1,
      relationship: 'supports',
      notes: 'Direct content support.',
    }],
    claimAssessments: [{
      claimId: 'soil-mineral-claim',
      status: 'supported',
      assessedBy: 'evidence-reviewer',
      assessedAt: '2026-10-21T09:00:00Z',
      rationale: 'The exact source revision directly supports the claim.',
      reviewRecordIds: ['review-evidence'],
    }],
    safetyClassification: {
      riskLevel: 'low',
      actionability: 'non-actionable',
      domainTags: ['soil'],
      rationale: 'General educational content with basic hygiene guidance.',
      assessedBy: 'safety-assessor',
      assessedAt: '2026-10-21T08:00:00Z',
    },
    relatedArticleIds: [],
    relatedToolIds: [],
    contentVersion: 1,
    reviewPolicyVersion: 'knowledge-integrity-v1',
    reviewStatus: 'reviewed',
    lastReviewedDate: '2026-10-22',
    publicationStatus: 'unpublished',
    ...overrides,
  };
}

function review(scope, reviewerRef, fingerprint, overrides = {}) {
  return {
    id: `review-${scope}`,
    articleId: 'soil-basics',
    contentVersion: 1,
    fingerprint,
    policyVersion: 'knowledge-integrity-v1',
    scope,
    decision: 'approved',
    reviewerRef,
    decidedAt: '2026-10-22T12:00:00Z',
    reason: `${scope} review approved.`,
    revokedAt: null,
    revocationReason: null,
    ...overrides,
  };
}

function decision(fingerprint, overrides = {}) {
  return {
    id: 'decision-publish',
    articleId: 'soil-basics',
    contentVersion: 1,
    fingerprint,
    policyVersion: 'knowledge-integrity-v1',
    decision: 'publish',
    decidedBy: 'publisher-a',
    decidedAt: '2026-10-23T12:00:00Z',
    reason: 'All publication requirements are satisfied.',
    ...overrides,
  };
}

async function validScenario() {
  const evidenceBundle = { sources: [source()], checks: [check()] };
  const record = article();
  const fingerprint = await fingerprintArticle(record, evidenceBundle);
  const editorialRecords = {
    reviews: [
      review('editorial', 'editor-a', fingerprint),
      review('evidence', 'evidence-reviewer', fingerprint),
    ],
    publicationDecisions: [],
  };
  return { article: record, evidenceBundle, editorialRecords, decision: decision(fingerprint), fingerprint };
}

async function bindScenarioFingerprint(scenario) {
  scenario.fingerprint = await fingerprintArticle(scenario.article, scenario.evidenceBundle);
  scenario.editorialRecords.reviews = scenario.editorialRecords.reviews.map((record) => ({
    ...record,
    fingerprint: scenario.fingerprint,
  }));
  scenario.decision = { ...scenario.decision, fingerprint: scenario.fingerprint };
  return scenario;
}

test('authoritative boundary allows a genuinely valid low-risk publication', async () => {
  const scenario = await validScenario();
  const result = await authorizePublication({ ...scenario, expectedFingerprint: scenario.fingerprint });
  assert.equal(result.allowed, true, result.reasons.join('\n'));
  assert.equal(result.fingerprint, scenario.fingerprint);
});

test('full schema failure blocks final authorization', async () => {
  const scenario = await validScenario();
  scenario.article = { ...scenario.article, title: '' };
  const result = await authorizePublication(scenario);
  assert.equal(result.allowed, false);
  assert.ok(result.reasons.some((reason) => reason.includes('title')));
});

test('supporting evidence source omitted from sourceReferences blocks final authorization', async () => {
  const scenario = await validScenario();
  scenario.article = { ...scenario.article, sourceReferences: [] };
  const result = await authorizePublication(scenario);
  assert.equal(result.allowed, false);
  assert.ok(result.reasons.some((reason) => reason.includes('must be declared in sourceReferences')));
});

test('blocking condition on an evidence-linked supporting source prevents publication', async () => {
  const scenario = await validScenario();
  scenario.evidenceBundle = {
    ...scenario.evidenceBundle,
    sources: [source({ standing: { status: 'concern', notices: [] } })],
  };
  const result = await authorizePublication(scenario);
  assert.equal(result.allowed, false);
  assert.ok(result.reasons.some((reason) => reason.includes('blocking standing')), result.reasons.join('\n'));
});

test('later failed content-match check supersedes success and invalidates approval basis', async () => {
  const scenario = await validScenario();
  scenario.evidenceBundle = {
    ...scenario.evidenceBundle,
    checks: [
      check(),
      check({
        id: 'check-content-match-failed',
        result: 'failed',
        checkedAt: '2026-10-23T08:00:00Z',
        notes: 'The cited content does not support the claim after re-checking.',
      }),
    ],
  };
  const result = await authorizePublication({ ...scenario, expectedFingerprint: scenario.fingerprint });
  assert.equal(result.allowed, false);
  assert.ok(result.reasons.some((reason) => reason.includes('stored fingerprint')), result.reasons.join('\n'));
  assert.ok(result.reasons.some((reason) => reason.includes('lacks qualifying supporting evidence')), result.reasons.join('\n'));
});

test('later changes-requested supersedes the same reviewer approval', async () => {
  const scenario = await validScenario();
  scenario.editorialRecords.reviews.push(review('editorial', 'editor-a', scenario.fingerprint, {
    id: 'review-editorial-changes',
    decision: 'changes-requested',
    decidedAt: '2026-10-23T08:00:00Z',
    reason: 'The introduction needs correction.',
  }));
  const result = await authorizePublication(scenario);
  assert.equal(result.allowed, false);
  assert.ok(result.reasons.some((reason) => reason.includes('stored reviewStatus')));
});

test('outstanding reviewer changes block even when another reviewer approves the same scope', async () => {
  const scenario = await validScenario();
  scenario.editorialRecords.reviews.push(
    review('editorial', 'editor-a', scenario.fingerprint, {
      id: 'review-editorial-changes', decision: 'changes-requested',
      decidedAt: '2026-10-23T08:00:00Z', reason: 'Correction required.',
    }),
    review('editorial', 'editor-b', scenario.fingerprint, {
      id: 'review-editorial-editor-b', decidedAt: '2026-10-23T09:00:00Z',
    }),
  );
  const result = await authorizePublication(scenario);
  assert.equal(result.allowed, false);
  assert.ok(result.reasons.some((reason) => reason.includes('outstanding editorial changes')), result.reasons.join('\n'));
});

test('revoked approval and ambiguous review ordering block final authorization', async () => {
  const revoked = await validScenario();
  revoked.editorialRecords.reviews[0] = {
    ...revoked.editorialRecords.reviews[0],
    revokedAt: '2026-10-23T08:00:00Z',
    revocationReason: 'Approval withdrawn.',
  };
  assert.equal((await authorizePublication(revoked)).allowed, false);

  const ambiguous = await validScenario();
  ambiguous.editorialRecords.reviews.push(review('editorial', 'editor-a', ambiguous.fingerprint, {
    id: 'review-editorial-same-time',
    decision: 'changes-requested',
    reason: 'Conflicting decision at the same instant.',
  }));
  const result = await authorizePublication(ambiguous);
  assert.equal(result.allowed, false);
  assert.ok(result.reasons.some((reason) => reason.includes('ambiguous decision ordering')));
});

test('equal-instant review conflicts are rejected through authorization in every input order', async () => {
  for (const equivalent of ['2026-10-22T12:00:00.000Z', '2026-10-22T08:00:00-04:00']) {
    for (const reverse of [false, true]) {
      const scenario = await validScenario();
      const conflict = review('editorial', 'editor-a', scenario.fingerprint, {
        id: 'review-editorial-equivalent',
        decision: 'changes-requested',
        decidedAt: equivalent,
        reason: 'Conflicting decision at the same instant.',
      });
      const original = scenario.editorialRecords.reviews[0];
      scenario.editorialRecords.reviews = [
        ...(reverse ? [conflict, original] : [original, conflict]),
        scenario.editorialRecords.reviews[1],
      ];
      const result = await authorizePublication(scenario);
      assert.equal(result.allowed, false);
      assert.ok(result.reasons.some((reason) => reason.includes('ambiguous decision ordering')));
    }
  }
});

test('equal-instant verification conflicts are rejected through authorization in every input order', async () => {
  for (const equivalent of ['2026-10-20T10:00:00.000Z', '2026-10-20T06:00:00-04:00']) {
    for (const reverse of [false, true]) {
      const scenario = await validScenario();
      const conflict = check({
        id: 'check-content-match-equivalent',
        result: 'failed',
        checkedAt: equivalent,
        notes: 'Conflicting check at the same instant.',
      });
      scenario.evidenceBundle.checks = reverse ? [conflict, check()] : [check(), conflict];
      const result = await authorizePublication(scenario);
      assert.equal(result.allowed, false);
      assert.ok(result.reasons.some((reason) => reason.includes('ambiguous ordering')));
    }
  }
});

test('traditional-knowledge documentation requires permission and is not efficacy support', async () => {
  const scenario = await validScenario();
  const traditionalSource = source({
    sourceType: 'traditional-knowledge',
    traditionalKnowledge: {
      attributionStatus: 'identified',
      attributedTo: 'Documented source community',
      provenanceContext: 'Recorded with the source community in the cited work.',
      sharingStatus: 'restricted',
      sharingRestrictions: ['No republication without permission.'],
      permissionStatement: null,
      efficacyEstablished: false,
    },
  });
  scenario.evidenceBundle = { sources: [traditionalSource], checks: [check()] };
  scenario.article = {
    ...scenario.article,
    claims: [{
      ...scenario.article.claims[0],
      traditionalKnowledge: {
        attributionStatus: 'identified',
        attributedTo: 'Documented source community',
        provenanceContext: 'The claim is documented in the identified source context.',
        sharingStatus: 'restricted',
        sharingRestrictions: ['No republication without permission.'],
        permissionStatement: null,
        efficacyEstablished: false,
      },
    }],
  };
  const result = await authorizePublication(scenario);
  assert.equal(result.allowed, false);
  assert.ok(result.reasons.some((reason) => reason.includes('sharing permission')), result.reasons.join('\n'));
  assert.ok(result.reasons.some((reason) => reason.includes('lacks qualifying supporting evidence')), result.reasons.join('\n'));
});

test('traditional-knowledge permission and provenance checks are independent of efficacy', async () => {
  const scenario = await validScenario();
  scenario.evidenceBundle.sources = [source({
    sourceType: 'traditional-knowledge',
    traditionalKnowledge: {
      attributionStatus: 'identified', attributedTo: 'Documented source community',
      provenanceContext: null, sharingStatus: 'permitted', sharingRestrictions: [],
      permissionStatement: 'The community permitted republication.', efficacyEstablished: false,
    },
  })];
  scenario.article.evidenceLinks = scenario.article.evidenceLinks.map((link) => ({
    ...link,
    relationship: 'derived-from',
  }));
  await bindScenarioFingerprint(scenario);
  const result = await authorizePublication(scenario);
  assert.equal(result.allowed, false);
  assert.ok(result.reasons.some((reason) => reason.includes('redistribution permission')));
});

test('restricted traditional-knowledge sharing is denied for every reported source type', async () => {
  for (const sourceType of ['traditional-knowledge', 'oral-history', 'book', 'other']) {
    for (const permissionStatement of [
      'Permission is limited to internal community circulation.',
      null,
    ]) {
      const scenario = await validScenario();
      scenario.evidenceBundle.sources = [source({
        sourceType,
        traditionalKnowledge: {
          attributionStatus: 'identified', attributedTo: 'Documented source community',
          provenanceContext: `Recorded provenance for the ${sourceType} source.`,
          sharingStatus: 'restricted',
          sharingRestrictions: ['Internal community circulation only. No public redistribution.'],
          permissionStatement, efficacyEstablished: false,
        },
      })];
      scenario.article.evidenceLinks = scenario.article.evidenceLinks.map((link) => ({
        ...link,
        relationship: 'derived-from',
      }));
      await bindScenarioFingerprint(scenario);
      const result = await authorizePublication(scenario);
      assert.equal(result.allowed, false, `${sourceType}: ${result.reasons.join('\n')}`);
      assert.ok(
        result.reasons.some((reason) => reason.includes('redistribution permission')),
        `${sourceType}: ${result.reasons.join('\n')}`,
      );
    }
  }
});

test('unknown traditional-knowledge sharing status is denied', async () => {
  const scenario = await validScenario();
  scenario.evidenceBundle.sources = [source({
    sourceType: 'book',
    traditionalKnowledge: {
      attributionStatus: 'identified', attributedTo: 'Documented source community',
      provenanceContext: 'The book identifies the originating community.',
      sharingStatus: 'unknown', sharingRestrictions: [],
      permissionStatement: 'A statement exists but its public scope is unknown.', efficacyEstablished: false,
    },
  })];
  scenario.article.evidenceLinks = scenario.article.evidenceLinks.map((link) => ({
    ...link,
    relationship: 'derived-from',
  }));
  await bindScenarioFingerprint(scenario);
  const result = await authorizePublication(scenario);
  assert.equal(result.allowed, false);
  assert.ok(result.reasons.some((reason) => reason.includes('redistribution permission')));
});

test('permitted traditional-knowledge sharing can publish with complete metadata', async () => {
  const scenario = await validScenario();
  scenario.evidenceBundle.sources = [source({
    sourceType: 'oral-history',
    traditionalKnowledge: {
      attributionStatus: 'identified', attributedTo: 'Documented source community',
      provenanceContext: 'Recorded in an identified oral-history interview.',
      sharingStatus: 'permitted', sharingRestrictions: [],
      permissionStatement: 'The source community explicitly permits public redistribution.',
      efficacyEstablished: false,
    },
  })];
  scenario.article.evidenceLinks = scenario.article.evidenceLinks.map((link) => ({
    ...link,
    relationship: 'derived-from',
  }));
  await bindScenarioFingerprint(scenario);
  const result = await authorizePublication(scenario);
  assert.equal(result.allowed, true, result.reasons.join('\n'));
});

test('direct support does not turn traditional attribution into scientific evidence', async () => {
  const scenario = await validScenario();
  scenario.evidenceBundle.sources = [source({
    sourceType: 'book',
    traditionalKnowledge: {
      attributionStatus: 'identified', attributedTo: 'Documented source community',
      provenanceContext: 'The book identifies the originating community.',
      sharingStatus: 'permitted', sharingRestrictions: [],
      permissionStatement: 'The source community explicitly permits public redistribution.',
      efficacyEstablished: false,
    },
  })];
  await bindScenarioFingerprint(scenario);
  const result = await authorizePublication(scenario);
  assert.equal(result.allowed, false);
  assert.ok(result.reasons.some((reason) => reason.includes('lacks qualifying supporting evidence')));
});

test('withdrawal succeeds after approval revocation and prevents republishing the exact revision', async () => {
  const scenario = await validScenario();
  assert.equal((await authorizePublication(scenario)).allowed, true);
  scenario.editorialRecords.publicationDecisions.push(scenario.decision);
  scenario.editorialRecords.reviews[0] = {
    ...scenario.editorialRecords.reviews[0],
    revokedAt: '2026-10-24T08:00:00Z',
    revocationReason: 'Approval withdrawn after publication.',
  };
  const withdrawal = decision(scenario.fingerprint, {
    id: 'decision-withdraw', decision: 'withdraw', decidedAt: '2026-10-24T12:00:00Z',
    reason: 'Withdraw the exact published revision.',
  });
  const withdrawn = await authorizePublication({ ...scenario, decision: withdrawal });
  assert.equal(withdrawn.allowed, true, withdrawn.reasons.join('\n'));

  scenario.editorialRecords.publicationDecisions.push(withdrawal);
  scenario.article = { ...scenario.article, reviewStatus: 'in-review', lastReviewedDate: null, publicationStatus: 'withdrawn' };
  const republish = await authorizePublication({
    ...scenario,
    decision: decision(scenario.fingerprint, { id: 'decision-republish', decidedAt: '2026-10-25T12:00:00Z' }),
  });
  assert.equal(republish.allowed, false);
  assert.ok(republish.reasons.some((reason) => reason.includes('cannot be republished')));
});

test('withdrawal succeeds after newly discovered unsafe evidence without current publish eligibility', async () => {
  const scenario = await validScenario();
  scenario.editorialRecords.publicationDecisions.push(scenario.decision);
  scenario.evidenceBundle.sources = [source({ standing: { status: 'retracted', notices: [] } })];
  scenario.evidenceBundle.checks.push(check({
    id: 'check-content-match-unsafe', result: 'failed', checkedAt: '2026-10-24T09:00:00Z',
    notes: 'New evidence invalidates the prior support.',
  }));
  const withdrawal = decision(scenario.fingerprint, {
    id: 'decision-withdraw-unsafe', decision: 'withdraw', decidedAt: '2026-10-24T12:00:00Z',
    reason: 'Withdraw because newly discovered evidence is unsafe.',
  });
  const result = await authorizePublication({ ...scenario, decision: withdrawal });
  assert.equal(result.allowed, true, result.reasons.join('\n'));
});

test('withdrawal rejects unrelated and never-published revisions', async () => {
  const scenario = await validScenario();
  for (const candidate of [
    decision(scenario.fingerprint, { id: 'decision-withdraw-never', decision: 'withdraw' }),
    decision(scenario.fingerprint, {
      id: 'decision-withdraw-unrelated', decision: 'withdraw', articleId: 'other-article',
    }),
  ]) {
    const result = await authorizePublication({ ...scenario, decision: candidate });
    assert.equal(result.allowed, false);
    assert.ok(result.reasons.some((reason) => reason.includes('withdrawal')));
  }
});

test('prospective publication decisions cannot reuse IDs or introduce contradictory history', async () => {
  const duplicateReview = await validScenario();
  duplicateReview.decision = { ...duplicateReview.decision, id: 'review-editorial' };
  let result = await authorizePublication(duplicateReview);
  assert.equal(result.allowed, false);
  assert.ok(result.reasons.some((reason) => reason.includes('duplicate decision id')));

  const duplicateDecision = await validScenario();
  duplicateDecision.editorialRecords.publicationDecisions.push(duplicateDecision.decision);
  result = await authorizePublication({ ...duplicateDecision, article: { ...duplicateDecision.article, publicationStatus: 'published' } });
  assert.equal(result.allowed, false);
  assert.ok(result.reasons.some((reason) => reason.includes('duplicate decision id')));

  const contradiction = await validScenario();
  contradiction.editorialRecords.publicationDecisions.push(contradiction.decision);
  contradiction.decision = decision(contradiction.fingerprint, {
    id: 'decision-withdraw-same-instant', decision: 'withdraw',
  });
  result = await authorizePublication(contradiction);
  assert.equal(result.allowed, false);
  assert.ok(result.reasons.some((reason) => reason.includes('contradictory decisions')));
});

test('stored review/publication states and supplied fingerprint must match derived state', async () => {
  const scenario = await validScenario();
  scenario.article = { ...scenario.article, publicationStatus: 'published' };
  const result = await authorizePublication({ ...scenario, expectedFingerprint: 'f'.repeat(64) });
  assert.equal(result.allowed, false);
  assert.ok(result.reasons.some((reason) => reason.includes('stored fingerprint')));
  assert.ok(result.reasons.some((reason) => reason.includes('stored publicationStatus')));
});

test('claim assessment reviews must be exact evidence reviews for the approved revision', async () => {
  const scenario = await validScenario();
  scenario.editorialRecords.reviews[1] = {
    ...scenario.editorialRecords.reviews[1],
    scope: 'editorial',
  };
  const result = await authorizePublication(scenario);
  assert.equal(result.allowed, false);
  assert.ok(result.reasons.some((reason) => reason.includes('is not an exact evidence review')));
});

test('malformed nested collections fail closed with structured reasons', async () => {
  const scenario = await validScenario();
  for (const [label, mutation] of [
    ['null source with check', { evidenceBundle: { sources: [null], checks: [check()] } }],
    ['object sourceReferences', { article: { ...scenario.article, sourceReferences: {} } }],
    ['null source reference', { article: { ...scenario.article, sourceReferences: [null] } }],
    ['null claim', { article: { ...scenario.article, claims: [null] } }],
    ['null evidence link', { article: { ...scenario.article, evidenceLinks: [null] } }],
    ['null assessment', { article: { ...scenario.article, claimAssessments: [null] } }],
    ['object reviews', { editorialRecords: { reviews: {}, publicationDecisions: [] } }],
  ]) {
    const result = await authorizePublication({ ...scenario, ...mutation });
    assert.equal(result.allowed, false);
    assert.ok(result.reasons.length > 0);
    assert.ok(
      !result.reasons.some((reason) => reason.startsWith('authorization failed closed:')),
      `${label}: ${result.reasons.join('\n')}`,
    );
  }
});