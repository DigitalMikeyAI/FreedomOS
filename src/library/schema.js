/** FreedomOS article schema version 2. */

import { validateArticleEvidence } from './evidence.js';
import { EDITORIAL_STATES, PUBLICATION_STATES, validateSafetyClassification } from './editorial.js';

export const SCHEMA_VERSION = 2;
export const REVIEW_POLICY_VERSION = 'knowledge-integrity-v1';
export const REVIEW_STATUSES = EDITORIAL_STATES;
export const EXPERIENCE_LEVELS = Object.freeze(['beginner', 'intermediate', 'advanced']);
export const CONTENT_BLOCK_TYPES = Object.freeze(['heading', 'paragraph', 'list', 'note', 'quote']);
export const SOURCE_VERIFICATION = Object.freeze(['verified', 'pending-verification']);

const ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}
function isId(value) {
  return isNonEmptyString(value) && ID_RE.test(value);
}
function isStringArray(value) {
  return Array.isArray(value) && value.every((v) => typeof v === 'string');
}
function isNonEmptyStringArray(value) {
  return Array.isArray(value) && value.length > 0 && value.every(isNonEmptyString);
}
function isValidIsoDate(value) {
  if (!isNonEmptyString(value) || !ISO_DATE_RE.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return month >= 1 && month <= 12 && day >= 1 && day <= days[month - 1];
}

function validateContentBlock(block, path) {
  const errors = [];
  if (!isObject(block)) return [`${path}: content block must be an object`];
  if (!isId(block.id)) errors.push(`${path}.id: required lowercase kebab-case block id`);
  if (!CONTENT_BLOCK_TYPES.includes(block.type)) {
    errors.push(`${path}.type: must be one of ${CONTENT_BLOCK_TYPES.join(', ')}`);
    return errors;
  }
  if (block.type === 'list') {
    if (!isNonEmptyStringArray(block.items)) errors.push(`${path}.items: requires non-empty strings`);
    if (block.ordered !== undefined && typeof block.ordered !== 'boolean') errors.push(`${path}.ordered: must be boolean`);
  } else {
    if (!isNonEmptyString(block.text)) errors.push(`${path}.text: requires non-empty text`);
    if (block.type === 'quote' && block.attribution !== undefined && typeof block.attribution !== 'string') {
      errors.push(`${path}.attribution: must be a string when present`);
    }
  }
  return errors;
}

function validateBlocks(value, path, required = false) {
  if (!Array.isArray(value)) return [`${path}: must be an array of content blocks`];
  const errors = required && value.length === 0 ? [`${path}: must contain at least one content block`] : [];
  value.forEach((block, index) => errors.push(...validateContentBlock(block, `${path}[${index}]`)));
  return errors;
}

function validateLegacySource(source, path) {
  const errors = [];
  if (!isObject(source)) return [`${path}: must be an object`];
  if (!isNonEmptyString(source.title)) errors.push(`${path}.title: required`);
  if (!SOURCE_VERIFICATION.includes(source.verification)) errors.push(`${path}.verification: invalid`);
  return errors;
}

export function validateArticle(article, options = {}) {
  const errors = [];
  if (!isObject(article)) return { valid: false, errors: ['article: must be an object'] };
  if (article.schemaVersion !== SCHEMA_VERSION) errors.push(`schemaVersion: supported version is ${SCHEMA_VERSION}`);
  if (!isId(article.id)) errors.push('id: required lowercase kebab-case identifier');
  if (!isId(article.slug)) errors.push('slug: required lowercase kebab-case slug');
  for (const field of ['title', 'summary', 'primaryCategory', 'topic']) {
    if (!isNonEmptyString(article[field])) errors.push(`${field}: required non-empty string`);
  }
  if (!isStringArray(article.categories)) errors.push('categories: must be an array of strings');
  if (!isStringArray(article.tags)) errors.push('tags: must be an array of strings');
  if (!EXPERIENCE_LEVELS.includes(article.experienceLevel)) errors.push('experienceLevel: invalid');
  if (!isNonEmptyStringArray(article.learningObjectives)) errors.push('learningObjectives: required non-empty strings');
  errors.push(...validateBlocks(article.content, 'content', true));
  for (const field of ['traditionalMethods', 'modernMethods', 'safetyConsiderations']) {
    errors.push(...validateBlocks(article[field], field));
  }
  const blocks = ['content', 'traditionalMethods', 'modernMethods', 'safetyConsiderations']
    .flatMap((field) => Array.isArray(article[field]) ? article[field] : []);
  const blockIds = new Set();
  blocks.forEach((block) => {
    if (blockIds.has(block?.id)) errors.push(`content blocks: duplicate block id "${block.id}"`);
    blockIds.add(block?.id);
  });
  if (!Array.isArray(article.sourceReferences)) errors.push('sourceReferences: must be an array');
  else {
    const seen = new Set();
    article.sourceReferences.forEach((reference, index) => {
      if (!isObject(reference) || !isId(reference.sourceId) || !Number.isInteger(reference.sourceRevision) || reference.sourceRevision < 1) {
        errors.push(`sourceReferences[${index}]: requires sourceId and positive sourceRevision`);
      }
      const key = `${reference?.sourceId}@${reference?.sourceRevision}`;
      if (seen.has(key)) errors.push(`sourceReferences[${index}]: duplicate source revision reference`);
      seen.add(key);
    });
  }
  if (!Array.isArray(article.claims)) errors.push('claims: must be an array');
  if (!Array.isArray(article.evidenceLinks)) errors.push('evidenceLinks: must be an array');
  if (!Array.isArray(article.claimAssessments)) errors.push('claimAssessments: must be an array');
  errors.push(...validateSafetyClassification(article.safetyClassification).errors);
  if (!isStringArray(article.relatedArticleIds)) errors.push('relatedArticleIds: must be an array');
  if (!isStringArray(article.relatedToolIds)) errors.push('relatedToolIds: must be an array');
  if (!Number.isInteger(article.contentVersion) || article.contentVersion < 1) errors.push('contentVersion: must be positive integer');
  if (article.reviewPolicyVersion !== REVIEW_POLICY_VERSION) errors.push(`reviewPolicyVersion: must be ${REVIEW_POLICY_VERSION}`);
  if (!REVIEW_STATUSES.includes(article.reviewStatus)) errors.push('reviewStatus: invalid editorial state');
  if (!PUBLICATION_STATES.includes(article.publicationStatus)) errors.push('publicationStatus: invalid publication state');
  if (article.reviewStatus === 'reviewed' && !isValidIsoDate(article.lastReviewedDate)) errors.push('lastReviewedDate: reviewed articles require valid date');
  if (article.reviewStatus !== 'reviewed' && article.lastReviewedDate !== null) errors.push('lastReviewedDate: unfinished review requires null');
  if (Array.isArray(article.sources)) article.sources.forEach((source, index) => errors.push(...validateLegacySource(source, `sources[${index}]`)));
  const evidenceBundle = options.evidenceBundle ?? { sources: [], checks: [] };
  errors.push(...validateArticleEvidence(article, evidenceBundle, options.reviewRecordIds ?? []).errors);
  if (options.evidenceBundle && Array.isArray(options.evidenceBundle.sources)) {
    const sourceKeys = new Set(
      options.evidenceBundle.sources
        .filter((source) => isObject(source))
        .map((source) => `${source.id}@${source.revision}`),
    );
    for (const reference of Array.isArray(article.sourceReferences) ? article.sourceReferences : []) {
      if (!isObject(reference)) continue;
      if (!sourceKeys.has(`${reference.sourceId}@${reference.sourceRevision}`)) errors.push(`sourceReferences: unknown source revision ${reference.sourceId}@${reference.sourceRevision}`);
    }
  }
  return { valid: errors.length === 0, errors };
}

export function validateArticleCollection(articles, options = {}) {
  if (!Array.isArray(articles)) return { valid: false, errors: ['articles: must be an array'] };
  const errors = [];
  const ids = new Set();
  const slugs = new Set();
  articles.forEach((article, index) => {
    const result = validateArticle(article, options);
    result.errors.forEach((error) => errors.push(`articles[${index}] (${article?.id ?? 'unknown'}): ${error}`));
    if (ids.has(article?.id)) errors.push(`articles[${index}]: duplicate article id "${article.id}"`);
    if (slugs.has(article?.slug)) errors.push(`articles[${index}]: duplicate article slug "${article.slug}"`);
    ids.add(article?.id); slugs.add(article?.slug);
  });
  articles.forEach((article, index) => {
    for (const related of Array.isArray(article?.relatedArticleIds) ? article.relatedArticleIds : []) {
      if (!ids.has(related)) errors.push(`articles[${index}] (${article.id}): relatedArticleIds references unknown article id "${related}"`);
      if (related === article.id) errors.push(`articles[${index}] (${article.id}): relatedArticleIds must not reference itself ("${related}")`);
    }
  });
  return { valid: errors.length === 0, errors };
}