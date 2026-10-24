/**
 * FreedomOS Freedom Library - Catalog queries and search.
 *
 * The Catalog wraps a validated set of articles and provides read-only query
 * helpers used by the UI: category/topic navigation, lookup by id or slug,
 * related-article resolution, and text search over title, summary, topic, and
 * tags. It performs no rendering and has no DOM dependency.
 */

import { validateArticleCollection } from './schema.js';

function normalize(str) {
  return (typeof str === 'string' ? str : '').toLowerCase().trim();
}

export class Catalog {
  /**
   * @param {object[]} articles validated article objects
   * @param {{ validate?: boolean }} [options] when validate is true (default),
   *   the collection is validated and an error is thrown on failure.
   */
  constructor(articles, options = {}) {
    const { validate = true, evidenceBundle, reviewRecordIds } = options;
    if (validate) {
      const result = validateArticleCollection(articles, { evidenceBundle, reviewRecordIds });
      if (!result.valid) {
        const err = new Error(
          `Invalid article collection:\n - ${result.errors.join('\n - ')}`,
        );
        err.validationErrors = result.errors;
        throw err;
      }
    }
    this.articles = Array.isArray(articles) ? [...articles] : [];
    this._byId = new Map(this.articles.map((a) => [a.id, a]));
    this._bySlug = new Map(this.articles.map((a) => [a.slug, a]));
  }

  /** @returns {object[]} all articles */
  all() {
    return [...this.articles];
  }

  /** @returns {object|null} article by stable id */
  getById(id) {
    return this._byId.get(id) ?? null;
  }

  /** @returns {object|null} article by slug */
  getBySlug(slug) {
    return this._bySlug.get(slug) ?? null;
  }

  /**
   * List distinct primary categories with their article counts, sorted
   * alphabetically.
   * @returns {{ name: string, count: number }[]}
   */
  categories() {
    const counts = new Map();
    for (const a of this.articles) {
      counts.set(a.primaryCategory, (counts.get(a.primaryCategory) ?? 0) + 1);
    }
    return [...counts.entries()]
      .map(([name, count]) => ({ name, count }))
      .sort((x, y) => x.name.localeCompare(y.name));
  }

  /**
   * Articles whose primary category matches (case-insensitive).
   * @param {string} category
   * @returns {object[]}
   */
  articlesByCategory(category) {
    const target = normalize(category);
    return this.articles
      .filter((a) => normalize(a.primaryCategory) === target)
      .sort((x, y) => x.title.localeCompare(y.title));
  }

  /**
   * Distinct topics within a category (or across all when category omitted).
   * @param {string} [category]
   * @returns {string[]}
   */
  topics(category) {
    const scoped = category ? this.articlesByCategory(category) : this.articles;
    return [...new Set(scoped.map((a) => a.topic))].sort((x, y) => x.localeCompare(y));
  }

  /**
   * Articles for a given topic (case-insensitive).
   * @param {string} topic
   * @returns {object[]}
   */
  articlesByTopic(topic) {
    const target = normalize(topic);
    return this.articles
      .filter((a) => normalize(a.topic) === target)
      .sort((x, y) => x.title.localeCompare(y.title));
  }

  /**
   * Resolve related articles for a given article id, dropping any dangling or
   * self references defensively (the schema also enforces this).
   * @param {string} id
   * @returns {object[]}
   */
  relatedArticles(id) {
    const article = this.getById(id);
    if (!article) return [];
    return (article.relatedArticleIds ?? [])
      .filter((rid) => rid !== id)
      .map((rid) => this.getById(rid))
      .filter(Boolean);
  }

  /**
   * Search over title, summary, topic, and tags. Case-insensitive substring
   * match on each whitespace-delimited query term; all terms must match (AND).
   * Results are ranked: title matches rank above summary/topic/tag matches.
   * An empty query returns an empty array.
   *
   * @param {string} query
   * @returns {object[]} matching articles, ranked
   */
  search(query) {
    const q = normalize(query);
    if (q === '') return [];
    const terms = q.split(/\s+/).filter(Boolean);
    if (terms.length === 0) return [];

    const scored = [];
    for (const a of this.articles) {
      const title = normalize(a.title);
      const summary = normalize(a.summary);
      const topic = normalize(a.topic);
      const tags = (a.tags ?? []).map(normalize);
      const tagBlob = tags.join(' ');

      let score = 0;
      let allMatched = true;

      for (const term of terms) {
        const inTitle = title.includes(term);
        const inSummary = summary.includes(term);
        const inTopic = topic.includes(term);
        const inTags = tagBlob.includes(term);

        if (!(inTitle || inSummary || inTopic || inTags)) {
          allMatched = false;
          break;
        }
        if (inTitle) score += 10;
        if (inTopic) score += 4;
        if (inTags) score += 3;
        if (inSummary) score += 2;
      }

      if (allMatched) {
        scored.push({ article: a, score });
      }
    }

    return scored
      .sort((x, y) => y.score - x.score || x.article.title.localeCompare(y.article.title))
      .map((s) => s.article);
  }
}

/**
 * Convenience factory mirroring the constructor.
 * @param {object[]} articles
 * @param {object} [options]
 * @returns {Catalog}
 */
export function createCatalog(articles, options) {
  return new Catalog(articles, options);
}
