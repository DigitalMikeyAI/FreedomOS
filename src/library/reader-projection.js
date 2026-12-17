/** Central publication-aware projection for every reader-facing catalog query. */

import { authorizePublication } from './authorization.js';
import { Catalog } from './catalog.js';
import {
  activeApprovals,
  deriveEditorialState,
  publicationState,
  validateEditorialRecords,
} from './editorial.js';
import {
  validateEvidenceBundle,
  validateVerificationHistory,
  effectiveVerificationChecks,
  sourceRevisionKey,
} from './evidence.js';
import { fingerprintArticle } from './integrity.js';

function compareDecisions(left, right) {
  return Date.parse(left.decidedAt) - Date.parse(right.decidedAt) || left.id.localeCompare(right.id);
}

function expectedReviewedDate(article, fingerprint, reviews) {
  const approvals = activeApprovals(article, fingerprint, reviews);
  const latest = approvals.reduce(
    (current, record) => !current || Date.parse(record.decidedAt) > Date.parse(current.decidedAt)
      ? record
      : current,
    null,
  );
  return latest ? latest.decidedAt.slice(0, 10) : null;
}

function exactDecisions(article, fingerprint, decisions) {
  return decisions
    .filter((record) =>
      record?.articleId === article.id &&
      record.contentVersion === article.contentVersion &&
      record.policyVersion === article.reviewPolicyVersion &&
      record.fingerprint === fingerprint,
    )
    .sort(compareDecisions);
}

function unavailable(status, reasons = []) {
  return Object.freeze({ status, reasons: Object.freeze([...new Set(reasons)]) });
}

/**
 * Resolve a source reference to its authoritative record from the evidence bundle.
 * Returns null if the source is not found in the registry.
 */
function resolveSourceReference(ref, sourceRegistry) {
  if (!ref || typeof ref !== 'object') return null;
  return (
    sourceRegistry?.find(
      (s) => s?.id === ref.sourceId && s?.revision === ref.sourceRevision,
    ) ?? null
  );
}

/**
 * Given an article and its evidence bundle, derive authoritative source metadata
 * backed by the verification checks. This replaces blind usage of article.sources
 * which is compatibility metadata not covered by the publication fingerprint.
 */
function derivePublicSources(article, evidenceBundle) {
  if (!Array.isArray(article?.sourceReferences)) return [];
  const sourceRegistry = evidenceBundle?.sources ?? [];
  const results = [];
  for (const ref of article.sourceReferences) {
    const source = resolveSourceReference(ref, sourceRegistry);
    if (!source) continue;
    const checks = effectiveVerificationChecks(source, evidenceBundle);
    const hasPass = checks.some((c) => c.result === 'passed' && !c.revokedAt);
    results.push({
      title: source.title ?? '',
      author: source.bibliographic?.authors?.join(', ') || null,
      url: source.bibliographic?.url ?? null,
      verification: hasPass ? 'verified' : 'pending-verification',
    });
  }
  return results;
}

/**
 * Build the sole reader projection. The full collection is validated once, and
 * public inclusion is decided only by authorizePublication().
 */
export async function createReaderProjection({ articles, evidenceBundle, editorialRecords }) {
  const reviews = Array.isArray(editorialRecords?.reviews) ? editorialRecords.reviews : [];
  const declaredAssessmentReviewIds = Array.isArray(articles)
    ? articles.flatMap((article) =>
        Array.isArray(article?.claimAssessments)
          ? article.claimAssessments.flatMap((assessment) =>
              Array.isArray(assessment?.reviewRecordIds) ? assessment.reviewRecordIds : [],
            )
          : [],
      )
    : [];
  const reviewRecordIds = [
    ...new Set([...reviews.map((record) => record?.id).filter(Boolean), ...declaredAssessmentReviewIds]),
  ];
  const editorialCatalog = new Catalog(articles, { evidenceBundle, reviewRecordIds });
  const publicArticles = [];
  const availabilityBySlug = new Map();
  const sourcesBySlug = new Map();

  const editorialValidation = validateEditorialRecords(editorialRecords);
  const evidenceValidation = validateEvidenceBundle(evidenceBundle);
  const historyValidation = validateVerificationHistory(evidenceBundle);
  const sharedErrors = [
    ...editorialValidation.errors,
    ...evidenceValidation.errors,
    ...historyValidation.errors,
  ];

  for (const article of editorialCatalog.all()) {
    if (sharedErrors.length > 0) {
      availabilityBySlug.set(article.slug, unavailable('authorization-failed', sharedErrors));
      continue;
    }

    let fingerprint;
    try {
      fingerprint = await fingerprintArticle(article, evidenceBundle);
    } catch (error) {
      availabilityBySlug.set(
        article.slug,
        unavailable('authorization-failed', [
          `fingerprint failed closed: ${error instanceof Error ? error.message : String(error)}`,
        ]),
      );
      continue;
    }

    const derivedReviewStatus = deriveEditorialState(article, fingerprint, reviews);
    const derivedPublicationStatus = publicationState(
      article,
      fingerprint,
      editorialRecords.publicationDecisions,
    );
    const reviewedDate = derivedReviewStatus === 'reviewed'
      ? expectedReviewedDate(article, fingerprint, reviews)
      : null;
    const stateErrors = [];
    if (article.reviewStatus !== derivedReviewStatus) {
      stateErrors.push('stored editorial state does not match the exact review history');
    }
    if (article.publicationStatus !== derivedPublicationStatus) {
      stateErrors.push('stored publication state does not match the exact decision history');
    }
    if (article.lastReviewedDate !== reviewedDate) {
      stateErrors.push('stored review date does not match the exact approval history');
    }
    if (stateErrors.length > 0) {
      availabilityBySlug.set(article.slug, unavailable('authorization-failed', stateErrors));
      continue;
    }

    const decisions = exactDecisions(article, fingerprint, editorialRecords.publicationDecisions ?? []);
    const latestDecision = decisions.at(-1) ?? null;

    // Populates sourcesBySlug for all articles (draft and published) from the authoritative registry.
    // This ensures preview mode displays registry-derived sources, not compatibility metadata
    // from article.sources, which is not covered by the publication fingerprint.
    sourcesBySlug.set(article.slug, derivePublicSources(article, evidenceBundle));

    if (!latestDecision) {
      availabilityBySlug.set(article.slug, unavailable('unpublished'));
      continue;
    }

    // Repair 2: Validate withdrawal decisions require a prior publication of the exact
    // article revision. We check authorization first, but for withdrawals we need
    // special handling to ensure withdrawal notices appear even if subsequent
    // authorization would fail due to stale editorial records.
    const isWithdrawal = latestDecision.decision === 'withdraw';
    const priorDecisions = decisions.slice(0, -1); // All decisions except the latest

    // For withdrawal decisions, we must validate they target a legitimately
    // published revision. Invalid withdrawals (wrong fingerprint/version/policy)
    // should fail authorization, not be treated as valid withdrawals.
    if (isWithdrawal) {
      // Check for prior publication of exact article revision
      const priorPublish = priorDecisions.find(
        (record) =>
          record.decision === 'publish' &&
          record.articleId === article.id &&
          record.contentVersion === article.contentVersion &&
          record.fingerprint === latestDecision.fingerprint &&
          record.policyVersion === article.reviewPolicyVersion &&
          Date.parse(record.decidedAt) < Date.parse(latestDecision.decidedAt),
      );
      if (!priorPublish) {
        // Invalid withdrawal: no matching prior publication
        availabilityBySlug.set(
          article.slug,
          unavailable('authorization-failed', ['withdrawal requires a prior publication of the exact article revision']),
        );
        continue;
      }
      // Valid withdrawal - notice must persist even if later checks fail
      availabilityBySlug.set(article.slug, unavailable('withdrawn'));
      continue;
    }

    const articleAtDecision = {
      ...article,
      reviewStatus: derivedReviewStatus,
      lastReviewedDate: reviewedDate,
      publicationStatus: publicationState(article, fingerprint, priorDecisions),
    };
    const authorization = await authorizePublication({
      article: articleAtDecision,
      evidenceBundle,
      editorialRecords: { reviews, publicationDecisions: priorDecisions },
      decision: latestDecision,
      expectedFingerprint: latestDecision.fingerprint,
    });

    if (!authorization.allowed) {
      availabilityBySlug.set(
        article.slug,
        unavailable('authorization-failed', authorization.reasons),
      );
      continue;
    }
    if (derivedPublicationStatus !== 'published') {
      availabilityBySlug.set(article.slug, unavailable('authorization-failed'));
      continue;
    }

    // Repair 1: Public sources are already set above from authoritative registry records.
    // The sourcesBySlug contains only information genuinely supported by the authorized
    // source revision and current verification standing.
    publicArticles.push(article);
    availabilityBySlug.set(article.slug, unavailable('published'));
  }

  return Object.freeze({
    publicCatalog: new Catalog(publicArticles, { validate: false }),
    editorialCatalog,
    availabilityBySlug,
    sourcesBySlug,
  });
}
