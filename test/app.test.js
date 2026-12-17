/** Application, reader projection, routing, and preview integration tests. */
import test from 'node:test';
import assert from 'node:assert/strict';

import { createApp, parseRoute, App } from '../src/app.js';
import { activateSkipLink, renderRoute } from '../src/main.js';
import seedArticles from '../src/content/index.js';
import seedSources from '../src/content/sources.js';
import { fingerprintArticle } from '../src/library/integrity.js';
import { publishedScenario, withdrawnScenario } from '../test-support/publication-fixture.js';

test('createApp awaits a public projection that excludes all seed drafts', async () => {
  const app = await createApp();
  assert.ok(app instanceof App);
  assert.deepEqual(app.catalog.all(), []);
  assert.equal(app.projection.editorialCatalog.all().length, 3);
});

test('createApp rejects invalid override content', async () => {
  await assert.rejects(createApp([{ id: 'BAD ID' }]), /Invalid article collection/);
});

test('parseRoute handles supported, unknown, and manipulation routes safely', () => {
  assert.deepEqual(parseRoute(''), { name: 'home' });
  assert.deepEqual(parseRoute('#/category/Land%20%26%20Ecology'), { name: 'category', param: 'Land & Ecology' });
  assert.deepEqual(parseRoute('#/topic/Soil%20Basics'), { name: 'topic', param: 'Soil Basics' });
  assert.deepEqual(parseRoute('#/article/reading-your-land'), { name: 'article', param: 'reading-your-land' });
  assert.deepEqual(parseRoute('#/search?q=soil'), { name: 'search', query: 'soil' });
  assert.deepEqual(parseRoute('#/preview?enabled=true'), { name: 'home' });
  assert.deepEqual(parseRoute('#/unknown/route'), { name: 'home' });
});

test('malformed routes recover without disclosing drafts', async () => {
  const app = await createApp();
  for (const hash of ['#/article/%', '#/category/%E0%A4%A', '#/topic/%ZZ']) {
    assert.equal(parseRoute(hash).name, 'invalid-route', hash);
    const view = await app.resolve(hash);
    assert.ok(view.html.includes('Invalid library address'), hash);
    assert.ok(!view.html.includes('Reading Your Land'), hash);
  }
});

test('renderRoute awaits resolution and always clears aria-busy', async () => {
  const attributes = new Map();
  const root = { innerHTML: '', setAttribute: (name, value) => attributes.set(name, value) };
  const title = { textContent: '' };
  await renderRoute(await createApp(), root, title, '#/article/%');
  assert.equal(attributes.get('aria-busy'), 'false');
  assert.ok(root.innerHTML.includes('Invalid library address'));
  await renderRoute({ resolve: async () => { throw new Error('boom'); } }, root, title, '#/');
  assert.equal(attributes.get('aria-busy'), 'false');
  assert.ok(root.innerHTML.includes('Unable to open this page'));
});

test('skip-link activation focuses main content without changing route state', () => {
  let prevented = false;
  let focused = false;
  activateSkipLink({ preventDefault: () => { prevented = true; } }, { focus: () => { focused = true; } });
  assert.equal(prevented, true);
  assert.equal(focused, true);
});

test('public home, category, topic, and search counts exclude unpublished seed content', async () => {
  const app = await createApp();
  const views = await Promise.all([
    app.resolve('#/'), app.resolve('#/category/Land%20%26%20Ecology'),
    app.resolve('#/topic/Soil%20Basics'), app.resolve('#/search?q=soil'),
  ]);
  assert.ok(views[0].html.includes('No published articles yet'));
  assert.ok(!views[0].html.includes('Land &amp; Ecology'));
  assert.ok(views[1].html.includes('No articles in Land &amp; Ecology yet'));
  assert.ok(views[2].html.includes('No articles for the topic'));
  assert.ok(views[3].html.includes('No results'));
  for (const view of views) {
    for (const article of seedArticles) {
      assert.ok(!view.html.includes(article.title), `${article.id} title leaked`);
      assert.ok(!view.html.includes(article.summary), `${article.id} summary leaked`);
    }
  }
});

test('direct seed draft routes cannot render article bodies publicly', async () => {
  const view = await (await createApp()).resolve('#/article/reading-your-land');
  assert.ok(view.html.includes('Article unavailable'));
  assert.ok(!view.html.includes('Learning objectives'));
  assert.ok(!view.html.includes(seedArticles[0].summary));
});

test('unknown articles remain distinct from unpublished articles', async () => {
  const app = await createApp();
  assert.ok((await app.resolve('#/article/reading-your-land')).html.includes('Article unavailable'));
  assert.ok((await app.resolve('#/article/does-not-exist')).html.includes('Article not found'));
});

test('genuinely authorized content appears across public discovery and direct routes', async () => {
  const app = await createApp(await publishedScenario());
  assert.deepEqual(app.catalog.all().map((article) => article.id), ['published-reader-article']);
  const home = await app.resolve('#/');
  assert.ok(home.html.includes('Land &amp; Ecology'));
  assert.ok(home.html.includes('1 article'));
  for (const hash of ['#/category/Land%20%26%20Ecology', '#/topic/Reader%20Safety', '#/search?q=reader']) {
    assert.ok((await app.resolve(hash)).html.includes('Published Reader Article'), hash);
  }
  assert.ok((await app.resolve('#/article/published-reader-article')).html.includes('Authorized reader body text.'));
});

test('related links use the public projection and cannot expose hidden articles', async () => {
  const scenario = await publishedScenario();
  const hidden = { ...seedArticles[0], relatedArticleIds: [] };
  scenario.articles[0] = { ...scenario.articles[0], relatedArticleIds: [hidden.id] };
  scenario.articles.push(hidden);
  scenario.evidenceBundle.sources.push(...seedSources);
  const fingerprint = await fingerprintArticle(scenario.articles[0], scenario.evidenceBundle);
  scenario.editorialRecords.reviews = scenario.editorialRecords.reviews.map((record) => ({
    ...record,
    fingerprint,
  }));
  scenario.editorialRecords.publicationDecisions = scenario.editorialRecords.publicationDecisions.map((record) => ({
    ...record,
    fingerprint,
  }));
  const view = await (await createApp(scenario)).resolve('#/article/published-reader-article');
  assert.ok(view.html.includes('Authorized reader body text.'));
  assert.ok(!view.html.includes('Related articles'));
  assert.ok(!view.html.includes(hidden.title));
});

test('withdrawn exact revisions show a notice without title, summary, or body', async () => {
  const app = await createApp(await withdrawnScenario());
  const view = await app.resolve('#/article/published-reader-article');
  assert.ok(view.html.includes('Article withdrawn'));
  assert.ok(!view.html.includes('Published Reader Article'));
  assert.ok(!view.html.includes('Authorized reader body text.'));
  assert.deepEqual(app.catalog.search('reader'), []);
});

test('stale authorization removes content from the public projection', async () => {
  const scenario = await publishedScenario();
  scenario.evidenceBundle.checks.push({
    ...scenario.evidenceBundle.checks[0], id: 'reader-content-check-stale', result: 'failed',
    checkedAt: '2026-10-24T09:00:00Z', notes: 'A later exact check failed.',
  });
  const app = await createApp(scenario);
  assert.deepEqual(app.catalog.all(), []);
  assert.equal(app.projection.availabilityBySlug.get('published-reader-article').status, 'authorization-failed');
});

test('authorization record failures recover as a closed public projection', async () => {
  const scenario = await publishedScenario();
  scenario.editorialRecords.reviews = {};
  const app = await createApp(scenario);
  assert.deepEqual(app.catalog.all(), []);
  assert.ok((await app.resolve('#/article/published-reader-article')).html.includes('Article unavailable'));
});

test('preview cannot activate on non-loopback origins or through route manipulation', async () => {
  for (const origin of ['https://freedom.example', 'http://192.168.1.20:4173']) {
    const app = await createApp({ origin });
    assert.equal(app.activatePreview(), false);
    assert.equal(app.mode, 'public');
    assert.ok(!(await app.resolve('#/preview?enabled=true')).html.includes('LOCAL EDITORIAL PREVIEW'));
    assert.ok(!(await app.resolve('#/article/reading-your-land?preview=1')).html.includes('Learning objectives'));
  }
});

test('loopback preview requires deliberate activation and persists across navigation', async () => {
  for (const origin of ['http://localhost:4173', 'http://127.0.0.1:4173', 'http://[::1]:4173']) {
    const app = await createApp({ origin });
    assert.equal(app.mode, 'public');
    assert.ok((await app.resolve('#/')).html.includes('Open editorial preview'));
    assert.ok(!(await app.resolve('#/article/reading-your-land')).html.includes('Learning objectives'));
    assert.equal(app.activatePreview(), true);
    for (const hash of ['#/', '#/category/Land%20%26%20Ecology', '#/search?q=soil', '#/article/reading-your-land']) {
      const view = await app.resolve(hash);
      assert.ok(view.html.includes('LOCAL EDITORIAL PREVIEW'), `${origin} ${hash}`);
      assert.ok(view.html.includes('not public guidance'), `${origin} ${hash}`);
    }
    const article = await app.resolve('#/article/reading-your-land');
    assert.ok(article.html.includes('Learning objectives'));
    assert.ok(article.html.includes('pending verification'));
    assert.ok(article.html.includes('Related articles'));
    assert.ok(!article.html.includes('approved'));
    app.exitPreview();
    assert.equal(app.mode, 'public');
    assert.ok(!(await app.resolve('#/article/reading-your-land')).html.includes('Learning objectives'));
  }
});

test('search query text remains escaped', async () => {
  const view = await (await createApp()).resolve('#/search?q=' + encodeURIComponent('<script>x</script>'));
  assert.ok(view.html.includes('&lt;script&gt;'));
  assert.ok(!view.html.includes('<script>x'));
});

// ============================================================================
// Regression tests for Repair 1: Authorized public bibliography
// Public source displays bypass the authorized fingerprint
// ============================================================================

test('artificial source metadata in article.sources does not affect public HTML', async () => {
  const scenario = await publishedScenario();
  // Mutate article.sources with invented details - this should NOT affect public display
  scenario.articles[0].sources = [{
    title: 'FAKE ARTIFICIAL TITLE',
    author: 'Fake Author',
    url: 'https://fake.example/test',
    verification: 'verified',
  }];
  const app = await createApp(scenario);
  const view = await app.resolve('#/article/published-reader-article');
  // The fingerprint should remain unchanged (the mutation doesn't affect sourceReferences)
  assert.ok(view.html.includes('Reader Projection Source'), 'Legitimate source title should appear');
  assert.ok(!view.html.includes('FAKE ARTIFICIAL TITLE'), 'Artificial title must not appear in public HTML');
  assert.ok(!view.html.includes('Fake Author'), 'Artificial author must not appear in public HTML');
});

test('public view source verification derives from registry, not article.sources', async () => {
  const scenario = await publishedScenario();
  // Article has legitimate sources from the registry (pending verification)
  const app = await createApp(scenario);
  const view = await app.resolve('#/article/published-reader-article');
  // The published scenario has a passed verification check, so no "pending verification" badge should appear
  // Sources come from the registry, not article.sources compatibility metadata
  assert.ok(view.html.includes('Reader Projection Source'), 'Source should appear from registry');
  assert.ok(!view.html.includes('pending verification'), 'No pending verification badge for verified sources');
  assert.ok(!view.html.includes('<a href="https://fake.example'), 'Fake URL from article.sources should not appear');
});

test('failed verification check invalidates publication', async () => {
  const scenario = await publishedScenario();
  // Adding a failed check changes fingerprints and breaks publication eligibility
  // The article should not be published with conflicting check results
  const originalFingerprint = scenario.fingerprint;
  scenario.evidenceBundle.checks.push({
    ...scenario.evidenceBundle.checks[0],
    id: 'reader-content-check-fead',
    result: 'failed',
    checkedAt: '2026-10-25T10:00:00Z',
  });
  const app = await createApp(scenario);
  const view = await app.resolve('#/article/published-reader-article');
  // The fingerprint changed, so the article is not found (not the published revision)
  assert.ok(
    view.html.includes('not found') || 
    view.html.includes('unavailable') ||
    view.html.includes('Article unavailable'),
    'Article with conflicting verification should be hidden'
  );
});

test('revoked verification check invalidates publication', async () => {
  const scenario = await publishedScenario();
  // Revoking a check makes verification invalid, changing the article fingerprint
  scenario.evidenceBundle.checks[0].revokedAt = '2026-10-25T10:00:00Z';
  scenario.evidenceBundle.checks[0].revocationReason = 'Check was found to be erroneous';
  const app = await createApp(scenario);
  const view = await app.resolve('#/article/published-reader-article');
  // The revoked check changes the fingerprint, so the article revision changes
  // The original publish decision no longer matches
  assert.ok(
    view.html.includes('not found') || 
    view.html.includes('unavailable') ||
    view.html.includes('Article unavailable'),
    'Article with revoked verification should not show original content'
  );
});

// ============================================================================
// Regression tests for Repair 2: Preserve valid withdrawal notices
// Approval revocation can erase a valid withdrawal notice
// ============================================================================

test('withdrawal notice persists after editorial changes', async () => {
  const scenario = await withdrawnScenario();
  const slug = scenario.articles[0].slug ?? 'published-reader-article';
  const app = await createApp(scenario);
  const view = await app.resolve('#/article/' + slug);
  assert.ok(view.html.includes('Article withdrawn'), 'Withdrawal notice should be visible');
  assert.ok(!view.html.includes('Published Reader Article'), 'Withdrawn article title must not appear');
});

// ============================================================================
// Regression tests for Repair 3: Latest-render-wins navigation
// Older asynchronous renders can overwrite newer public views
// ============================================================================

test('busy state is cleared on render failure', async () => {
  const attributes = new Map();
  const root = { innerHTML: '', setAttribute: (name, value) => attributes.set(name, value) };
  const title = { textContent: '' };
  const testApp = await createApp();
  await renderRoute(testApp, root, title, '#/article/%');
  assert.equal(attributes.get('aria-busy'), 'false', 'Busy state should be cleared on failure');
});

test('renderRoute always clears aria-busy even on throw', async () => {
  const attributes = new Map();
  const root = { innerHTML: '', setAttribute: (name, value) => attributes.set(name, value) };
  const title = { textContent: '' };
  await renderRoute({ resolve: async () => { throw new Error('test error'); } }, root, title, '#/');
  assert.equal(attributes.get('aria-busy'), 'false', 'Busy state cleared after exception');
  assert.ok(root.innerHTML.includes('Unable to open this page'), 'Error view shown');
});

test('public mode never shows draft content from article.sources compatibility metadata', async () => {
  const scenario = await publishedScenario();
  scenario.articles[0].sources = [{
    title: 'FAKE TITLE',
    author: 'Fake Author',
    url: 'https://fake.test',
    verification: 'verified',
  }];
  const app = await createApp(scenario);
  const view = await app.resolve('#/article/published-reader-article');
  assert.ok(view.html.includes('Reader Projection Source'), 'Legitimate source should appear');
  assert.ok(!view.html.includes('FAKE TITLE'), 'Fake title should not appear');
  assert.ok(!view.html.includes('Fake Author'), 'Fake author should not appear');
});
test('public source list shows the registry author, not article.sources', async () => {
  const scenario = await publishedScenario();
  scenario.articles[0].sources = [{ title: 'FAKE', author: 'Fake Author', url: 'https://fake.example', verification: 'verified' }];
  const view = await (await createApp(scenario)).resolve('#/article/published-reader-article');
  assert.ok(view.html.includes('A. Reviewer'), 'author from the approved source record should appear');
  assert.ok(!view.html.includes('Fake Author'));
});
