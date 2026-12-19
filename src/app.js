/**
 * FreedomOS - Application startup / integration.
 *
 * `createApp` is the composition root: it builds a validated Catalog from the
 * seed content and exposes a route resolver that maps a hash route to a view
 * descriptor ({ title, html }). It deliberately does NOT touch the DOM, so the
 * same logic can be exercised in Node tests. The browser entry (main.js)
 * consumes this and performs the actual DOM mounting.
 */

import {
  renderArticleList,
  renderArticleView,
  renderCategoryList,
} from './ui/render.js';
import { escapeHtml } from './library/safe-text.js';
import seedArticles from './content/index.js';
import { evidenceBundle } from './content/sources.js';
import editorialRecords from './content/editorial-records.js';
import { createReaderProjection } from './library/reader-projection.js';
import { PreviewSession } from './library/preview.js';
import { renderLanding } from './ui/planner-render.js';
import { buildPlan } from './plan/schedule.js';
import { SAMPLE_ANSWERS } from './plan/questions.js';

/**
 * Parse a hash route string into a structured route.
 * Supported routes:
 *   #/                         -> home (land planner landing page)
 *   #/start                    -> planner questionnaire
 *   #/plan                     -> the person's saved plan
 *   #/library                  -> Freedom Library home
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
  if (['start', 'plan', 'library'].includes(segments[0]) && segments.length === 1) {
    return { name: segments[0] };
  }
  if (segments[0] === 'search') {
    const params = new URLSearchParams(queryPart);
    return { name: 'search', query: params.get('q') ?? '' };
  }
  return { name: 'home' };
}

export class App {
  /**
   * @param {object} projection
   * @param {PreviewSession} previewSession
   */
  constructor(projection, previewSession, { now = () => new Date() } = {}) {
    this.projection = projection;
    this.previewSession = previewSession;
    this.catalog = projection.publicCatalog;
    this.now = now;
  }

  get mode() {
    return this.previewSession.active ? 'preview' : 'public';
  }

  activatePreview() {
    const activated = this.previewSession.activate();
    if (activated) this.catalog = this.projection.editorialCatalog;
    return activated;
  }

  exitPreview() {
    this.previewSession.exit();
    this.catalog = this.projection.publicCatalog;
  }

  wrapView(view) {
    if (this.mode === 'preview') {
      return {
        ...view,
        html: [
          `<aside class="preview-banner" role="alert">`,
          `<div><strong>LOCAL EDITORIAL PREVIEW</strong><br />Content is unpublished, unverified, and not public guidance.</div>`,
          `<button type="button" class="preview-exit" data-preview-action="exit">Exit preview</button>`,
          `</aside>`,
          view.html,
        ].join(''),
      };
    }
    if (!this.previewSession.available) return view;
    return {
      ...view,
      html: [
        `<aside class="preview-entry" aria-label="Local editorial tools">`,
        `<p><strong>Local development:</strong> unpublished material is hidden.</p>`,
        `<button type="button" data-preview-action="activate">Open editorial preview</button>`,
        `</aside>`,
        view.html,
      ].join(''),
    };
  }

  /** Published categories, or the honest empty state. */
  librarySection() {
    const categories = this.catalog.categories();
    return categories.length > 0
      ? `<section><h2>Categories</h2>${renderCategoryList(categories)}</section>`
      : `<section class="empty-library"><h2>No published articles yet</h2><p>The library currently has no publication-authorized guidance. Drafts and unresolved-source material are not shown publicly.</p></section>`;
  }

  /**
   * The landing page: hero, how it works, Sam's sample plan, trust, library.
   * Lesson pills always use the PUBLIC catalog, even in editorial preview.
   */
  viewHome() {
    const today = this.now();
    const samplePlan = buildPlan({ ...SAMPLE_ANSWERS, startMonth: today.getMonth() }, { today });
    const librarySection = [
      `<p class="kicker mono">Freedom Library</p>`,
      this.librarySection(),
      `<p><a href="#/library" data-route>Open the library</a></p>`,
    ].join('');
    const html = renderLanding({
      samplePlan,
      publicCatalog: this.projection.publicCatalog,
      librarySection,
    });
    return { title: 'FreedomOS \u2014 Plan your land', html };
  }

  /** The library home view: welcome + category grid. */
  viewLibrary() {
    const html = [
      `<section class="hero">`,
      `<h1>Freedom Library</h1>`,
      `<p>Publication-authorized knowledge for self-reliant living. Browse a category or search to begin \u2014 no account needed.</p>`,
      `</section>`,
      this.librarySection(),
    ].join('');
    return { title: 'FreedomOS \u2014 Freedom Library', html };
  }

  /**
   * Planner screens that depend on what is saved on this device. The app
   * stays DOM-free, so it returns a placeholder that main.js fills in.
   */
  viewPlannerMount(which) {
    const titles = { start: 'Start your plan', plan: 'Your plan' };
    return {
      title: `${titles[which]} \u2014 FreedomOS`,
      html: `<div data-planner-mount="${which}"><p class="muted">Loading\u2026</p></div>`,
    };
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
      `<p class="breadcrumb"><a href="#/library" data-route>Library</a> \u203a ${escapeHtml(name)}</p>`,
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
      `<p class="breadcrumb"><a href="#/library" data-route>Library</a> \u203a ${escapeHtml(topic)}</p>`,
      `<h1>${escapeHtml(topic)}</h1>`,
      renderArticleList(articles, `No articles for the topic "${topic}" yet.`),
    ].join('');
    return { title: `${topic} \u2014 Freedom Library`, html };
  }

  /** Article reading view, or a not-found view. */
  viewArticle(slug) {
    const article = this.catalog.getBySlug(slug);
    if (!article) {
      const availability = this.projection.availabilityBySlug.get(slug);
      if (this.mode === 'public' && availability?.status === 'withdrawn') {
        return {
          title: 'Withdrawn article \u2014 Freedom Library',
          html: `<div class="withdrawal-state" role="status"><h1>Article withdrawn</h1><p>This exact article revision has been withdrawn and is no longer available as public guidance.</p><p><a href="#/library" data-route>Return to the library</a></p></div>`,
        };
      }
      if (this.mode === 'public' && availability) {
        return {
          title: 'Unavailable \u2014 Freedom Library',
          html: `<div class="error-state"><h1>Article unavailable</h1><p>This article is not available in the public library.</p><p><a href="#/library" data-route>Return to the library</a></p></div>`,
        };
      }
      return {
        title: 'Not found \u2014 Freedom Library',
        html: `<div class="error-state"><h1>Article not found</h1><p>No article matches "${escapeHtml(slug)}".</p><p><a href="#/" data-route>Return home</a></p></div>`,
      };
    }
    const related = this.catalog.relatedArticles(article.id);
    const sources = this.projection.sourcesBySlug.get(article.slug) ?? [];
    return {
      title: `${article.title} — Freedom Library`,
      html: renderArticleView(article, related, sources),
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
        `<p><a href="#/library" data-route>Return to the library</a></p>`,
        `</div>`,
      ].join(''),
    };
  }

  /**
   * Resolve a route (string hash or parsed route object) to a view descriptor.
   * @param {string|object} route
   * @returns {{title:string, html:string}}
   */
  async resolve(route) {
    const r = typeof route === 'string' ? parseRoute(route) : route;
    let view;
    switch (r.name) {
      case 'category':
        view = this.viewCategory(r.param);
        break;
      case 'topic':
        view = this.viewTopic(r.param);
        break;
      case 'article':
        view = this.viewArticle(r.param);
        break;
      case 'search':
        view = this.viewSearch(r.query);
        break;
      case 'library':
        view = this.viewLibrary();
        break;
      case 'start':
      case 'plan':
        view = this.viewPlannerMount(r.name);
        break;
      case 'invalid-route':
        view = this.viewInvalidRoute(r.message);
        break;
      case 'home':
      default:
        view = this.viewHome();
    }
    return this.wrapView(view);
  }
}

/**
 * Composition root. Builds the app from seed content by default.
 * @param {object|object[]} [input] dependency overrides (used by tests)
 * @returns {Promise<App>}
 */
export async function createApp(input = {}) {
  const options = Array.isArray(input) ? { articles: input } : input;
  const articles = options.articles ?? seedArticles;
  const records = options.editorialRecords ?? editorialRecords;
  const evidence = options.evidenceBundle ?? evidenceBundle;
  const projection = await createReaderProjection({
    articles,
    evidenceBundle: evidence,
    editorialRecords: records,
  });
  return new App(projection, new PreviewSession(options.origin), { now: options.now });
}
