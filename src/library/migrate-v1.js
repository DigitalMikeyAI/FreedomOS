/** Explicit deterministic migration from FreedomOS article schema 1 to schema 2. */

import { REVIEW_POLICY_VERSION, SCHEMA_VERSION } from './schema.js';

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function blockText(block) {
  if (block.type === 'list') return block.items.join(' ');
  return block.text;
}

function addBlockIds(blocks, section) {
  return (blocks ?? []).map((block, index) => ({
    id: `${section}-${String(index + 1).padStart(3, '0')}`,
    ...clone(block),
  }));
}

function claimFromBlock(articleId, block, index, traditionalKnowledge) {
  return {
    id: `${articleId}-claim-${String(index + 1).padStart(3, '0')}`,
    blockId: block.id,
    statement: blockText(block),
    traditionalKnowledge: traditionalKnowledge
      ? {
          attributionStatus: 'generalized-unresolved',
          attributedTo: null,
          provenanceContext: null,
          sharingStatus: 'unknown',
          sharingRestrictions: [],
          permissionStatement: null,
          efficacyEstablished: false,
        }
      : null,
  };
}

/**
 * @param {object} article schema-version-1 article
 * @param {Map<string, object>} sourceByTitle exact legacy title -> source record
 */
export function migrateArticleV1(article, sourceByTitle) {
  if (!article || article.schemaVersion !== 1) {
    throw new Error('migrateArticleV1 requires a schema-version-1 article');
  }
  if (!(sourceByTitle instanceof Map)) throw new TypeError('sourceByTitle must be a Map');

  const content = addBlockIds(article.content, 'content');
  const traditionalMethods = addBlockIds(article.traditionalMethods, 'traditional');
  const modernMethods = addBlockIds(article.modernMethods, 'modern');
  const safetyConsiderations = addBlockIds(article.safetyConsiderations, 'safety');
  const claimBlocks = [
    ...content.filter((block) => block.type !== 'heading').map((block) => ({ block, traditional: false })),
    ...traditionalMethods.map((block) => ({ block, traditional: true })),
    ...modernMethods.map((block) => ({ block, traditional: false })),
    ...safetyConsiderations.map((block) => ({ block, traditional: false })),
  ];
  const claims = claimBlocks.map(({ block, traditional }, index) =>
    claimFromBlock(article.id, block, index, traditional),
  );
  const sourceReferences = article.sources.map((legacySource) => {
    const source = sourceByTitle.get(legacySource.title);
    if (!source) throw new Error(`No source registry record for legacy title "${legacySource.title}"`);
    return { sourceId: source.id, sourceRevision: source.revision };
  });

  return {
    schemaVersion: SCHEMA_VERSION,
    id: article.id,
    slug: article.slug,
    title: article.title,
    summary: article.summary,
    primaryCategory: article.primaryCategory,
    categories: clone(article.categories),
    tags: clone(article.tags),
    topic: article.topic,
    experienceLevel: article.experienceLevel,
    learningObjectives: clone(article.learningObjectives),
    content,
    traditionalMethods,
    modernMethods,
    safetyConsiderations,
    sourceReferences,
    claims,
    evidenceLinks: [],
    claimAssessments: claims.map((claim) => ({
      claimId: claim.id,
      status: 'unassessed',
      assessedBy: null,
      assessedAt: null,
      rationale: null,
      reviewRecordIds: [],
    })),
    safetyClassification: {
      riskLevel: 'unassessed',
      actionability: 'unassessed',
      domainTags: [],
      rationale: 'Legacy article has not received a schema-version-2 safety assessment.',
      assessedBy: null,
      assessedAt: null,
    },
    relatedArticleIds: clone(article.relatedArticleIds),
    relatedToolIds: clone(article.relatedToolIds),
    contentVersion: article.contentVersion,
    reviewPolicyVersion: REVIEW_POLICY_VERSION,
    reviewStatus: 'draft',
    lastReviewedDate: null,
    publicationStatus: 'unpublished',
  };
}

export function migrateArticlesV1(articles, sources) {
  if (!Array.isArray(articles) || !Array.isArray(sources)) {
    throw new TypeError('migrateArticlesV1 requires article and source arrays');
  }
  const sourceByTitle = new Map(sources.map((source) => [source.title, source]));
  return articles.map((article) => migrateArticleV1(article, sourceByTitle));
}

/** Compatibility-only source view for the existing local prototype renderer. */
export function attachLegacySourceDisplay(article, sources) {
  const byKey = new Map(sources.map((source) => [`${source.id}@${source.revision}`, source]));
  return {
    ...article,
    sources: article.sourceReferences.map((reference) => {
      const source = byKey.get(`${reference.sourceId}@${reference.sourceRevision}`);
      if (!source) throw new Error(`Missing source ${reference.sourceId}@${reference.sourceRevision}`);
      return {
        title: source.title,
        author: source.bibliographic.authors.join(', ') || null,
        url: source.bibliographic.url,
        verification: 'pending-verification',
      };
    }),
  };
}