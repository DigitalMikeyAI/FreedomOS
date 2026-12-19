import test from 'node:test';
import assert from 'node:assert/strict';
import { checkArticle } from '../tools/check-article.js';
import { articles } from '../src/content/index.js';
import { evidenceBundle } from '../src/content/sources.js';
import editorialRecords from '../src/content/editorial-records.js';
import { publishedScenario } from '../test-support/publication-fixture.js';

test('checker reports every seed article as not ready, with reasons and a fingerprint', async () => {
  for (const article of articles) {
    const report = await checkArticle(article, evidenceBundle, editorialRecords);
    assert.equal(report.ready, false, article.slug);
    assert.ok(report.blockers.length > 0, article.slug);
    assert.match(report.fingerprint, /^[a-f0-9]{64}$/);
  }
});

test('checker reports a genuinely approved article as ready', async () => {
  const scenario = await publishedScenario();
  const report = await checkArticle(scenario.articles[0], scenario.evidenceBundle, scenario.editorialRecords);
  assert.deepEqual(report.blockers, []);
  assert.equal(report.ready, true);
  assert.equal(report.fingerprint, scenario.fingerprint);
});

test('checker is read-only and does not change the records it is given', async () => {
  const before = JSON.stringify([articles, evidenceBundle, editorialRecords]);
  await checkArticle(articles[0], evidenceBundle, editorialRecords);
  assert.equal(JSON.stringify([articles, evidenceBundle, editorialRecords]), before);
});
