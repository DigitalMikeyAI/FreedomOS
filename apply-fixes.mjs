// Applies the two 0.2B source-display fixes plus 2 tests. Safe to run twice.
// Works with Windows (CRLF) or Unix (LF) line endings.
import { readFileSync, writeFileSync } from 'node:fs';

function edit(path, fn) {
  const raw = readFileSync(path, 'utf8');
  const crlf = raw.includes('\r\n');
  const out = fn(raw.replace(/\r\n/g, '\n'));
  if (out === null) { console.log(`skip   ${path} (already done)`); return; }
  writeFileSync(path, crlf ? out.replace(/\n/g, '\r\n') : out, 'utf8');
  console.log(`edited ${path}`);
}

function replaceOnce(text, oldStr, newStr, path) {
  if (text.includes(newStr)) return null;
  if (!text.includes(oldStr)) throw new Error(`Could not find the expected text in ${path}`);
  return text.replace(oldStr, newStr);
}

edit('src/ui/render.js', (t) => replaceOnce(t,
`  // Use authoritative sources when provided; fall back to article.sources for preview compatibility.
  const displaySources = sources ?? article.sources ?? [];`,
`  // Only registry-derived sources may be shown. article.sources is legacy compatibility
  // metadata that the publication fingerprint does not cover, so it is never displayed.
  const displaySources = Array.isArray(sources) ? sources : [];`, 'src/ui/render.js'));

edit('src/library/reader-projection.js', (t) => replaceOnce(t,
`      author: source.provenance?.attribution ?? null,`,
`      author: source.bibliographic?.authors?.join(', ') || null,`, 'src/library/reader-projection.js'));

edit('test/render.test.js', (t) => {
  if (t.includes('never falls back to unapproved article.sources')) return null;
  return t.replace(/\n*$/, '\n') + `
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
`;
});

edit('test/app.test.js', (t) => {
  if (t.includes('public source list shows the registry author')) return null;
  return t.replace(/\n*$/, '\n') + `
test('public source list shows the registry author, not article.sources', async () => {
  const scenario = await publishedScenario();
  scenario.articles[0].sources = [{ title: 'FAKE', author: 'Fake Author', url: 'https://fake.example', verification: 'verified' }];
  const view = await (await createApp(scenario)).resolve('#/article/published-reader-article');
  assert.ok(view.html.includes('A. Reviewer'), 'author from the approved source record should appear');
  assert.ok(!view.html.includes('Fake Author'));
});
`;
});
console.log('Done. Now run: npm.cmd test');
