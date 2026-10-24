/** FreedomOS knowledge evidence contracts and validation. */

import { compareIsoDateTimes, isIsoDateTime, normalizedIsoInstant } from './validation.js';

export const SOURCE_RECORD_KINDS = Object.freeze(['source', 'placeholder']);
export const SOURCE_TYPES = Object.freeze([
  'book',
  'journal-article',
  'government-guidance',
  'extension-guidance',
  'standard',
  'dataset',
  'website',
  'oral-history',
  'traditional-knowledge',
  'other',
  'unresolved',
]);
export const CHECK_TYPES = Object.freeze([
  'identity',
  'bibliographic',
  'content-match',
  'availability',
  'standing',
]);
export const CHECK_RESULTS = Object.freeze(['passed', 'failed', 'inconclusive']);
export const EVIDENCE_RELATIONSHIPS = Object.freeze([
  'supports',
  'contradicts',
  'contextualizes',
  'derived-from',
]);
export const CLAIM_ASSESSMENTS = Object.freeze([
  'unassessed',
  'supported',
  'partially-supported',
  'unsupported',
  'disputed',
]);
export const AVAILABILITY_STATUSES = Object.freeze(['unknown', 'available', 'unavailable']);
export const STANDING_STATUSES = Object.freeze(['unassessed', 'clear', 'corrected', 'concern', 'retracted']);

const ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function isObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function isId(value) {
  return isNonEmptyString(value) && ID_RE.test(value);
}

function isNullableString(value) {
  return value === null || isNonEmptyString(value);
}

function isStringArray(value) {
  return Array.isArray(value) && value.every(isNonEmptyString);
}

function validateTraditionalKnowledgeMetadata(tk, path) {
  const errors = [];
  if (!isObject(tk)) return [`${path}: must be an object or null`];
  if (!['identified', 'generalized-unresolved'].includes(tk.attributionStatus)) {
    errors.push(`${path}.attributionStatus: invalid status`);
  }
  if (!isNullableString(tk.attributedTo)) errors.push(`${path}.attributedTo: must be a string or null`);
  if (!isNullableString(tk.provenanceContext)) {
    errors.push(`${path}.provenanceContext: must be a non-empty string or null`);
  }
  if (!['permitted', 'unknown', 'restricted'].includes(tk.sharingStatus)) {
    errors.push(`${path}.sharingStatus: invalid status`);
  }
  if (!isStringArray(tk.sharingRestrictions)) errors.push(`${path}.sharingRestrictions: must be an array`);
  if (!isNullableString(tk.permissionStatement)) {
    errors.push(`${path}.permissionStatement: must be a string or null`);
  }
  if (tk.sharingStatus === 'permitted' && !isNonEmptyString(tk.permissionStatement)) {
    errors.push(`${path}.permissionStatement: required when sharing is permitted`);
  }
  if (tk.sharingStatus === 'restricted' && tk.sharingRestrictions?.length === 0) {
    errors.push(`${path}.sharingRestrictions: restricted sharing requires stated restrictions`);
  }
  if (tk.efficacyEstablished !== false) {
    errors.push(`${path}.efficacyEstablished: must be false unless separately evidenced`);
  }
  return errors;
}

function addDuplicateErrors(records, identity, label, errors) {
  const seen = new Set();
  records.forEach((record, index) => {
    const key = identity(record);
    if (key && seen.has(key)) errors.push(`${label}[${index}]: duplicate identity "${key}"`);
    if (key) seen.add(key);
  });
}

export function sourceRevisionKey(sourceId, sourceRevision) {
  return `${sourceId}@${sourceRevision}`;
}

export function referencedSourceRevisionKeys(article) {
  const keys = new Set();
  if (Array.isArray(article?.sourceReferences)) {
    for (const reference of article.sourceReferences) {
      if (reference && typeof reference === 'object') {
        keys.add(sourceRevisionKey(reference.sourceId, reference.sourceRevision));
      }
    }
  }
  if (Array.isArray(article?.evidenceLinks)) {
    for (const link of article.evidenceLinks) {
      if (link && typeof link === 'object') {
        keys.add(sourceRevisionKey(link.sourceId, link.sourceRevision));
      }
    }
  }
  return keys;
}

export function validateSourceRecord(source, path = 'source') {
  const errors = [];
  if (!isObject(source)) return { valid: false, errors: [`${path}: must be an object`] };
  if (!isId(source.id)) errors.push(`${path}.id: required lowercase kebab-case source id`);
  if (!Number.isInteger(source.revision) || source.revision < 1) {
    errors.push(`${path}.revision: must be a positive integer`);
  }
  if (!SOURCE_RECORD_KINDS.includes(source.kind)) {
    errors.push(`${path}.kind: must be one of ${SOURCE_RECORD_KINDS.join(', ')}`);
  }
  if (!SOURCE_TYPES.includes(source.sourceType)) {
    errors.push(`${path}.sourceType: must be one of ${SOURCE_TYPES.join(', ')}`);
  }
  if (!isNonEmptyString(source.title)) errors.push(`${path}.title: required non-empty string`);
  if (!isObject(source.provenance) || !isNonEmptyString(source.provenance.description)) {
    errors.push(`${path}.provenance.description: required non-empty string`);
  }
  if (!isObject(source.bibliographic)) {
    errors.push(`${path}.bibliographic: required object`);
  } else {
    if (!isStringArray(source.bibliographic.authors)) {
      errors.push(`${path}.bibliographic.authors: must be an array of non-empty strings`);
    }
    for (const field of ['publisher', 'publicationDate', 'url']) {
      if (!isNullableString(source.bibliographic[field])) {
        errors.push(`${path}.bibliographic.${field}: must be a non-empty string or null`);
      }
    }
    if (!isStringArray(source.bibliographic.identifiers)) {
      errors.push(`${path}.bibliographic.identifiers: must be an array of non-empty strings`);
    }
  }
  if (!isStringArray(source.limitations)) {
    errors.push(`${path}.limitations: must be an array of non-empty strings`);
  }
  if (!isObject(source.availability) || !AVAILABILITY_STATUSES.includes(source.availability.status)) {
    errors.push(`${path}.availability.status: invalid or missing availability status`);
  }
  if (!isObject(source.standing) || !STANDING_STATUSES.includes(source.standing.status)) {
    errors.push(`${path}.standing.status: invalid or missing standing status`);
  }
  for (const [name, value] of [
    ['availability.notices', source.availability?.notices],
    ['standing.notices', source.standing?.notices],
  ]) {
    if (!Array.isArray(value)) errors.push(`${path}.${name}: must be an array`);
    else value.forEach((notice, index) => {
      if (
        !isObject(notice) ||
        !isId(notice.id) ||
        !isNonEmptyString(notice.message) ||
        typeof notice.blocking !== 'boolean'
      ) {
        errors.push(`${path}.${name}[${index}]: requires id and message`);
      }
    });
  }

  const tk = source.traditionalKnowledge;
  if (source.sourceType === 'traditional-knowledge' && !isObject(tk)) {
    errors.push(`${path}.traditionalKnowledge: required for traditional-knowledge sources`);
  }
  if (tk !== null && tk !== undefined) {
    errors.push(...validateTraditionalKnowledgeMetadata(tk, `${path}.traditionalKnowledge`));
  }

  if (source.kind === 'placeholder') {
    if (source.sourceType !== 'unresolved') {
      errors.push(`${path}: placeholder sourceType must be unresolved`);
    }
    const bibliography = source.bibliographic;
    if (
      bibliography &&
      (bibliography.authors?.length ||
        bibliography.publisher !== null ||
        bibliography.publicationDate !== null ||
        bibliography.url !== null ||
        bibliography.identifiers?.length)
    ) {
      errors.push(`${path}: placeholder must not claim resolved bibliographic metadata`);
    }
    if (source.availability?.status !== 'unknown' || source.standing?.status !== 'unassessed') {
      errors.push(`${path}: placeholder availability and standing must remain unknown/unassessed`);
    }
  } else if (source.sourceType === 'unresolved') {
    errors.push(`${path}: real sources cannot use sourceType unresolved`);
  }
  return { valid: errors.length === 0, errors };
}

export function validateVerificationCheck(check, path = 'check') {
  const errors = [];
  if (!isObject(check)) return { valid: false, errors: [`${path}: must be an object`] };
  if (!isId(check.id)) errors.push(`${path}.id: required lowercase kebab-case check id`);
  if (!isId(check.sourceId)) errors.push(`${path}.sourceId: required source id`);
  if (!Number.isInteger(check.sourceRevision) || check.sourceRevision < 1) {
    errors.push(`${path}.sourceRevision: must be a positive integer`);
  }
  if (!CHECK_TYPES.includes(check.checkType)) errors.push(`${path}.checkType: invalid check type`);
  if (!CHECK_RESULTS.includes(check.result)) errors.push(`${path}.result: invalid check result`);
  if (!isNonEmptyString(check.checkedBy)) errors.push(`${path}.checkedBy: required contributor reference`);
  if (!isIsoDateTime(check.checkedAt)) errors.push(`${path}.checkedAt: required ISO UTC timestamp`);
  if (!isNonEmptyString(check.notes)) errors.push(`${path}.notes: required non-empty explanation`);
  const revokedAt = check.revokedAt ?? null;
  const revocationReason = check.revocationReason ?? null;
  if (revokedAt !== null && !isIsoDateTime(revokedAt)) {
    errors.push(`${path}.revokedAt: must be an ISO timestamp or null`);
  }
  if (revocationReason !== null && !isNonEmptyString(revocationReason)) {
    errors.push(`${path}.revocationReason: must be a non-empty string or null`);
  }
  if ((revokedAt === null) !== (revocationReason === null)) {
    errors.push(`${path}: revokedAt and revocationReason must be set together`);
  }
  if (
    isIsoDateTime(check.checkedAt) &&
    isIsoDateTime(revokedAt) &&
    compareIsoDateTimes(revokedAt, check.checkedAt) <= 0
  ) {
    errors.push(`${path}.revokedAt: must be later than checkedAt`);
  }
  return { valid: errors.length === 0, errors };
}

export function validateClaimRecord(claim, path = 'claim') {
  const errors = [];
  if (!isObject(claim)) return { valid: false, errors: [`${path}: must be an object`] };
  if (!isId(claim.id)) errors.push(`${path}.id: required lowercase kebab-case claim id`);
  if (!isId(claim.blockId)) errors.push(`${path}.blockId: required content-block id`);
  if (!isNonEmptyString(claim.statement)) errors.push(`${path}.statement: required non-empty string`);
  const tk = claim.traditionalKnowledge;
  if (tk !== null && tk !== undefined) {
    errors.push(...validateTraditionalKnowledgeMetadata(tk, `${path}.traditionalKnowledge`));
  }
  return { valid: errors.length === 0, errors };
}

export function validateEvidenceLink(link, path = 'evidenceLink') {
  const errors = [];
  if (!isObject(link)) return { valid: false, errors: [`${path}: must be an object`] };
  if (!isId(link.id)) errors.push(`${path}.id: required lowercase kebab-case evidence-link id`);
  if (!isId(link.claimId)) errors.push(`${path}.claimId: required claim id`);
  if (!isId(link.sourceId)) errors.push(`${path}.sourceId: required source id`);
  if (!Number.isInteger(link.sourceRevision) || link.sourceRevision < 1) {
    errors.push(`${path}.sourceRevision: must be a positive integer`);
  }
  if (!EVIDENCE_RELATIONSHIPS.includes(link.relationship)) {
    errors.push(`${path}.relationship: invalid evidence relationship`);
  }
  if (!isNonEmptyString(link.notes)) errors.push(`${path}.notes: required explanation`);
  return { valid: errors.length === 0, errors };
}

export function validateClaimAssessment(assessment, path = 'claimAssessment') {
  const errors = [];
  if (!isObject(assessment)) return { valid: false, errors: [`${path}: must be an object`] };
  if (!isId(assessment.claimId)) errors.push(`${path}.claimId: required claim id`);
  if (!CLAIM_ASSESSMENTS.includes(assessment.status)) errors.push(`${path}.status: invalid assessment`);
  if (!isNullableString(assessment.assessedBy)) errors.push(`${path}.assessedBy: must be a string or null`);
  if (assessment.assessedAt !== null && !isIsoDateTime(assessment.assessedAt)) {
    errors.push(`${path}.assessedAt: must be an ISO UTC timestamp or null`);
  }
  if (!isNullableString(assessment.rationale)) errors.push(`${path}.rationale: must be a string or null`);
  if (!Array.isArray(assessment.reviewRecordIds) || !assessment.reviewRecordIds.every(isId)) {
    errors.push(`${path}.reviewRecordIds: must be an array of review ids`);
  }
  const assessed = assessment.status !== 'unassessed';
  if (assessed && (!assessment.assessedBy || !assessment.assessedAt || !assessment.rationale)) {
    errors.push(`${path}: assessed claims require assessedBy, assessedAt, and rationale`);
  }
  if (!assessed && (assessment.assessedBy !== null || assessment.assessedAt !== null)) {
    errors.push(`${path}: unassessed claims cannot name an assessor or assessment time`);
  }
  return { valid: errors.length === 0, errors };
}

export function validateEvidenceBundle(bundle) {
  const errors = [];
  if (!isObject(bundle)) return { valid: false, errors: ['evidence: must be an object'] };
  const sources = Array.isArray(bundle.sources) ? bundle.sources : [];
  const checks = Array.isArray(bundle.checks) ? bundle.checks : [];
  if (!Array.isArray(bundle.sources)) errors.push('evidence.sources: must be an array');
  if (!Array.isArray(bundle.checks)) errors.push('evidence.checks: must be an array');
  sources.forEach((source, index) => errors.push(...validateSourceRecord(source, `sources[${index}]`).errors));
  checks.forEach((check, index) => errors.push(...validateVerificationCheck(check, `checks[${index}]`).errors));
  addDuplicateErrors(sources, (source) => source && sourceRevisionKey(source.id, source.revision), 'sources', errors);
  addDuplicateErrors(checks, (check) => check?.id, 'checks', errors);
  const sourceKeys = new Set(
    sources
      .filter(isObject)
      .map((source) => sourceRevisionKey(source.id, source.revision)),
  );
  checks.forEach((check, index) => {
    if (check && !sourceKeys.has(sourceRevisionKey(check.sourceId, check.sourceRevision))) {
      errors.push(`checks[${index}]: references unknown source revision`);
    }
    const source = sources.find(
      (candidate) => candidate?.id === check?.sourceId && candidate?.revision === check?.sourceRevision,
    );
    if (source?.kind === 'placeholder' && check?.result === 'passed') {
      errors.push(`checks[${index}]: placeholder sources cannot have successful verification checks`);
    }
  });
  return { valid: errors.length === 0, errors };
}

export function validateArticleEvidence(article, evidenceBundle, reviewRecordIds = []) {
  const errors = [];
  if (!isObject(article)) return { valid: false, errors: ['article evidence: article must be an object'] };
  if (!isObject(evidenceBundle)) {
    return { valid: false, errors: ['article evidence: evidence bundle must be an object'] };
  }
  if (!Array.isArray(article.claims)) errors.push('claims: must be an array');
  if (!Array.isArray(article.evidenceLinks)) errors.push('evidenceLinks: must be an array');
  if (!Array.isArray(article.claimAssessments)) errors.push('claimAssessments: must be an array');
  if (!Array.isArray(evidenceBundle.sources)) errors.push('evidence.sources: must be an array');
  if (!Array.isArray(evidenceBundle.checks)) errors.push('evidence.checks: must be an array');
  if (!Array.isArray(reviewRecordIds)) errors.push('reviewRecordIds: must be an array');
  const claims = Array.isArray(article?.claims) ? article.claims : [];
  const links = Array.isArray(article?.evidenceLinks) ? article.evidenceLinks : [];
  const assessments = Array.isArray(article?.claimAssessments) ? article.claimAssessments : [];
  claims.forEach((claim, index) => errors.push(...validateClaimRecord(claim, `claims[${index}]`).errors));
  links.forEach((link, index) => errors.push(...validateEvidenceLink(link, `evidenceLinks[${index}]`).errors));
  assessments.forEach((assessment, index) => {
    errors.push(...validateClaimAssessment(assessment, `claimAssessments[${index}]`).errors);
  });
  addDuplicateErrors(claims, (claim) => claim?.id, 'claims', errors);
  addDuplicateErrors(links, (link) => link?.id, 'evidenceLinks', errors);
  addDuplicateErrors(assessments, (assessment) => assessment?.claimId, 'claimAssessments', errors);

  const blockIds = new Set(
    ['content', 'traditionalMethods', 'modernMethods', 'safetyConsiderations']
      .flatMap((field) => (Array.isArray(article?.[field]) ? article[field] : []))
      .map((block) => block?.id),
  );
  const claimIds = new Set(claims.map((claim) => claim?.id));
  const sourceKeys = new Set(
    (Array.isArray(evidenceBundle?.sources) ? evidenceBundle.sources : [])
      .filter(isObject)
      .map((source) => sourceRevisionKey(source.id, source.revision)),
  );
  const allowedReviewIds = new Set(Array.isArray(reviewRecordIds) ? reviewRecordIds : []);
  claims.forEach((claim, index) => {
    if (!blockIds.has(claim?.blockId)) errors.push(`claims[${index}]: references unknown block id`);
  });
  links.forEach((link, index) => {
    if (!claimIds.has(link?.claimId)) errors.push(`evidenceLinks[${index}]: references unknown claim id`);
    if (!sourceKeys.has(sourceRevisionKey(link?.sourceId, link?.sourceRevision))) {
      errors.push(`evidenceLinks[${index}]: references unknown source revision`);
    }
  });
  const relationships = new Map();
  links.forEach((link) => {
    const key = `${link?.claimId}|${link?.sourceId}|${link?.sourceRevision}`;
    if (!relationships.has(key)) relationships.set(key, new Set());
    relationships.get(key).add(link?.relationship);
  });
  for (const [key, relationshipSet] of relationships) {
    if (relationshipSet.has('supports') && relationshipSet.has('contradicts')) {
      errors.push(`evidenceLinks: ${key} cannot both support and contradict a claim`);
    }
  }
  assessments.forEach((assessment, index) => {
    if (!claimIds.has(assessment?.claimId)) {
      errors.push(`claimAssessments[${index}]: references unknown claim id`);
    }
    for (const reviewId of Array.isArray(assessment?.reviewRecordIds) ? assessment.reviewRecordIds : []) {
      if (!allowedReviewIds.has(reviewId)) {
        errors.push(`claimAssessments[${index}]: references unknown assessment review "${reviewId}"`);
      }
    }
  });
  for (const claimId of claimIds) {
    if (!assessments.some((assessment) => assessment?.claimId === claimId)) {
      errors.push(`claims: claim "${claimId}" requires exactly one assessment`);
    }
  }
  const declaredKeys = new Set(
    (Array.isArray(article.sourceReferences) ? article.sourceReferences : [])
      .filter(isObject)
      .map((reference) => sourceRevisionKey(reference.sourceId, reference.sourceRevision)),
  );
  for (const link of links) {
    const key = sourceRevisionKey(link?.sourceId, link?.sourceRevision);
    if (!declaredKeys.has(key)) {
      errors.push(`evidenceLinks: source revision ${key} must be declared in sourceReferences`);
    }
  }
  return { valid: errors.length === 0, errors };
}

export function effectiveVerificationChecks(source, bundle) {
  if (!isObject(source) || !Array.isArray(bundle?.checks)) return [];
  const matching = bundle.checks.filter(
    (check) =>
      validateVerificationCheck(check).valid &&
      check.sourceId === source.id &&
      check.sourceRevision === source.revision,
  );
  const byType = new Map();
  for (const check of matching) {
    const existing = byType.get(check.checkType);
    if (!existing || compareIsoDateTimes(check.checkedAt, existing.checkedAt) > 0) {
      byType.set(check.checkType, check);
    }
  }
  return [...byType.values()].sort(
    (left, right) => compareIsoDateTimes(left.checkedAt, right.checkedAt) || left.id.localeCompare(right.id),
  );
}

export function validateVerificationHistory(bundle) {
  const errors = [];
  if (!isObject(bundle) || !Array.isArray(bundle.checks)) return { valid: false, errors: ['checks: must be an array'] };
  const timestamps = new Map();
  for (const check of bundle.checks) {
    if (!validateVerificationCheck(check).valid) continue;
    const key = `${sourceRevisionKey(check.sourceId, check.sourceRevision)}|${check.checkType}|${normalizedIsoInstant(check.checkedAt)}`;
    if (timestamps.has(key)) {
      errors.push(`checks: ambiguous ordering for ${key}`);
    }
    timestamps.set(key, check.id);
  }
  return { valid: errors.length === 0, errors };
}

export function isQualifyingVerificationCheck(check, source, bundle = { checks: [check] }) {
  if (!validateVerificationCheck(check).valid || source?.kind !== 'source') return false;
  if (check.sourceId !== source.id || check.sourceRevision !== source.revision) return false;
  if (!['identity', 'bibliographic', 'content-match'].includes(check.checkType)) return false;
  const effective = effectiveVerificationChecks(source, bundle).find(
    (candidate) => candidate.checkType === check.checkType,
  );
  return effective?.id === check.id && effective.result === 'passed' && (effective.revokedAt ?? null) === null;
}

export function evidenceLinkQualifies(link, bundle) {
  if (!['supports', 'derived-from'].includes(link?.relationship)) return false;
  const source = (bundle?.sources ?? []).find(
    (candidate) => candidate.id === link.sourceId && candidate.revision === link.sourceRevision,
  );
  if (!source || source.kind === 'placeholder') return false;
  if (source.availability?.status !== 'available') return false;
  if (source.standing?.status !== 'clear' && source.standing?.status !== 'corrected') return false;
  if (source.traditionalKnowledge) {
    if (link.relationship !== 'derived-from') return false;
    if (source.traditionalKnowledge?.sharingStatus !== 'permitted') return false;
    if (source.traditionalKnowledge?.attributionStatus !== 'identified') return false;
    if (!source.traditionalKnowledge?.attributedTo) return false;
    if (!source.traditionalKnowledge?.provenanceContext) return false;
    if (!source.traditionalKnowledge?.permissionStatement) return false;
  }
  const contentMatch = effectiveVerificationChecks(source, bundle).find(
    (check) => check.checkType === 'content-match',
  );
  return Boolean(contentMatch && isQualifyingVerificationCheck(contentMatch, source, bundle));
}