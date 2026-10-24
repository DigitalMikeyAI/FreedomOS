/** Authoritative fail-closed public publication authorization. */

import {
  activeApprovals,
  deriveEditorialState,
  evaluatePublicationDecisionPolicy,
  evaluatePublicationEligibilityPolicy,
  publicationState,
  validateEditorialRecords,
  validatePublicationDecision,
} from './editorial.js';
import {
  validateArticleEvidence,
  validateEvidenceBundle,
  validateVerificationHistory,
} from './evidence.js';
import { fingerprintArticle } from './integrity.js';
import { validateArticle } from './schema.js';
import { compareIsoDateTimes } from './validation.js';

/**
 * Validate every contract, derive the exact fingerprint and effective state,
 * reject stored-state inconsistencies, and evaluate one deliberate decision.
 */
export async function authorizePublication({
  article,
  evidenceBundle,
  editorialRecords,
  decision,
  expectedFingerprint = null,
} = {}) {
  const reasons = [];
  try {
    const editorialValidation = validateEditorialRecords(editorialRecords);
    if (!editorialValidation.valid) reasons.push(...editorialValidation.errors);
    const decisionValidation = validatePublicationDecision(decision);
    if (!decisionValidation.valid) reasons.push(...decisionValidation.errors);
    if (decisionValidation.valid && editorialValidation.valid) {
      const prospectiveRecords = {
        reviews: editorialRecords.reviews,
        publicationDecisions: [...editorialRecords.publicationDecisions, decision],
      };
      const prospectiveValidation = validateEditorialRecords(prospectiveRecords);
      if (!prospectiveValidation.valid) reasons.push(...prospectiveValidation.errors);
    }
    if (decisionValidation.valid && decision.decision === 'withdraw') {
      const historicalPublication = editorialRecords?.publicationDecisions?.find(
        (record) =>
          record.decision === 'publish' &&
          record.articleId === decision.articleId &&
          record.contentVersion === decision.contentVersion &&
          record.fingerprint === decision.fingerprint &&
          record.policyVersion === decision.policyVersion &&
          compareIsoDateTimes(record.decidedAt, decision.decidedAt) < 0,
      );
      if (!historicalPublication) {
        reasons.push('withdrawal requires an earlier publication of the exact article revision');
      }
      if (
        decision.articleId !== article?.id ||
        decision.contentVersion !== article?.contentVersion ||
        decision.policyVersion !== article?.reviewPolicyVersion
      ) {
        reasons.push('withdrawal does not target this article revision and policy');
      }
      if (reasons.length > 0) return blocked(reasons, decision.fingerprint ?? null);
      return { allowed: true, reasons: [], fingerprint: decision.fingerprint };
    }

    const evidenceValidation = validateEvidenceBundle(evidenceBundle);
    if (!evidenceValidation.valid) reasons.push(...evidenceValidation.errors);
    const historyValidation = validateVerificationHistory(evidenceBundle);
    if (!historyValidation.valid) reasons.push(...historyValidation.errors);
    const reviewIds = Array.isArray(editorialRecords?.reviews)
      ? editorialRecords.reviews.map((record) => record?.id).filter(Boolean)
      : [];
    const articleValidation = validateArticle(article, { evidenceBundle, reviewRecordIds: reviewIds });
    if (!articleValidation.valid) reasons.push(...articleValidation.errors);
    const relationshipValidation = validateArticleEvidence(article, evidenceBundle, reviewIds);
    if (!relationshipValidation.valid) reasons.push(...relationshipValidation.errors);
    if (reasons.length > 0) return blocked(reasons, null);

    const fingerprint = await fingerprintArticle(article, evidenceBundle);
    if (expectedFingerprint !== null && expectedFingerprint !== fingerprint) {
      reasons.push('stored fingerprint does not match the exact article content');
    }
    const reviewsById = new Map(editorialRecords.reviews.map((record) => [record.id, record]));
    for (const assessment of article.claimAssessments) {
      for (const reviewId of assessment.reviewRecordIds) {
        const review = reviewsById.get(reviewId);
        if (
          !review ||
          review.scope !== 'evidence' ||
          review.articleId !== article.id ||
          review.contentVersion !== article.contentVersion ||
          review.fingerprint !== fingerprint ||
          review.policyVersion !== article.reviewPolicyVersion
        ) {
          reasons.push(
            `claim assessment ${assessment.claimId} review ${reviewId} is not an exact evidence review for this revision`,
          );
        }
      }
    }

    const derivedReviewStatus = deriveEditorialState(article, fingerprint, editorialRecords.reviews);
    const derivedPublicationStatus = publicationState(
      article,
      fingerprint,
      editorialRecords.publicationDecisions,
    );
    if (article.reviewStatus !== derivedReviewStatus) {
      reasons.push(`stored reviewStatus ${article.reviewStatus} conflicts with derived ${derivedReviewStatus}`);
    }
    if (article.publicationStatus !== derivedPublicationStatus) {
      reasons.push(
        `stored publicationStatus ${article.publicationStatus} conflicts with derived ${derivedPublicationStatus}`,
      );
    }
    if (article.reviewStatus === 'reviewed') {
      const latestApproval = activeApprovals(article, fingerprint, editorialRecords.reviews).reduce(
        (latest, record) =>
          !latest || compareIsoDateTimes(record.decidedAt, latest.decidedAt) > 0 ? record : latest,
        null,
      );
      if (!latestApproval || article.lastReviewedDate !== latestApproval.decidedAt.slice(0, 10)) {
        reasons.push('lastReviewedDate conflicts with the effective approval history');
      }
    }
    const eligibility = evaluatePublicationEligibilityPolicy(
      article,
      fingerprint,
      evidenceBundle,
      editorialRecords.reviews,
      editorialRecords.publicationDecisions,
    );
    reasons.push(...eligibility.reasons);
    if (reasons.length > 0) return blocked(reasons, fingerprint);

    const result = evaluatePublicationDecisionPolicy(
      decision,
      article,
      fingerprint,
      evidenceBundle,
      editorialRecords,
    );
    return { ...result, fingerprint };
  } catch (error) {
    return blocked(
      [`authorization failed closed: ${error instanceof Error ? error.message : String(error)}`],
      null,
    );
  }
}

function blocked(reasons, fingerprint) {
  return { allowed: false, reasons: [...new Set(reasons)], fingerprint };
}