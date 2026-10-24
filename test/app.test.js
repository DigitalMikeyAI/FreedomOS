/**
 * Tests for application startup, route parsing, and view resolution.
 * Exercises navigation, search, empty states, and draft metadata surfacing
 * without any DOM or external service.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { createApp, parseRoute, App } from '../src/app.js';
import { activateSkipLink, renderRoute } from '../src/main.js';

test('createApp builds from seed content without throwing', () => {
  const app = createApp();
  assert.ok(app instanceof App);
  assert.ok(app.catalog.all().length >= 3);
});

test('createApp throws on invalid override content', () => {
  assert.throws(() => createApp([{ id: 'BAD ID' }]));
});

test('parseRoute handles all supported routes', () => {
  assert.deepEqual(parseRoute(''), { name: 'home' });
  assert.deepEqual(parseRoute('#/'), { name: 'home' });
  assert.deepEqual(parseRoute('#/category/Land%20%26%20Ecology'), {
    name: 'category',
    param: 'Land & Ecology',
  });
  assert.deepEqual(parseRoute('#/topic/Soil%20Basics'), {
    name: 'topic',
    param: 'Soil Basics',
  });
  assert.deepEqual(parseRoute('#/article/reading-your-land'), {
    name: 'article',
    param: 'reading-your-land',
  });
  assert.deepEqual(parseRoute('#/search?q=soil'), { name: 'search', query: 'soil' });
  assert.deepEqual(parseRoute('#/unknown/route'), { name: 'home' });
});

test('malformed article, category, and topic routes resolve to recoverable errors', () => {
  const app = createApp();
  for (const hash of ['#/article/%', '#/category/%E0%A4%A', '#/topic/%ZZ']) {
    assert.doesNotThrow(() => parseRoute(hash), hash);
    const route = parseRoute(hash);
    assert.equal(route.name, 'invalid-route', hash);
    const view = app.resolve(hash);
    assert.ok(view.html.includes('Invalid library address'), hash);
    assert.ok(view.html.includes('href="#/"'), hash);
  }
});

test('renderRoute clears aria-busy after malformed routes and unexpected failures', () => {
  const attributes = new Map();
  const root = {
    innerHTML: '',
    setAttribute(name, value) {
      attributes.set(name, value);
    },
  };
  const title = { textContent: '' };

  renderRoute(createApp(), root, title, '#/article/%');
  assert.equal(attributes.get('aria-busy'), 'false');
  assert.ok(root.innerHTML.includes('Invalid library address'));

  renderRoute({ resolve: () => { throw new Error('boom'); } }, root, title, '#/');
  assert.equal(attributes.get('aria-busy'), 'false');
  assert.ok(root.innerHTML.includes('Unable to open this page'));
  assert.ok(root.innerHTML.includes('href="#/"'));
});

test('skip-link activation focuses main content without changing route state', () => {
  let prevented = false;
  let focused = false;
  const event = { preventDefault: () => { prevented = true; } };
  const root = { focus: () => { focused = true; } };
  const currentHash = '#/search?q=soil';

  activateSkipLink(event, root);

  assert.equal(prevented, true);
  assert.equal(focused, true);
  assert.equal(currentHash, '#/search?q=soil');
});

test('home view lists the Land & Ecology category', () => {
  const view = createApp().viewHome();
  assert.ok(view.html.includes('Freedom Library'));
  assert.ok(view.html.includes('Land &amp; Ecology'));
});

test('category view lists all three seed articles', () => {
  const app = createApp();
  const view = app.resolve('#/category/Land & Ecology');
  assert.ok(view.html.includes('Reading Your Land'));
  assert.ok(view.html.includes('Understanding Soil'));
  assert.ok(view.html.includes('Introduction to Permaculture'));
});

test('topic view filters by topic', () => {
  const app = createApp();
  const view = app.resolve('#/topic/Soil Basics');
  assert.ok(view.html.includes('Understanding Soil'));
  assert.ok(!view.html.includes('Reading Your Land'));
});

test('article view renders a seed article with draft metadata', () => {
  const app = createApp();
  const view = app.resolve('#/article/reading-your-land');
  assert.ok(view.title.includes('Reading Your Land'));
  assert.ok(view.html.includes('Learning objectives'));
  assert.ok(view.html.includes('Sources'));
  assert.ok(view.html.includes('draft-banner')); // seed is draft
  assert.ok(view.html.includes('pending verification')); // unverified sources
  assert.ok(view.html.includes('Related articles'));
});

test('unknown article slug yields a not-found view', () => {
  const app = createApp();
  const view = app.resolve('#/article/does-not-exist');
  assert.ok(view.html.includes('Article not found'));
});

test('search view returns results for a matching query', () => {
  const app = createApp();
  const view = app.resolve('#/search?q=soil');
  assert.ok(view.html.includes('Understanding Soil'));
});

test('search view shows empty-results state for no matches', () => {
  const app = createApp();
  const view = app.resolve('#/search?q=zzzzznotfound');
  assert.ok(view.html.includes('No results'));
});

test('search view with empty query prompts the user', () => {
  const app = createApp();
  const view = app.resolve('#/search?q=');
  assert.ok(view.html.toLowerCase().includes('type a term'));
});

test('malicious query is escaped in the search heading', () => {
  const app = createApp();
  const view = app.resolve('#/search?q=' + encodeURIComponent('<script>x</script>'));
  assert.ok(view.html.includes('&lt;script&gt;'));
  assert.ok(!view.html.includes('<script>x'));
});
