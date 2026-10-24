/** Pure editorial-review and publication eligibility rules. */

import {
  evidenceLinkQualifies,
  referencedSourceRevisionKeys,
  sourceRevisionKey,
} from './evidence.js';
import { compareIsoDateTimes, isIsoDateTime, normalizedIsoInstant } from './validation.js';

export const EDITORIAL_STATES = Object.freeze(['draft', 'in-review', 'reviewed']);
export const PUBLICATION_STATES = Object.freeze(['unpublished', 'published', 'withdrawn']);
export const REVIEW_SCOPES = Object.freeze(['editorial', 'evidence', 'safety']);
export const REVIEW_DECISIONS = Object.freeze(['approved', 'changes-requested']);
export const PUBLICATION_DECISIONS = Object.freeze(['publish', 'withdraw']);
export const RISK_LEVELS = Object.freeze(['unassessed', 'low', 'moderate', 'elevated', 'high']);
export const ACTIONABILITY = Object.freeze(['unassessed', 'non-actionable', 'actionable']);

const ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const FINGERPRINT_RE = /^[a-f0-9]{64}$/;

function isObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function isId(value) {
  return isNonEmptyString(value) && ID_RE.test(value);
}

function exactRevision(record, article, fingerprint) {
  return (
    record.articleId === article.id &&
    record.contentVersion === article.contentVersion &&
    record.fingerprint === fingerprint &&
    record.policyVersion === article.reviewPolicyVersion
  );
}

export function validateSafetyClassification(safety, path = 'safetyClassification') {
  const errors = [];
  if (!isObject(safety)) return { valid: false, errors: [`${path}: must be an object`] };
  if (!RISK_LEVELS.includes(safety.riskLevel)) errors.push(`${path}.riskLevel: invalid risk level`);
  if (!ACTIONABILITY.includes(safety.actionability)) {
    errors.push(`${path}.actionability: invalid actionability`);
  }
  if (!Array.isArray(safety.domainTags) || !safety.domainTags.every(isId)) {
    errors.push(`${path}.domainTags: must be an array of lowercase kebab-case tags`);
  }
  if (!isNonEmptyString(safety.rationale)) errors.push(`${path}.rationale: required explanation`);
  if (safety.assessedBy !== null && !isNonEmptyString(safety.assessedBy)) {
    errors.push(`${path}.assessedBy: must be a contributor reference or null`);
  }
  if (safety.assessedAt !== null && !isIsoDateTime(safety.assessedAt)) {
    errors.push(`${path}.assessedAt: must be an ISO UTC timestamp or null`);
  }
  if (safety.riskLevel === 'unassessed') {
    if (safety.actionability !== 'unassessed') {
      errors.push(`${path}: unassessed risk requires unassessed actionability`);
    }
    if (safety.assessedBy !== null || safety.assessedAt !== null) {
      errors.push(`${path}: unassessed safety cannot name an assessor or assessment time`);
    }
  } else if (!safety.assessedBy || !safety.assessedAt || safety.actionability === 'unassessed') {
    errors.push(`${path}: assessed safety requires assessor, time, and assessed actionability`);
  }
  return { valid: errors.length === 0, errors };
}

export function validateReviewRecord(record, path = 'reviewRecord') {
  const errors = [];
  if (!isObject(record)) return { valid: false, errors: [`${path}: must be an object`] };
  if (!isId(record.id)) errors.push(`${path}.id: required review id`);
  if (!isId(record.articleId)) errors.push(`${path}.articleId: required article id`);
  if (!Number.isInteger(record.contentVersion) || record.contentVersion < 1) {
    errors.push(`${path}.contentVersion: must be a positive integer`);
  }
  if (!FINGERPRINT_RE.test(record.fingerprint ?? '')) {
    errors.push(`${path}.fingerprint: must be a lowercase SHA-256 hex digest`);
  }
  if (!isId(record.policyVersion)) errors.push(`${path}.policyVersion: required policy version`);
  if (!REVIEW_SCOPES.includes(record.scope)) errors.push(`${path}.scope: invalid review scope`);
  if (!REVIEW_DECISIONS.includes(record.decision)) errors.push(`${path}.decision: invalid decision`);
  if (!isNonEmptyString(record.reviewerRef)) errors.push(`${path}.reviewerRef: required contributor reference`);
  if (!isIsoDateTime(record.decidedAt)) errors.push(`${path}.decidedAt: required ISO UTC timestamp`);
  if (!isNonEmptyString(record.reason)) errors.push(`${path}.reason: required explanation`);
  if (record.revokedAt !== null && !isIsoDateTime(record.revokedAt)) {
    errors.push(`${path}.revokedAt: must be an ISO UTC timestamp or null`);
  }
  if (record.revocationReason !== null && !isNonEmptyString(record.revocationReason)) {
    errors.push(`${path}.revocationReason: must be a non-empty string or null`);
  }
  if ((record.revokedAt === null) !== (record.revocationReason === null)) {
    errors.push(`${path}: revokedAt and revocationReason must be set together`);
  }
  if (
    isIsoDateTime(record.decidedAt) &&
    isIsoDateTime(record.revokedAt) &&
    compareIsoDateTimes(record.revokedAt, record.decidedAt) <= 0
  ) {
    errors.push(`${path}.revokedAt: must be later than decidedAt`);
  }
  return { valid: errors.length === 0, errors };
}

export function validatePublicationDecision(record, path = 'publicationDecision') {
  const errors = [];
  if (!isObject(record)) return { valid: false, errors: [`${path}: must be an object`] };
  if (!isId(record.id)) errors.push(`${path}.id: required publication decision id`);
  if (!isId(record.articleId)) errors.push(`${path}.articleId: required article id`);
  if (!Number.isInteger(record.contentVersion) || record.contentVersion < 1) {
    errors.push(`${path}.contentVersion: must be a positive integer`);
  }
  if (!FINGERPRINT_RE.test(record.fingerprint ?? '')) {
    errors.push(`${path}.fingerprint: must be a lowercase SHA-256 hex digest`);
  }
  if (!isId(record.policyVersion)) errors.push(`${path}.policyVersion: required policy version`);
  if (!PUBLICATION_DECISIONS.includes(record.decision)) {
    errors.push(`${path}.decision: invalid publication decision`);
  }
  if (!isNonEmptyString(record.decidedBy)) errors.push(`${path}.decidedBy: required contributor reference`);
  if (!isIsoDateTime(record.decidedAt)) errors.push(`${path}.decidedAt: required ISO UTC timestamp`);
  if (!isNonEmptyString(record.reason)) errors.push(`${path}.reason: required explanation`);
  return { valid: errors.length === 0, errors };
}

export function validateEditorialRecords(records) {
  const errors = [];
  if (!isObject(records)) return { valid: false, errors: ['editorialRecords: must be an object'] };
  const reviews = Array.isArray(records.reviews) ? records.reviews : [];
  const publicationDecisions = Array.isArray(records.publicationDecisions)
    ? records.publicationDecisions
    : [];
  if (!Array.isArray(records.reviews)) errors.push('editorialRecords.reviews: must be an array');
  if (!Array.isArray(records.publicationDecisions)) {
    errors.push('editorialRecords.publicationDecisions: must be an array');
  }
  reviews.forEach((record, index) => errors.push(...validateReviewRecord(record, `reviews[${index}]`).errors));
  publicationDecisions.forEach((record, index) => {
    errors.push(...validatePublicationDecision(record, `publicationDecisions[${index}]`).errors);
  });
  const seen = new Set();
  for (const [label, entries] of [
    ['reviews', reviews],
    ['publicationDecisions', publicationDecisions],
  ]) {
    entries.forEach((record, index) => {
      if (record?.id && seen.has(record.id)) errors.push(`${label}[${index}]: duplicate decision id "${record.id}"`);
      if (record?.id) seen.add(record.id);
    });
  }
  const reviewOrdering = new Set();
  for (const review of reviews) {
    if (!validateReviewRecord(review).valid) continue;
    const key = [
      review.articleId,
      review.contentVersion,
      review.fingerprint,
      review.policyVersion,
      review.scope,
      review.reviewerRef,
      normalizedIsoInstant(review.decidedAt),
    ].join('|');
    if (reviewOrdering.has(key)) errors.push(`reviews: ambiguous decision ordering for ${key}`);
    reviewOrdering.add(key);
  }
  for (const withdrawal of publicationDecisions.filter(
    (record) => validatePublicationDecision(record).valid && record.decision === 'withdraw',
  )) {
    const priorPublication = publicationDecisions.some(
      (record) =>
        validatePublicationDecision(record).valid &&
        record.decision === 'publish' &&
        record.articleId === withdrawal.articleId &&
        record.contentVersion === withdrawal.contentVersion &&
        record.fingerprint === withdrawal.fingerprint &&
        record.policyVersion === withdrawal.policyVersion &&
        compareIsoDateTimes(record.decidedAt, withdrawal.decidedAt) < 0,
    );
    if (!priorPublication) {
      errors.push(`publicationDecisions: withdrawal ${withdrawal.id} requires an earlier publication of the exact revision`);
    }
  }
  const publicationOrdering = new Map();
  for (const record of publicationDecisions) {
    if (!validatePublicationDecision(record).valid) continue;
    const key = [
      record.articleId,
      record.contentVersion,
      record.fingerprint,
      record.policyVersion,
      normalizedIsoInstant(record.decidedAt),
    ].join('|');
    const existing = publicationOrdering.get(key);
    if (existing && existing.decision !== record.decision) {
      errors.push(`publicationDecisions: contradictory decisions at the same instant for ${key}`);
    }
    publicationOrdering.set(key, record);
  }
  return { valid: errors.length === 0, errors };
}

export function requiredReviewScopes(safetyClassification) {
  if (!safetyClassification || safetyClassification.riskLevel === 'unassessed') return [];
  return ['moderate', 'elevated', 'high'].includes(safetyClassification.riskLevel)
    ? ['editorial', 'evidence', 'safety']
    : ['editorial', 'evidence'];
}

export function activeApprovals(article, fingerprint, reviewRecords) {
  return effectiveReviewDecisions(article, fingerprint, reviewRecords).filter(
    (record) => record.decision === 'approved' && record.revokedAt === null,
  );
}

export function effectiveReviewDecisions(article, fingerprint, reviewRecords) {
  if (!Array.isArray(reviewRecords)) return [];
  const effective = new Map();
  for (const record of reviewRecords) {
    if (!validateReviewRecord(record).valid || !exactRevision(record, article, fingerprint)) continue;
    const key = `${record.scope}|${record.reviewerRef}`;
    const current = effective.get(key);
    if (!current || compareIsoDateTimes(record.decidedAt, current.decidedAt) > 0) {
      effective.set(key, record);
    }
  }
  return [...effective.values()].sort(
    (left, right) => compareIsoDateTimes(left.decidedAt, right.decidedAt) || left.id.localeCompare(right.id),
  );
}

export function deriveEditorialState(article, fingerprint, reviewRecords) {
  const matching = (reviewRecords ?? []).filter((record) => exactRevision(record, article, fingerprint));
  if (matching.length === 0) return 'draft';
  const required = requiredReviewScopes(article.safetyClassification);
  const approvals = activeApprovals(article, fingerprint, reviewRecords);
  if (required.length > 0 && required.every((scope) => approvals.some((record) => record.scope === scope))) {
    return 'reviewed';
  }
  return 'in-review';
}

function blockingSourceConditions(article, evidenceBundle) {
  const reasons = [];
  for (const key of referencedSourceRevisionKeys(article)) {
    const source = (evidenceBundle.sources ?? []).find(
      (candidate) => sourceRevisionKey(candidate?.id, candidate?.revision) === key,
    );
    if (!source) {
      reasons.push(`missing source revision ${key}`);
      continue;
    }
    if (source.kind === 'placeholder') reasons.push(`source ${source.id} is unresolved`);
    if (source.availability.status === 'unavailable') reasons.push(`source ${source.id} is unavailable`);
    if (['concern', 'retracted'].includes(source.standing.status)) {
      reasons.push(`source ${source.id} has blocking standing ${source.standing.status}`);
    }
    if (Array.isArray(source.availability?.notices) && source.availability.notices.some((notice) => notice?.blocking)) {
      reasons.push(`source ${source.id} has a blocking availability notice`);
    }
    if (Array.isArray(source.standing?.notices) && source.standing.notices.some((notice) => notice?.blocking)) {
      reasons.push(`source ${source.id} has a blocking standing notice`);
    }
    if (source.traditionalKnowledge && !traditionalKnowledgeIsPublishable(source.traditionalKnowledge)) {
      reasons.push(`source ${source.id} lacks resolved attribution and applicable redistribution permission`);
    }
  }
  return reasons;
}

export function publicationState(article, fingerprint, publicationDecisions) {
  const matching = (publicationDecisions ?? []).filter(
    (record) => validatePublicationDecision(record).valid && exactRevision(record, article, fingerprint),
  );
  if (matching.some((record) => record.decision === 'withdraw')) return 'withdrawn';
  if (matching.some((record) => record.decision === 'publish')) return 'published';
  return 'unpublished';
}

export function evaluatePublicationEligibilityPolicy(
  article,
  fingerprint,
  evidenceBundle,
  reviewRecords = [],
  publicationDecisions = [],
) {
  const reasons = [];
  const safety = article.safetyClassification;
  if (!safety || safety.riskLevel === 'unassessed' || safety.actionability === 'unassessed') {
    reasons.push('safety classification is unassessed');
  }
  if (safety?.riskLevel === 'high' && safety.actionability === 'actionable') {
    reasons.push('high-risk actionable procedures remain unpublished in milestone 0.2');
  }
  if ((article.claimAssessments ?? []).some((assessment) => assessment.status !== 'supported')) {
    reasons.push('all claims must have supported assessments');
  }
  for (const claim of article.claims ?? []) {
    if (claim.traditionalKnowledge && !traditionalKnowledgeIsPublishable(claim.traditionalKnowledge)) {
      reasons.push(`claim ${claim.id} lacks resolved attribution and applicable traditional-knowledge sharing permission`);
    }
    const links = (article.evidenceLinks ?? []).filter((link) => link.claimId === claim.id);
    if (!links.some((link) => evidenceLinkQualifies(link, evidenceBundle))) {
      reasons.push(`claim ${claim.id} lacks qualifying supporting evidence`);
    }
  }
  reasons.push(...blockingSourceConditions(article, evidenceBundle));

  const required = requiredReviewScopes(safety);
  const approvals = activeApprovals(article, fingerprint, reviewRecords);
  for (const record of effectiveReviewDecisions(article, fingerprint, reviewRecords)) {
    if (record.decision === 'changes-requested' && record.revokedAt === null) {
      reasons.push(`outstanding ${record.scope} changes requested by ${record.reviewerRef}`);
    }
  }
  for (const scope of required) {
    if (!approvals.some((record) => record.scope === scope)) reasons.push(`missing active ${scope} approval`);
  }
  if (['elevated', 'high'].includes(safety?.riskLevel)) {
    const safetyReviewers = new Set(
      approvals.filter((record) => record.scope === 'safety').map((record) => record.reviewerRef),
    );
    const otherReviewers = new Set(
      approvals.filter((record) => record.scope !== 'safety').map((record) => record.reviewerRef),
    );
    const independent = [...safetyReviewers].some((reviewer) => !otherReviewers.has(reviewer));
    if (!independent) reasons.push('elevated-risk safety approval requires an independent reviewer');
  }
  if (publicationState(article, fingerprint, publicationDecisions) === 'withdrawn') {
    reasons.push('this exact article revision was withdrawn and cannot be republished');
  }
  return {
    eligible: reasons.length === 0,
    reasons: [...new Set(reasons)],
    requiredScopes: required,
    approvalIds: approvals.map((record) => record.id),
  };
}

export function evaluatePublicationDecisionPolicy(
  decision,
  article,
  fingerprint,
  evidenceBundle,
  records,
) {
  const validation = validatePublicationDecision(decision);
  if (!validation.valid) return { allowed: false, reasons: validation.errors };
  if (!exactRevision(decision, article, fingerprint)) {
    return { allowed: false, reasons: ['publication decision does not match the exact article revision'] };
  }
  if (decision.decision === 'withdraw') {
    const published = records.publicationDecisions.some(
      (record) =>
        validatePublicationDecision(record).valid &&
        record.decision === 'publish' &&
        exactRevision(record, article, fingerprint) &&
        compareIsoDateTimes(record.decidedAt, decision.decidedAt) < 0,
    );
    return published
      ? { allowed: true, reasons: [] }
      : { allowed: false, reasons: ['withdrawal requires an earlier publication of the exact article revision'] };
  }
  const eligibility = evaluatePublicationEligibilityPolicy(
    article,
    fingerprint,
    evidenceBundle,
    records.reviews,
    records.publicationDecisions,
  );
  return { allowed: eligibility.eligible, reasons: eligibility.reasons };
}

function traditionalKnowledgeIsPublishable(metadata) {
  return Boolean(
    metadata?.attributionStatus === 'identified' &&
      metadata.attributedTo &&
      metadata.provenanceContext &&
      metadata.sharingStatus === 'permitted' &&
      metadata.permissionStatement,
  );
}