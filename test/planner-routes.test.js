/**
 * Tests for the planner routes in the app: landing at #/, questionnaire at
 * #/start, plan at #/plan, library home at #/library.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { createApp, parseRoute } from '../src/app.js';
import seedArticles from '../src/content/index.js';
import { publishedScenario } from '../test-support/publication-fixture.js';

const now = () => new Date(2027, 2, 15); // March

test('parseRoute knows the planner and library routes', () => {
  assert.deepEqual(parseRoute('#/start'), { name: 'start' });
  assert.deepEqual(parseRoute('#/plan'), { name: 'plan' });
  assert.deepEqual(parseRoute('#/library'), { name: 'library' });
  assert.deepEqual(parseRoute('#/plan/extra'), { name: 'home' });
  assert.deepEqual(parseRoute('#/'), { name: 'home' });
});

test('landing page shows the planner, Sam and the honest library state', async () => {
  const view = await (await createApp({ now })).resolve('#/');
  assert.equal(view.title, 'FreedomOS \u2014 Plan your land');
  assert.ok(view.html.includes('Your land has a plan'));
  assert.ok(view.html.includes('Meet Sam.'));
  assert.ok(view.html.includes('Your year, starting March'));
  assert.ok(view.html.includes('No published articles yet'));
  assert.ok(view.html.includes('href="#/library"'));
});

test('landing page never shows draft titles, even in editorial preview', async () => {
  const app = await createApp({ now, origin: 'http://localhost:4173' });
  assert.equal(app.activatePreview(), true);
  const view = await app.resolve('#/');
  assert.ok(view.html.includes('LOCAL EDITORIAL PREVIEW'));
  assert.ok(view.html.includes('Lesson: soil basics &middot; in review'));
  for (const article of seedArticles) {
    assert.ok(!view.html.includes(article.title), `${article.id} title leaked`);
  }
});

test('library route is the library home and lists authorized categories', async () => {
  const empty = await (await createApp()).resolve('#/library');
  assert.equal(empty.title, 'FreedomOS \u2014 Freedom Library');
  assert.ok(empty.html.includes('<h1>Freedom Library</h1>'));
  assert.ok(empty.html.includes('No published articles yet'));
  const published = await (await createApp(await publishedScenario())).resolve('#/library');
  assert.ok(published.html.includes('Land &amp; Ecology'));
});

test('start and plan routes hand off to the browser planner', async () => {
  const app = await createApp();
  const start = await app.resolve('#/start');
  const plan = await app.resolve('#/plan');
  assert.ok(start.html.includes('data-planner-mount="start"'));
  assert.ok(plan.html.includes('data-planner-mount="plan"'));
  assert.equal(start.title, 'Start your plan \u2014 FreedomOS');
});

test('library pages link back to the library, not the landing page', async () => {
  const app = await createApp();
  const category = await app.resolve('#/category/Land%20%26%20Ecology');
  assert.ok(category.html.includes('<a href="#/library" data-route>Library</a>'));
  const unavailable = await app.resolve('#/article/reading-your-land');
  assert.ok(unavailable.html.includes('href="#/library"'));
});
