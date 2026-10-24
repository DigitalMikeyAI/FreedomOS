/**
 * FreedomOS Freedom Library - Article Schema (versioned)
 *
 * This module defines the canonical, versioned article schema for the Freedom
 * Library. It is intentionally framework-free and runs identically in Node and
 * the browser (ES module, no imports).
 *
 * Design goals:
 *  - Structured content only. Article body is a list of typed blocks, never
 *    arbitrary executable HTML. This keeps content searchable, reviewable,
 *    renderable safely, and suitable for supplying to a future AI assistant.
 *  - Stable, machine-checkable shape with actionable validation errors.
 *  - Forward-compatible: SCHEMA_VERSION lets future migrations detect old data.
 */

export const SCHEMA_VERSION = 1;

/** Allowed editorial review statuses. Seed content stays `draft`. */
export const REVIEW_STATUSES = Object.freeze(['draft', 'in-review', 'reviewed']);

/** Allowed experience levels for an article. */
export const EXPERIENCE_LEVELS = Object.freeze(['beginner', 'intermediate', 'advanced']);

/**
 * Allowed content block types. Blocks are the only way to express article body
 * text. Every block carries plain text (or a list of plain strings); rendering
 * escapes all of it. No `html` block type exists by design.
 */
export const CONTENT_BLOCK_TYPES = Object.freeze([
  'heading', // { type, text }
  'paragraph', // { type, text }
  'list', // { type, ordered?:boolean, items: string[] }
  'note', // { type, text }  (callout / aside)
  'quote', // { type, text, attribution?: string }
]);

/** Verification status for a source reference. */
export const SOURCE_VERIFICATION = Object.freeze(['verified', 'pending-verification']);

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function isStringArray(value) {
  return Array.isArray(value) && value.every((v) => typeof v === 'string');
}

function isNonEmptyStringArray(value) {
  return Array.isArray(value) && value.length > 0 && value.every(isNonEmptyString);
}

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isValidIsoDate(value) {
  if (!isNonEmptyString(value) || !ISO_DATE_RE.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const leapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const daysInMonth = [31, leapYear ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth[month - 1];
}

/**
 * Validate a single content block.
 * @returns {string[]} array of error messages (empty when valid)
 */
function validateContentBlock(block, path) {
  const errors = [];
  if (typeof block !== 'object' || block === null || Array.isArray(block)) {
    errors.push(`${path}: content block must be an object`);
    return errors;
  }
  if (!CONTENT_BLOCK_TYPES.includes(block.type)) {
    errors.push(
      `${path}.type: must be one of ${CONTENT_BLOCK_TYPES.join(', ')} (got ${JSON.stringify(block.type)})`,
    );
    return errors;
  }

  switch (block.type) {
    case 'heading':
    case 'paragraph':
    case 'note':
      if (!isNonEmptyString(block.text)) {
        errors.push(`${path}.text: ${block.type} block requires non-empty text`);
      }
      break;
    case 'quote':
      if (!isNonEmptyString(block.text)) {
        errors.push(`${path}.text: quote block requires non-empty text`);
      }
      if (block.attribution !== undefined && typeof block.attribution !== 'string') {
        errors.push(`${path}.attribution: must be a string when present`);
      }
      break;
    case 'list':
      if (!isNonEmptyStringArray(block.items)) {
        errors.push(`${path}.items: list block requires a non-empty array of strings`);
      }
      if (block.ordered !== undefined && typeof block.ordered !== 'boolean') {
        errors.push(`${path}.ordered: must be a boolean when present`);
      }
      break;
    default:
      // unreachable given the type guard above
      break;
  }
  return errors;
}

function validateContentBlocks(value, path) {
  const errors = [];
  if (!Array.isArray(value)) {
    errors.push(`${path}: must be an array of content blocks`);
    return errors;
  }
  value.forEach((block, i) => {
    errors.push(...validateContentBlock(block, `${path}[${i}]`));
  });
  return errors;
}

function validateSourceReference(src, path) {
  const errors = [];
  if (typeof src !== 'object' || src === null || Array.isArray(src)) {
    errors.push(`${path}: source reference must be an object`);
    return errors;
  }
  if (!isNonEmptyString(src.title)) {
    errors.push(`${path}.title: source requires a non-empty title`);
  }
  // author/url are optional: null or undefined means "not provided".
  if (src.author !== undefined && src.author !== null && typeof src.author !== 'string') {
    errors.push(`${path}.author: must be a string or null when present`);
  }
  if (src.url !== undefined && src.url !== null && typeof src.url !== 'string') {
    errors.push(`${path}.url: must be a string or null when present`);
  }
  if (!SOURCE_VERIFICATION.includes(src.verification)) {
    errors.push(
      `${path}.verification: must be one of ${SOURCE_VERIFICATION.join(', ')} (got ${JSON.stringify(src.verification)})`,
    );
  }
  return errors;
}

/**
 * Validate a single article object against the schema.
 *
 * @param {unknown} article
 * @returns {{ valid: boolean, errors: string[] }}
 */
export function validateArticle(article) {
  const errors = [];

  if (typeof article !== 'object' || article === null || Array.isArray(article)) {
    return { valid: false, errors: ['article: must be an object'] };
  }

  // --- Identity ---
  if (!isNonEmptyString(article.id) || !ID_RE.test(article.id)) {
    errors.push('id: required, must be a lowercase kebab-case identifier');
  }
  if (!isNonEmptyString(article.slug) || !SLUG_RE.test(article.slug)) {
    errors.push('slug: required, must be a lowercase kebab-case slug');
  }

  // --- Descriptive metadata ---
  if (!isNonEmptyString(article.title)) {
    errors.push('title: required, must be a non-empty string');
  }
  if (!isNonEmptyString(article.summary)) {
    errors.push('summary: required, must be a non-empty string');
  }
  if (!isNonEmptyString(article.primaryCategory)) {
    errors.push('primaryCategory: required, must be a non-empty string');
  }
  if (!isStringArray(article.categories)) {
    errors.push('categories: must be an array of strings (may be empty)');
  }
  if (!isStringArray(article.tags)) {
    errors.push('tags: must be an array of strings (may be empty)');
  }
  if (!isNonEmptyString(article.topic)) {
    errors.push('topic: required, must be a non-empty string');
  }
  if (!EXPERIENCE_LEVELS.includes(article.experienceLevel)) {
    errors.push(
      `experienceLevel: must be one of ${EXPERIENCE_LEVELS.join(', ')} (got ${JSON.stringify(article.experienceLevel)})`,
    );
  }

  // --- Learning design ---
  if (!isNonEmptyStringArray(article.learningObjectives)) {
    errors.push('learningObjectives: required, must be a non-empty array of strings');
  }

  // --- Structured content ---
  if (article.content === undefined) {
    errors.push('content: required');
  } else {
    const c = validateContentBlocks(article.content, 'content');
    if (article.content && Array.isArray(article.content) && article.content.length === 0) {
      errors.push('content: must contain at least one content block');
    }
    errors.push(...c);
  }

  // traditional / modern methods are optional but, when present, structured
  if (article.traditionalMethods !== undefined) {
    errors.push(...validateContentBlocks(article.traditionalMethods, 'traditionalMethods'));
  }
  if (article.modernMethods !== undefined) {
    errors.push(...validateContentBlocks(article.modernMethods, 'modernMethods'));
  }
  if (article.safetyConsiderations !== undefined) {
    errors.push(...validateContentBlocks(article.safetyConsiderations, 'safetyConsiderations'));
  }

  // --- Sources ---
  if (!Array.isArray(article.sources)) {
    errors.push('sources: must be an array (may be empty)');
  } else {
    article.sources.forEach((s, i) => {
      errors.push(...validateSourceReference(s, `sources[${i}]`));
    });
  }

  // --- Relationships ---
  if (!isStringArray(article.relatedArticleIds)) {
    errors.push('relatedArticleIds: must be an array of article id strings (may be empty)');
  }
  if (!isStringArray(article.relatedToolIds)) {
    errors.push('relatedToolIds: must be an array of tool id strings (may be empty)');
  }

  // --- Versioning & editorial ---
  if (!Number.isInteger(article.contentVersion) || article.contentVersion < 1) {
    errors.push('contentVersion: must be a positive integer');
  }
  if (!REVIEW_STATUSES.includes(article.reviewStatus)) {
    errors.push(
      `reviewStatus: must be one of ${REVIEW_STATUSES.join(', ')} (got ${JSON.stringify(article.reviewStatus)})`,
    );
  }
  // A completed review requires a real calendar date. Draft and in-review
  // content must remain null so its badge and explanatory message cannot imply
  // a completed editorial review.
  if (article.lastReviewedDate !== null && article.lastReviewedDate !== undefined) {
    if (!isValidIsoDate(article.lastReviewedDate)) {
      errors.push('lastReviewedDate: must be null or a real calendar date in YYYY-MM-DD format');
    }
  } else if (article.lastReviewedDate === undefined) {
    errors.push('lastReviewedDate: required (use null if never reviewed)');
  }
  if (article.reviewStatus === 'reviewed' && !isValidIsoDate(article.lastReviewedDate)) {
    errors.push('lastReviewedDate: reviewed articles require a valid review date');
  }
  if (
    (article.reviewStatus === 'draft' || article.reviewStatus === 'in-review') &&
    article.lastReviewedDate !== null &&
    article.lastReviewedDate !== undefined
  ) {
    errors.push(`lastReviewedDate: must be null when reviewStatus is ${article.reviewStatus}`);
  }

  // --- Schema versioning ---
  if (!Number.isInteger(article.schemaVersion)) {
    errors.push(`schemaVersion: required and must be the supported integer ${SCHEMA_VERSION}`);
  } else if (article.schemaVersion !== SCHEMA_VERSION) {
    errors.push(
      `schemaVersion: unsupported version ${article.schemaVersion}; supported version is ${SCHEMA_VERSION}`,
    );
  }

  return { valid: errors.length === 0, errors };
}

/**
 * Validate a collection of articles, including cross-article integrity:
 * duplicate ids, duplicate slugs, and dangling related-article references.
 *
 * @param {unknown[]} articles
 * @returns {{ valid: boolean, errors: string[] }}
 */
export function validateArticleCollection(articles) {
  const errors = [];

  if (!Array.isArray(articles)) {
    return { valid: false, errors: ['articles: must be an array'] };
  }

  const seenIds = new Set();
  const seenSlugs = new Set();

  articles.forEach((article, i) => {
    const result = validateArticle(article);
    if (!result.valid) {
      result.errors.forEach((e) => errors.push(`articles[${i}] (${article?.id ?? 'unknown'}): ${e}`));
    }

    const id = article?.id;
    if (isNonEmptyString(id)) {
      if (seenIds.has(id)) {
        errors.push(`articles[${i}]: duplicate article id "${id}"`);
      }
      seenIds.add(id);
    }

    const slug = article?.slug;
    if (isNonEmptyString(slug)) {
      if (seenSlugs.has(slug)) {
        errors.push(`articles[${i}]: duplicate article slug "${slug}"`);
      }
      seenSlugs.add(slug);
    }
  });

  // Cross-reference integrity: related article ids must point to known ids.
  articles.forEach((article, i) => {
    const related = Array.isArray(article?.relatedArticleIds) ? article.relatedArticleIds : [];
    related.forEach((rid) => {
      if (!seenIds.has(rid)) {
        errors.push(
          `articles[${i}] (${article?.id ?? 'unknown'}): relatedArticleIds references unknown article id "${rid}"`,
        );
      }
      if (rid === article?.id) {
        errors.push(
          `articles[${i}] (${article?.id ?? 'unknown'}): relatedArticleIds must not reference itself ("${rid}")`,
        );
      }
    });
  });

  return { valid: errors.length === 0, errors };
}
