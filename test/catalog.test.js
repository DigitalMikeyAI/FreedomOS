/**
 * Tests for Catalog queries and search.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { Catalog } from '../src/library/catalog.js';
import { REVIEW_POLICY_VERSION, SCHEMA_VERSION } from '../src/library/schema.js';

function makeArticle(overrides = {}) {
  return {
    schemaVersion: SCHEMA_VERSION,
    id: 'a',
    slug: 'a',
    title: 'Alpha',
    summary: 'Summary alpha.',
    primaryCategory: 'Land & Ecology',
    categories: ['Land & Ecology'],
    tags: ['soil'],
    topic: 'Soil Basics',
    experienceLevel: 'beginner',
    learningObjectives: ['x'],
    content: [{ id: 'content-001', type: 'paragraph', text: 'body' }],
    traditionalMethods: [],
    modernMethods: [],
    safetyConsiderations: [],
    sourceReferences: [],
    claims: [],
    evidenceLinks: [],
    claimAssessments: [],
    safetyClassification: {
      riskLevel: 'unassessed',
      actionability: 'unassessed',
      domainTags: [],
      rationale: 'Not assessed.',
      assessedBy: null,
      assessedAt: null,
    },
    sources: [],
    relatedArticleIds: [],
    relatedToolIds: [],
    contentVersion: 1,
    reviewPolicyVersion: REVIEW_POLICY_VERSION,
    reviewStatus: 'draft',
    lastReviewedDate: null,
    publicationStatus: 'unpublished',
    ...overrides,
  };
}

function sampleCatalog() {
  const a = makeArticle({
    id: 'a',
    slug: 'alpha',
    title: 'Reading Your Land',
    summary: 'Observe sun and water.',
    topic: 'Site Observation',
    tags: ['observation', 'water'],
    relatedArticleIds: ['b'],
  });
  const b = makeArticle({
    id: 'b',
    slug: 'beta',
    title: 'Understanding Soil',
    summary: 'Texture and structure.',
    topic: 'Soil Basics',
    tags: ['soil', 'texture'],
    relatedArticleIds: ['a', 'c'].slice(0, 1), // -> ['a']
  });
  const c = makeArticle({
    id: 'c',
    slug: 'gamma',
    title: 'Permaculture Intro',
    summary: 'Observation before intervention.',
    primaryCategory: 'Design',
    categories: ['Design'],
    topic: 'Design Principles',
    tags: ['permaculture', 'observation'],
    relatedArticleIds: [],
  });
  return new Catalog([a, b, c]);
}

test('constructor throws on invalid collection', () => {
  assert.throws(() => new Catalog([makeArticle({ id: 'BAD ID' })]), /Invalid article collection/);
});

test('constructor can skip validation', () => {
  const cat = new Catalog([makeArticle({ id: 'BAD ID' })], { validate: false });
  assert.equal(cat.all().length, 1);
});

test('getById and getBySlug', () => {
  const cat = sampleCatalog();
  assert.equal(cat.getById('a').title, 'Reading Your Land');
  assert.equal(cat.getBySlug('beta').title, 'Understanding Soil');
  assert.equal(cat.getById('missing'), null);
  assert.equal(cat.getBySlug('missing'), null);
});

test('categories returns names with counts', () => {
  const cats = sampleCatalog().categories();
  const byName = Object.fromEntries(cats.map((c) => [c.name, c.count]));
  assert.equal(byName['Land & Ecology'], 2);
  assert.equal(byName['Design'], 1);
});

test('articlesByCategory is case-insensitive and sorted', () => {
  const cat = sampleCatalog();
  const arts = cat.articlesByCategory('land & ecology');
  assert.deepEqual(
    arts.map((a) => a.title),
    ['Reading Your Land', 'Understanding Soil'],
  );
});

test('topics lists distinct topics, scoped by category', () => {
  const cat = sampleCatalog();
  assert.deepEqual(cat.topics('Land & Ecology'), ['Site Observation', 'Soil Basics']);
  assert.ok(cat.topics().includes('Design Principles'));
});

test('articlesByTopic returns matching articles', () => {
  const cat = sampleCatalog();
  const arts = cat.articlesByTopic('Soil Basics');
  assert.deepEqual(arts.map((a) => a.id), ['b']);
});

test('relatedArticles resolves ids and drops self/dangling', () => {
  const cat = sampleCatalog();
  assert.deepEqual(cat.relatedArticles('a').map((x) => x.id), ['b']);
  assert.deepEqual(cat.relatedArticles('c'), []);
  assert.deepEqual(cat.relatedArticles('missing'), []);
});

test('search matches title, summary, topic, and tags', () => {
  const cat = sampleCatalog();
  assert.ok(cat.search('land').some((a) => a.id === 'a')); // title
  assert.ok(cat.search('texture').some((a) => a.id === 'b')); // summary + tag
  assert.ok(cat.search('design principles').some((a) => a.id === 'c')); // topic
  assert.ok(cat.search('permaculture').some((a) => a.id === 'c')); // tag
});

test('search is case-insensitive and ranks title matches first', () => {
  const titleMatch = makeArticle({
    id: 'title-match',
    slug: 'title-match',
    title: 'Water Harvesting Basics',
    summary: 'An introduction to earthworks.',
    tags: ['swales'],
  });
  const secondaryMatch = makeArticle({
    id: 'secondary-match',
    slug: 'secondary-match',
    title: 'Reading a Site',
    summary: 'Observe water before changing drainage.',
    tags: ['water'],
  });
  const results = new Catalog([secondaryMatch, titleMatch]).search('WATER');
  assert.deepEqual(results.map((article) => article.id), ['title-match', 'secondary-match']);
});

test('multi-term search requires all terms (AND)', () => {
  const cat = sampleCatalog();
  // "soil texture" both appear only for article b.
  const results = cat.search('soil texture');
  assert.deepEqual(results.map((a) => a.id), ['b']);
  // A term that matches nothing eliminates all results.
  assert.deepEqual(cat.search('soil nonexistentterm'), []);
});

test('empty or whitespace query returns empty array', () => {
  const cat = sampleCatalog();
  assert.deepEqual(cat.search(''), []);
  assert.deepEqual(cat.search('   '), []);
});

test('no-match query returns empty array', () => {
  const cat = sampleCatalog();
  assert.deepEqual(cat.search('zzzzzzz'), []);
});
