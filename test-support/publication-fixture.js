import { fingerprintArticle } from '../src/library/integrity.js';

export function verifiedSource(overrides = {}) {
  return {
    id: 'reader-source', revision: 1, kind: 'source', sourceType: 'extension-guidance',
    title: 'Reader Projection Source',
    provenance: { description: 'The publisher copy was inspected directly.' },
    bibliographic: {
      authors: ['A. Reviewer'], publisher: 'Public Extension', publicationDate: '2026',
      url: 'https://example.test/reader-source', identifiers: ['reader-source-1'],
    },
    limitations: ['General educational guidance.'],
    availability: { status: 'available', notices: [] },
    standing: { status: 'clear', notices: [] }, traditionalKnowledge: null, ...overrides,
  };
}

export function verificationCheck(overrides = {}) {
  return {
    id: 'reader-content-check', sourceId: 'reader-source', sourceRevision: 1,
    checkType: 'content-match', result: 'passed', checkedBy: 'source-checker',
    checkedAt: '2026-10-20T10:00:00Z',
    notes: 'The exact source revision supports the article claim.', ...overrides,
  };
}

export function publicationArticle(overrides = {}) {
  return {
    schemaVersion: 2, id: 'published-reader-article', slug: 'published-reader-article',
    title: 'Published Reader Article',
    summary: 'A genuinely authorized article used to test the reader projection.',
    primaryCategory: 'Land & Ecology', categories: ['Land & Ecology'],
    tags: ['reader', 'soil'], topic: 'Reader Safety', experienceLevel: 'beginner',
    learningObjectives: ['Understand the publication-aware reader boundary.'],
    content: [{ id: 'reader-content', type: 'paragraph', text: 'Authorized reader body text.' }],
    traditionalMethods: [], modernMethods: [],
    safetyConsiderations: [{ id: 'reader-safety', type: 'paragraph', text: 'Use this fixture only for testing.' }],
    sourceReferences: [{ sourceId: 'reader-source', sourceRevision: 1 }],
    claims: [{ id: 'reader-claim', blockId: 'reader-content', statement: 'Authorized reader body text.', traditionalKnowledge: null }],
    evidenceLinks: [{
      id: 'reader-evidence', claimId: 'reader-claim', sourceId: 'reader-source',
      sourceRevision: 1, relationship: 'supports', notes: 'Direct support from the exact source revision.',
    }],
    claimAssessments: [{
      claimId: 'reader-claim', status: 'supported', assessedBy: 'evidence-reviewer',
      assessedAt: '2026-10-21T09:00:00Z', rationale: 'The exact revision directly supports the claim.',
      reviewRecordIds: ['reader-review-evidence'],
    }],
    safetyClassification: {
      riskLevel: 'low', actionability: 'non-actionable', domainTags: ['soil'],
      rationale: 'General educational content with no actionable procedure.',
      assessedBy: 'safety-assessor', assessedAt: '2026-10-21T08:00:00Z',
    },
    sources: [{
      title: 'Reader Projection Source', author: 'A. Reviewer',
      url: 'https://example.test/reader-source', verification: 'verified',
    }],
    relatedArticleIds: [], relatedToolIds: [], contentVersion: 1,
    reviewPolicyVersion: 'knowledge-integrity-v1', reviewStatus: 'reviewed',
    lastReviewedDate: '2026-10-22', publicationStatus: 'published', ...overrides,
  };
}

function review(scope, reviewerRef, fingerprint) {
  return {
    id: `reader-review-${scope}`, articleId: 'published-reader-article', contentVersion: 1,
    fingerprint, policyVersion: 'knowledge-integrity-v1', scope, decision: 'approved',
    reviewerRef, decidedAt: '2026-10-22T12:00:00Z',
    reason: `${scope} review approved for the exact revision.`, revokedAt: null, revocationReason: null,
  };
}

function decision(kind, fingerprint) {
  return {
    id: `reader-decision-${kind}`, articleId: 'published-reader-article', contentVersion: 1,
    fingerprint, policyVersion: 'knowledge-integrity-v1', decision: kind,
    decidedBy: 'reader-publisher',
    decidedAt: kind === 'publish' ? '2026-10-23T12:00:00Z' : '2026-10-24T12:00:00Z',
    reason: kind === 'publish' ? 'All publication requirements are satisfied.' : 'The exact published revision is withdrawn.',
  };
}

export async function publishedScenario() {
  const evidenceBundle = { sources: [verifiedSource()], checks: [verificationCheck()] };
  const article = publicationArticle();
  const fingerprint = await fingerprintArticle(article, evidenceBundle);
  const editorialRecords = {
    reviews: [review('editorial', 'editor-reviewer', fingerprint), review('evidence', 'evidence-reviewer', fingerprint)],
    publicationDecisions: [decision('publish', fingerprint)],
  };
  return { articles: [article], evidenceBundle, editorialRecords, fingerprint };
}

export async function withdrawnScenario() {
  const scenario = await publishedScenario();
  scenario.articles = [{ ...scenario.articles[0], publicationStatus: 'withdrawn' }];
  scenario.editorialRecords.publicationDecisions.push(decision('withdraw', scenario.fingerprint));
  return scenario;
}