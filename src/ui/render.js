/**
 * FreedomOS - UI rendering (pure, DOM-free string builders).
 *
 * These functions take data (content blocks, articles, lists) and return HTML
 * strings. Every piece of article-supplied text passes through escapeHtml, and
 * links go through safeHref, so untrusted content can never inject markup or
 * script. Keeping rendering pure (string in, string out) lets it be unit-tested
 * in Node without a DOM.
 */

import { escapeHtml, safeHref } from '../library/safe-text.js';

/**
 * Render a single structured content block to safe HTML.
 * @param {object} block
 * @returns {string}
 */
export function renderBlock(block) {
  if (!block || typeof block !== 'object') return '';
  switch (block.type) {
    case 'heading':
      return `<h3 class="block-heading">${escapeHtml(block.text)}</h3>`;
    case 'paragraph':
      return `<p class="block-paragraph">${escapeHtml(block.text)}</p>`;
    case 'note':
      return `<aside class="block-note" role="note">${escapeHtml(block.text)}</aside>`;
    case 'quote': {
      const attr = block.attribution
        ? `<footer class="block-quote-attr">\u2014 ${escapeHtml(block.attribution)}</footer>`
        : '';
      return `<blockquote class="block-quote"><p>${escapeHtml(block.text)}</p>${attr}</blockquote>`;
    }
    case 'list': {
      const tag = block.ordered ? 'ol' : 'ul';
      const items = (block.items ?? [])
        .map((item) => `<li>${escapeHtml(item)}</li>`)
        .join('');
      return `<${tag} class="block-list">${items}</${tag}>`;
    }
    default:
      // Unknown block type: render nothing rather than leaking raw data.
      return '';
  }
}

/**
 * Render an array of content blocks.
 * @param {object[]} blocks
 * @returns {string}
 */
export function renderBlocks(blocks) {
  if (!Array.isArray(blocks)) return '';
  return blocks.map(renderBlock).join('');
}

/** A small, safe badge for review status. */
function reviewBadge(status) {
  const label = escapeHtml(status ?? 'unknown');
  const cls = `badge badge-${escapeHtml(status ?? 'unknown')}`;
  return `<span class="${cls}">${label}</span>`;
}

/**
 * Render the list of source references, marking unverified ones clearly.
 * @param {object[]} sources
 * @returns {string}
 */
export function renderSources(sources) {
  if (!Array.isArray(sources) || sources.length === 0) {
    return '<p class="muted">No sources listed.</p>';
  }
  const items = sources
    .map((s) => {
      const title = escapeHtml(s.title);
      const author = s.author ? ` \u2014 ${escapeHtml(s.author)}` : '';
      const href = safeHref(s.url);
      const titleHtml = href
        ? `<a href="${href}" target="_blank" rel="noopener noreferrer">${title}</a>`
        : title;
      const pending =
        s.verification === 'pending-verification'
          ? ' <span class="badge badge-pending-verification">pending verification</span>'
          : '';
      return `<li>${titleHtml}${author}${pending}</li>`;
    })
    .join('');
  return `<ul class="source-list">${items}</ul>`;
}

/**
 * Render a card for an article in a list (category/search results).
 * @param {object} article
 * @returns {string}
 */
export function renderArticleCard(article) {
  const slug = encodeURIComponent(article.slug);
  return [
    `<article class="card">`,
    `<a class="card-link" href="#/article/${slug}" data-route>`,
    `<h3 class="card-title">${escapeHtml(article.title)}</h3>`,
    `<p class="card-meta">${escapeHtml(article.topic)} \u00b7 ${escapeHtml(article.experienceLevel)} ${reviewBadge(article.reviewStatus)}</p>`,
    `<p class="card-summary">${escapeHtml(article.summary)}</p>`,
    `</a>`,
    `</article>`,
  ].join('');
}

/**
 * Render a list of article cards, with an empty state fallback.
 * @param {object[]} articles
 * @param {string} emptyMessage
 * @returns {string}
 */
export function renderArticleList(articles, emptyMessage) {
  if (!Array.isArray(articles) || articles.length === 0) {
    return `<p class="empty-state">${escapeHtml(emptyMessage ?? 'Nothing here yet.')}</p>`;
  }
  return `<div class="card-grid">${articles.map(renderArticleCard).join('')}</div>`;
}

/**
 * Render the full reading view for one article.
 * @param {object} article
 * @param {object[]} related resolved related articles
 * @param {object[]} [sources] optional sources derived from authoritative registry
 * @returns {string}
 */
export function renderArticleView(article, related = [], sources = null) {
  const objectives = (article.learningObjectives ?? [])
    .map((o) => `<li>${escapeHtml(o)}</li>`)
    .join('');

  const draftBanner =
    article.reviewStatus !== 'reviewed'
      ? `<div class="draft-banner" role="status">This article is marked <strong>${escapeHtml(article.reviewStatus)}</strong> and has not completed editorial review.</div>`
      : '';

  const section = (title, blocks) => {
    if (!Array.isArray(blocks) || blocks.length === 0) return '';
    return `<section class="article-section"><h2>${escapeHtml(title)}</h2>${renderBlocks(blocks)}</section>`;
  };

  const relatedHtml =
    related.length > 0
      ? `<section class="article-section"><h2>Related articles</h2>${renderArticleList(related, '')}</section>`
      : '';

  const reviewedLine =
    article.lastReviewedDate
      ? `Last reviewed ${escapeHtml(article.lastReviewedDate)}`
      : 'Not yet reviewed';

  // Only registry-derived sources may be shown. article.sources is legacy compatibility
  // metadata that the publication fingerprint does not cover, so it is never displayed.
  const displaySources = Array.isArray(sources) ? sources : [];

  return [
    `<article class="article">`,
    `<header class="article-header">`,
    `<p class="breadcrumb"><a href="#/category/${encodeURIComponent(article.primaryCategory)}" data-route>${escapeHtml(article.primaryCategory)}</a> \u203a ${escapeHtml(article.topic)}</p>`,
    `<h1>${escapeHtml(article.title)}</h1>`,
    `<p class="article-summary">${escapeHtml(article.summary)}</p>`,
    `<p class="article-meta">${escapeHtml(article.experienceLevel)} \u00b7 ${reviewBadge(article.reviewStatus)} \u00b7 v${escapeHtml(String(article.contentVersion))} \u00b7 ${reviewedLine}</p>`,
    `</header>`,
    draftBanner,
    `<section class="article-section"><h2>Learning objectives</h2><ul class="block-list">${objectives}</ul></section>`,
    `<section class="article-section"><h2>Overview</h2>${renderBlocks(article.content)}</section>`,
    section('Traditional / low-tech methods', article.traditionalMethods),
    section('Modern methods', article.modernMethods),
    section('Safety considerations', article.safetyConsiderations),
    `<section class="article-section"><h2>Sources</h2>${renderSources(displaySources)}</section>`,
    relatedHtml,
    `</article>`,
  ].join('');
}

/**
 * Render the category list for the home page.
 * @param {{name:string,count:number}[]} categories
 * @returns {string}
 */
export function renderCategoryList(categories) {
  if (!Array.isArray(categories) || categories.length === 0) {
    return `<p class="empty-state">No categories yet.</p>`;
  }
  const cards = categories
    .map(
      (c) =>
        `<a class="category-card" href="#/category/${encodeURIComponent(c.name)}" data-route>` +
        `<h3>${escapeHtml(c.name)}</h3>` +
        `<p class="muted">${escapeHtml(String(c.count))} article${c.count === 1 ? '' : 's'}</p>` +
        `</a>`,
    )
    .join('');
  return `<div class="category-grid">${cards}</div>`;
}
