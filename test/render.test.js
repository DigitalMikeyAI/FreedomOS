/**
 * Tests for safe rendering of untrusted text and content blocks.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { escapeHtml, safeHref } from '../src/library/safe-text.js';
import {
  renderBlock,
  renderBlocks,
  renderSources,
  renderArticleList,
  renderArticleView,
  renderCategoryList,
} from '../src/ui/render.js';

test('escapeHtml escapes dangerous characters', () => {
  assert.equal(
    escapeHtml('<script>alert("x")&\'</script>'),
    '&lt;script&gt;alert(&quot;x&quot;)&amp;&#39;&lt;/script&gt;',
  );
});

test('escapeHtml coerces null/undefined to empty string', () => {
  assert.equal(escapeHtml(null), '');
  assert.equal(escapeHtml(undefined), '');
});

test('safeHref allows http(s)/mailto and rejects script urls', () => {
  assert.ok(safeHref('https://example.org/'));
  assert.ok(safeHref('http://example.org/'));
  assert.ok(safeHref('mailto:a@b.co'));
  assert.equal(safeHref('javascript:alert(1)'), null);
  assert.equal(safeHref('data:text/html,<script>'), null);
  assert.equal(safeHref(''), null);
  assert.equal(safeHref(null), null);
});

test('renderBlock escapes untrusted text and never emits raw markup', () => {
  const html = renderBlock({ type: 'paragraph', text: '<img src=x onerror=alert(1)>' });
  assert.ok(html.includes('&lt;img'));
  assert.ok(!html.includes('<img'));
});

test('renderBlock handles each supported type', () => {
  assert.ok(renderBlock({ type: 'heading', text: 'H' }).includes('<h3'));
  assert.ok(renderBlock({ type: 'note', text: 'N' }).includes('block-note'));
  assert.ok(
    renderBlock({ type: 'quote', text: 'Q', attribution: 'Me' }).includes('block-quote-attr'),
  );
  assert.ok(renderBlock({ type: 'list', ordered: true, items: ['x'] }).includes('<ol'));
  assert.ok(renderBlock({ type: 'list', items: ['x'] }).includes('<ul'));
});

test('renderBlock ignores unknown block types', () => {
  assert.equal(renderBlock({ type: 'iframe', text: 'x' }), '');
  assert.equal(renderBlock(null), '');
});

test('list items are individually escaped', () => {
  const html = renderBlock({ type: 'list', items: ['<b>one</b>', 'two'] });
  assert.ok(html.includes('&lt;b&gt;one&lt;/b&gt;'));
  assert.ok(!html.includes('<b>'));
});

test('renderBlocks joins and tolerates non-array', () => {
  assert.equal(renderBlocks('nope'), '');
  const html = renderBlocks([
    { type: 'heading', text: 'A' },
    { type: 'paragraph', text: 'B' },
  ]);
  assert.ok(html.includes('<h3') && html.includes('<p'));
});

test('renderSources marks pending verification and omits unsafe urls', () => {
  const html = renderSources([
    { title: 'Verified', url: 'https://ok.example', verification: 'verified' },
    { title: 'Pending', verification: 'pending-verification' },
    { title: 'Bad URL', url: 'javascript:alert(1)', verification: 'verified' },
  ]);
  assert.ok(html.includes('pending verification'));
  assert.ok(html.includes('href="https://ok.example'));
  assert.ok(!html.includes('javascript:'));
});

test('renderSources empty state', () => {
  assert.ok(renderSources([]).includes('No sources'));
});

test('renderArticleList shows empty state for no results', () => {
  assert.ok(renderArticleList([], 'Nothing found').includes('Nothing found'));
});

test('renderArticleList escapes titles/summaries in cards', () => {
  const article = {
    slug: 'x',
    title: '<evil>',
    topic: 'T',
    experienceLevel: 'beginner',
    reviewStatus: 'draft',
    summary: '<xss>',
  };
  const html = renderArticleList([article], '');
  assert.ok(html.includes('&lt;evil&gt;'));
  assert.ok(html.includes('&lt;xss&gt;'));
  assert.ok(!html.includes('<evil>'));
});

test('renderArticleView shows draft banner for non-reviewed and escapes content', () => {
  const article = {
    id: 'x',
    slug: 'x',
    title: 'T',
    summary: 'S',
    primaryCategory: 'C',
    topic: 'Topic',
    experienceLevel: 'beginner',
    learningObjectives: ['obj'],
    content: [{ type: 'paragraph', text: '<script>bad</script>' }],
    sources: [],
    contentVersion: 1,
    reviewStatus: 'draft',
    lastReviewedDate: null,
  };
  const html = renderArticleView(article, []);
  assert.ok(html.includes('draft-banner'));
  assert.ok(html.includes('&lt;script&gt;bad'));
  assert.ok(!html.includes('<script>bad'));
  assert.ok(html.includes('Not yet reviewed'));
});

test('renderArticleView hides draft banner when reviewed', () => {
  const article = {
    id: 'x',
    slug: 'x',
    title: 'T',
    summary: 'S',
    primaryCategory: 'C',
    topic: 'Topic',
    experienceLevel: 'beginner',
    learningObjectives: ['obj'],
    content: [{ type: 'paragraph', text: 'ok' }],
    sources: [],
    contentVersion: 2,
    reviewStatus: 'reviewed',
    lastReviewedDate: '2026-01-01',
  };
  const html = renderArticleView(article, []);
  assert.ok(!html.includes('draft-banner'));
  assert.ok(html.includes('Last reviewed 2026-01-01'));
});

test('renderCategoryList renders counts and empty state', () => {
  assert.ok(renderCategoryList([]).includes('No categories'));
  const html = renderCategoryList([{ name: 'Land & Ecology', count: 3 }]);
  assert.ok(html.includes('Land &amp; Ecology'));
  assert.ok(html.includes('3 articles'));
});

test('renderArticleView never falls back to unapproved article.sources', () => {
  const article = {
    id: 'x', slug: 'x', title: 'T', summary: 'S', primaryCategory: 'C', topic: 'Topic',
    experienceLevel: 'beginner', learningObjectives: ['obj'],
    content: [{ type: 'paragraph', text: 'body' }],
    sources: [{ title: 'LEGACY UNAPPROVED', author: 'Nobody', url: 'https://legacy.example', verification: 'verified' }],
    contentVersion: 1, reviewStatus: 'draft', lastReviewedDate: null,
  };
  for (const html of [renderArticleView(article, []), renderArticleView(article, [], null)]) {
    assert.ok(!html.includes('LEGACY UNAPPROVED'));
    assert.ok(!html.includes('legacy.example'));
    assert.ok(html.includes('No sources listed.'));
  }
});
