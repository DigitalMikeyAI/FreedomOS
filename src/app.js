/**
 * FreedomOS - Application startup / integration.
 *
 * `createApp` is the composition root: it builds a validated Catalog from the
 * seed content and exposes a route resolver that maps a hash route to a view
 * descriptor ({ title, html }). It deliberately does NOT touch the DOM, so the
 * same logic can be exercised in Node tests. The browser entry (main.js)
 * consumes this and performs the actual DOM mounting.
 */

import { Catalog } from './library/catalog.js';
import {
  renderArticleList,
  renderArticleView,
  renderCategoryList,
} from './ui/render.js';
import { escapeHtml } from './library/safe-text.js';
import seedArticles from './content/index.js';
import { evidenceBundle } from './content/sources.js';

/**
 * Parse a hash route string into a structured route.
 * Supported routes:
 *   #/                         -> home
 *   #/category/<name>          -> category listing
 *   #/topic/<name>             -> topic listing
 *   #/article/<slug>           -> article reading view
 *   #/search?q=<query>         -> search results
 * Unknown routes resolve to { name: 'home' }. Malformed encoded route
 * segments resolve to a recoverable error route instead of throwing.
 *
 * @param {string} hash e.g. location.hash
 * @returns {{name:string, param?:string, query?:string, message?:string}}
 */
export function parseRoute(hash) {
  const raw = (hash ?? '').replace(/^#/, '');
  if (raw === '' || raw === '/') return { name: 'home' };

  const [pathPart, queryPart = ''] = raw.split('?');
  const segments = pathPart.split('/').filter(Boolean); // drop leading empty

  if (['category', 'topic', 'article'].includes(segments[0]) && segments[1]) {
    const encoded = segments[0] === 'article' ? segments[1] : segments.slice(1).join('/');
    try {
      return { name: segments[0], param: decodeURIComponent(encoded) };
    } catch (error) {
      if (error instanceof URIError) {
        return {
          name: 'invalid-route',
          message: 'This library address contains invalid encoded text.',
        };
      }
      throw error;
    }
  }
  if (segments[0] === 'search') {
    const params = new URLSearchParams(queryPart);
    return { name: 'search', query: params.get('q') ?? '' };
  }
  return { name: 'home' };
}

export class App {
  /**
   * @param {object[]} articles
   */
  constructor(articles) {
    // Catalog validates the collection and throws with actionable errors if the
    // content is malformed. Startup failing loudly here is intentional.
    this.catalog = new Catalog(articles, { evidenceBundle });
  }

  /** The home view: welcome + category grid. */
  viewHome() {
    const categories = this.catalog.categories();
    const html = [
      `<section class="hero">`,
      `<h1>Freedom Library</h1>`,
      `<p>Practical, source-backed knowledge for self-reliant living. Browse a category or search to begin \u2014 no account needed.</p>`,
      `</section>`,
      `<section><h2>Categories</h2>${renderCategoryList(categories)}</section>`,
    ].join('');
    return { title: 'FreedomOS \u2014 Freedom Library', html };
  }

  /** Category listing view. */
  viewCategory(name) {
    const articles = this.catalog.articlesByCategory(name);
    const topics = this.catalog.topics(name);
    const topicLinks =
      topics.length > 0
        ? `<nav class="topic-nav" aria-label="Topics">${topics
            .map(
              (t) =>
                `<a class="chip" href="#/topic/${encodeURIComponent(t)}" data-route>${escapeHtml(t)}</a>`,
            )
            .join('')}</nav>`
        : '';
    const html = [
      `<p class="breadcrumb"><a href="#/" data-route>Home</a> \u203a ${escapeHtml(name)}</p>`,
      `<h1>${escapeHtml(name)}</h1>`,
      topicLinks,
      renderArticleList(articles, `No articles in ${name} yet.`),
    ].join('');
    return { title: `${name} \u2014 Freedom Library`, html };
  }

  /** Topic listing view. */
  viewTopic(topic) {
    const articles = this.catalog.articlesByTopic(topic);
    const html = [
      `<p class="breadcrumb"><a href="#/" data-route>Home</a> \u203a ${escapeHtml(topic)}</p>`,
      `<h1>${escapeHtml(topic)}</h1>`,
      renderArticleList(articles, `No articles for the topic "${topic}" yet.`),
    ].join('');
    return { title: `${topic} \u2014 Freedom Library`, html };
  }

  /** Article reading view, or a not-found view. */
  viewArticle(slug) {
    const article = this.catalog.getBySlug(slug);
    if (!article) {
      return {
        title: 'Not found \u2014 Freedom Library',
        html: `<div class="error-state"><h1>Article not found</h1><p>No article matches "${escapeHtml(slug)}".</p><p><a href="#/" data-route>Return home</a></p></div>`,
      };
    }
    const related = this.catalog.relatedArticles(article.id);
    return {
      title: `${article.title} \u2014 Freedom Library`,
      html: renderArticleView(article, related),
    };
  }

  /** Search results view, including the empty-query and no-results states. */
  viewSearch(query) {
    const q = (query ?? '').trim();
    const results = q === '' ? [] : this.catalog.search(q);
    const heading =
      q === ''
        ? `<h1>Search</h1><p class="muted">Type a term above to search titles, summaries, topics, and tags.</p>`
        : `<h1>Search results for \u201c${escapeHtml(q)}\u201d</h1>`;
    const list =
      q === ''
        ? ''
        : renderArticleList(results, `No results for \u201c${q}\u201d. Try a different term.`);
    return { title: `Search \u2014 Freedom Library`, html: `${heading}${list}` };
  }

  /** Recoverable view for an address that cannot be decoded safely. */
  viewInvalidRoute(message) {
    return {
      title: 'Invalid address \u2014 Freedom Library',
      html: [
        `<div class="error-state">`,
        `<h1>Invalid library address</h1>`,
        `<p>${escapeHtml(message ?? 'This library address could not be read.')}</p>`,
        `<p><a href="#/" data-route>Return to the library</a></p>`,
        `</div>`,
      ].join(''),
    };
  }

  /**
   * Resolve a route (string hash or parsed route object) to a view descriptor.
   * @param {string|object} route
   * @returns {{title:string, html:string}}
   */
  resolve(route) {
    const r = typeof route === 'string' ? parseRoute(route) : route;
    switch (r.name) {
      case 'category':
        return this.viewCategory(r.param);
      case 'topic':
        return this.viewTopic(r.param);
      case 'article':
        return this.viewArticle(r.param);
      case 'search':
        return this.viewSearch(r.query);
      case 'invalid-route':
        return this.viewInvalidRoute(r.message);
      case 'home':
      default:
        return this.viewHome();
    }
  }
}

/**
 * Composition root. Builds the app from seed content by default.
 * @param {object[]} [articles] override content (used by tests)
 * @returns {App}
 */
export function createApp(articles = seedArticles) {
  return new App(articles);
}
