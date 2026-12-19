/**
 * Tests for plan lesson labels and status. A lesson may only show as
 * published when the PUBLIC catalog contains its article, and the plan must
 * never show a draft article's own title.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { LESSONS, lessonStatus } from '../src/plan/lessons.js';
import { createApp } from '../src/app.js';
import seedArticles from '../src/content/index.js';

const catalogWith = (...articles) => ({
  getBySlug: (slug) => articles.find((a) => a.slug === slug),
});

test('every lesson has a plan-owned label', () => {
  for (const [id, lesson] of Object.entries(LESSONS)) {
    assert.ok(typeof lesson.label === 'string' && lesson.label.length > 0, id);
  }
});

test('unknown lesson ids are refused', () => {
  assert.throws(() => lessonStatus('nope'), RangeError);
});

test('a lesson with a named article is in review until the public catalog has it', () => {
  assert.equal(lessonStatus('soil').status, 'review');
  assert.equal(lessonStatus('soil', catalogWith()).status, 'review');
  assert.equal(lessonStatus('contam').status, 'planned');
});

test('a lesson is published only when the public catalog returns its article', () => {
  const article = { slug: 'understanding-soil', title: 'Published Soil Title' };
  assert.deepEqual(lessonStatus('soil', catalogWith(article)), {
    status: 'published', label: 'Published Soil Title', slug: 'understanding-soil',
  });
  // A lesson with no named article never becomes published.
  assert.equal(lessonStatus('contam', catalogWith(article)).status, 'planned');
});

test('with today\'s real content, no lesson is published and no draft title leaks', async () => {
  const app = await createApp();
  for (const id of Object.keys(LESSONS)) {
    const shown = lessonStatus(id, app.projection.publicCatalog);
    assert.notEqual(shown.status, 'published', id);
    for (const article of seedArticles) {
      assert.ok(!shown.label.includes(article.title), `${id} shows draft title "${article.title}"`);
    }
  }
});
