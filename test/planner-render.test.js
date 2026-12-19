/**
 * Tests for the land planner screens (src/ui/planner-render.js).
 * They check escaping, honest lesson labels, the safety label, and the
 * questionnaire's states.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  UNCHECKED_LABEL,
  problemMessage,
  renderLanding,
  nowLabel,
  renderLessonPill,
  renderNoPlan,
  renderNowInner,
  renderThisMonth,
  renderPlan,
  renderPlanPage,
  renderQuestionStep,
  renderTask,
} from '../src/ui/planner-render.js';
import { buildPlan } from '../src/plan/schedule.js';
import { SAMPLE_ANSWERS, STEPS, checkStep } from '../src/plan/questions.js';
import { LESSONS } from '../src/plan/lessons.js';
import { planPosition } from '../src/plan/tracker.js';
import { createApp } from '../src/app.js';
import seedArticles from '../src/content/index.js';

const MARCH = new Date(2027, 2, 1);
const samPlan = () => buildPlan({ ...SAMPLE_ANSWERS, startMonth: 2 }, { today: MARCH });

/** Everything turned on: many tasks, safety steps, digging, year two. */
const bigAnswers = {
  zone: '5', acres: '10+', tenure: 'own', water: ['well'], flags: ['oldpaint', 'wet', 'clay'],
  goals: ['veg', 'trees', 'chickens'], experience: 'none', have: [], hours: '3-6', budget: 'modest', startMonth: 0,
};

const catalogWith = (...articles) => ({ getBySlug: (slug) => articles.find((a) => a.slug === slug) });

const allTasks = (plan) => plan.months.flatMap((m) => m.tasks);

test('lesson pills say "in review" or "planned" when nothing is published', () => {
  assert.ok(renderLessonPill('soil').includes('Lesson: soil basics &middot; in review'));
  assert.ok(renderLessonPill('compost').includes('Lesson: compost basics &middot; planned'));
  assert.equal(renderLessonPill(null), '');
});

test('a published lesson links to its public article', () => {
  const html = renderLessonPill('soil', catalogWith({ slug: 'understanding-soil', title: 'Soil <Basics>' }));
  assert.ok(html.includes('href="#/article/understanding-soil"'));
  assert.ok(html.includes('Soil &lt;Basics&gt; &middot; published'));
});

test('plans built with the real public catalog never show draft article titles', async () => {
  const app = await createApp();
  for (const answers of [SAMPLE_ANSWERS, bigAnswers]) {
    const html = renderPlan(buildPlan(answers, { today: MARCH }), {
      prefix: 'x-', kind: 'mine', interactive: true, publicCatalog: app.projection.publicCatalog,
    });
    for (const article of seedArticles) {
      assert.ok(!html.includes(article.title), `${article.id} title leaked`);
      assert.ok(!html.includes(article.summary), `${article.id} summary leaked`);
    }
    assert.ok(!html.includes('published'.concat(' &middot;')));
    assert.ok(html.includes('0 published'));
  }
});

test('every safety task carries the "not yet source-checked" label', () => {
  const plan = buildPlan(bigAnswers, { today: MARCH });
  const html = renderPlan(plan, { prefix: 'b-', kind: 'mine' });
  const safetyCount = allTasks(plan).filter((t) => t.kind === 'safety').length;
  assert.ok(safetyCount >= 3, 'expected several safety tasks');
  assert.equal(html.split('class="tag-unchecked').length - 1, safetyCount);
  assert.equal(html.split('Safety first').length - 1, safetyCount);
  assert.ok(html.includes(UNCHECKED_LABEL));
  // Wording is kept word for word from the rules.
  assert.ok(html.includes('Call 811 and wait for utilities to mark their lines'));
});

test('task text and notes are escaped', () => {
  const task = {
    id: 'bed', title: '<img src=x onerror=alert(1)>', why: '"quoted" & <b>bold</b>', kind: 'build',
    load: 2, notes: ['<script>x</script>'], lesson: null,
  };
  const html = renderTask(task, { prefix: 'my-', interactive: true, note: '</textarea><script>bad()</script>' });
  assert.ok(!html.includes('<img'));
  assert.ok(!html.includes('<script>'));
  assert.ok(!html.includes('</textarea><script>'));
  assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt;'));
  assert.ok(html.includes('&quot;quoted&quot; &amp; &lt;b&gt;bold&lt;/b&gt;'));
});

test('a task shows its effort, tick state and note controls', () => {
  const task = { id: 'bed', title: 'Build one bed', why: 'Why', kind: 'build', load: 3, notes: [], lesson: 'beds' };
  const open = renderTask(task, { prefix: 'my-', done: true, interactive: true, note: 'Built it' });
  assert.ok(open.includes('class="task is-done"'));
  assert.ok(open.includes('data-done="bed" checked'));
  assert.ok(open.includes('aria-label="Effort: big"'));
  assert.ok(open.includes('Edit note'));
  assert.ok(open.includes('aria-expanded="true"'));
  assert.ok(open.includes('>Built it</textarea>'));
  const closed = renderTask(task, { prefix: 'my-', interactive: true });
  assert.ok(closed.includes('Add a note'));
  assert.ok(closed.includes('aria-expanded="false"'));
  assert.ok(closed.includes('class="notebox" id="note-box-my-bed" hidden'));
  const sample = renderTask(task, { prefix: 'sam-' });
  assert.ok(!sample.includes('textarea'));
  assert.ok(!sample.includes('data-note-toggle'));
});

test('weekly care tasks cannot take notes', () => {
  const care = { id: 'care-4', title: 'Weekly check: water, weed, mulch', why: 'w', kind: 'care', load: 1, notes: [], lesson: null };
  assert.ok(!renderTask(care, { prefix: 'my-', interactive: true }).includes('textarea'));
});

test('the plan shows 12 months, the frost strip and the progress count', () => {
  const plan = samPlan();
  const total = allTasks(plan).length;
  const firstId = allTasks(plan)[0].id;
  const html = renderPlan(plan, { prefix: 'sam-', kind: 'sample', done: { [firstId]: true } });
  assert.equal(html.split('<section class="month"').length - 1, 12);
  assert.equal(html.split('<div class="cell ').length - 1, 12);
  assert.ok(html.includes('Your year, starting March'));
  assert.ok(html.includes(`1 of ${total} done`));
  assert.ok(html.includes('data-plan="sample"'));
  assert.ok(html.includes('Zone 6'));
  assert.ok(html.includes('Last spring frost about now'));
});

test('warnings and year-two tasks appear when the rules produce them', () => {
  const plan = buildPlan({ ...bigAnswers, zone: '' }, { today: MARCH });
  const html = renderPlan(plan, { prefix: 'b-', kind: 'mine' });
  assert.ok(html.includes('Zone assumed.'));
  assert.ok(html.includes('href="https://planthardiness.ars.usda.gov/"'));
  assert.ok(html.includes('rel="noopener noreferrer"'));
  assert.ok(html.includes('Test before you grow.'));
  assert.ok(plan.deferred.length > 0);
  assert.ok(html.includes('Looking ahead to year two'));
});

test('lesson counts add up to the distinct lessons in the plan', () => {
  const plan = samPlan();
  const ids = new Set(allTasks(plan).map((t) => t.lesson).filter(Boolean));
  const review = [...ids].filter((id) => LESSONS[id].slug).length;
  const html = renderPlan(plan, { prefix: 's-', kind: 'sample' });
  assert.ok(html.includes(`Lessons: 0 published, ${review} in review, ${ids.size - review} planned.`));
});

test('the landing page has the hero, Sam, trust and library sections', () => {
  const html = renderLanding({ samplePlan: samPlan(), librarySection: '<p>LIBRARY HERE</p>' });
  assert.ok(html.includes('data-topo'));
  assert.ok(html.includes('aria-hidden="true"'));
  assert.ok(html.includes('href="#/start"'));
  assert.ok(html.includes('data-resume hidden'));
  assert.ok(html.includes('Meet Sam.'));
  assert.ok(html.includes('id="sample"'));
  assert.ok(html.includes('Advice you can trace.'));
  assert.ok(html.includes('<p>LIBRARY HERE</p>'));
  assert.ok(!html.includes('feedback'));
  assert.ok(!html.includes('fonts.googleapis'));
});

test('questionnaire step 1 shows the zone list, choices and saved picks', () => {
  const html = renderQuestionStep(0, { zone: '7', acres: '1-3', cover: ['lawn', 'woods'] });
  assert.ok(html.includes('Step 1 of 4'));
  assert.ok(html.includes('<option value="7" selected>'));
  assert.ok(html.includes('type="radio" id="q-acres-1-3" name="acres" value="1-3" checked'));
  assert.ok(html.includes('id="q-acres-10p"'));
  assert.ok(html.includes('value="lawn" checked'));
  assert.ok(html.includes('value="woods" checked'));
  assert.ok(html.includes('href="#/"'));
  assert.ok(!html.includes('data-step-back'));
  assert.ok(!html.includes('role="alert"'));
  assert.ok(html.includes('>Next</button>'));
});

test('questionnaire shows what is missing in plain words', () => {
  const problems = checkStep(0, {});
  const html = renderQuestionStep(0, {}, problems);
  assert.ok(html.includes('role="alert"'));
  assert.ok(html.includes('Please answer: How much land, Your situation.'));
});

test('questionnaire goals stop at three picks', () => {
  const html = renderQuestionStep(2, { goals: ['veg', 'trees', 'chickens'] });
  assert.ok(html.includes('data-max="3"'));
  assert.ok(html.includes('value="income" disabled'));
  assert.ok(!html.includes('value="veg" checked disabled'));
  const tooMany = { goals: ['veg', 'trees', 'chickens', 'income'] };
  assert.equal(
    problemMessage(2, checkStep(2, tooMany)),
    'Pick no more than 3 for: What do you want from the land.',
  );
});

test('the last questionnaire step builds the plan and has a Back button', () => {
  const last = STEPS.length - 1;
  const html = renderQuestionStep(last, { startMonth: 4 });
  assert.ok(html.includes('Build my plan'));
  assert.ok(html.includes('data-step-back'));
  assert.ok(html.includes('<option value="4" selected>May</option>'));
  assert.throws(() => renderQuestionStep(STEPS.length, {}), RangeError);
});

test('plan page and empty state', () => {
  const page = renderPlanPage(samPlan(), { done: {}, notes: {} });
  assert.ok(page.includes('Your first year.'));
  assert.ok(page.includes('data-plan="mine"'));
  assert.ok(page.includes('href="#/start"'));
  assert.ok(page.includes('Add a note'));
  const empty = renderNoPlan();
  assert.ok(empty.includes('No plan yet.'));
  assert.ok(empty.includes('href="#/start"'));
});

test('the last questionnaire step asks for the starting year', () => {
  const last = STEPS.length - 1;
  const html = renderQuestionStep(last, { startMonth: 2, startYear: 2027 }, null, { today: new Date(2026, 11, 19) });
  assert.ok(html.includes('<label class="q-label" for="q-startYear">Starting year</label>'));
  for (const y of ['2025', '2026']) assert.ok(html.includes(`<option value="${y}">${y}</option>`), y);
  assert.ok(html.includes('<option value="2027" selected>2027</option>'));
});

// --- Season tracker: the "This month" panel ---

/** Sam's plan starting March 2027, viewed on `today`. */
const trackedPage = (today, opts = {}) =>
  renderPlanPage(buildPlan({ ...SAMPLE_ANSWERS, startMonth: 2, startYear: 2027 }), { today, ...opts });
const panelOf = (page) => page.slice(page.indexOf('data-now'), page.indexOf('class="year-heading"'));

test('the plan page opens the tracker on today\'s month', () => {
  const page = trackedPage(new Date(2027, 5, 10)); // June 2027 = month 4
  assert.ok(page.indexOf('data-now') < page.indexOf('data-plan="mine"'), 'panel sits above the whole year');
  assert.ok(page.includes('<h2 class="year-heading">The whole year</h2>'));
  const panel = panelOf(page);
  assert.ok(panel.includes('Showing June 2027, month 4 of 12'));
  assert.ok(panel.includes('aria-live="polite"'));
  assert.ok(panel.includes('class="tab summer"'));
  assert.ok(panel.includes('class="frost-chip free mono">Frost-free</span>')); // zone 6, June
  assert.ok(panel.includes('aria-label="Previous month: May 2027"'));
  assert.ok(panel.includes('aria-label="Next month: July 2027"'));
  assert.ok(!panel.includes('data-now-today'), 'already on today');
  assert.ok(panel.includes('Started March 2027.'));
});

test('tracker buttons stop at the ends and offer a way back to today', () => {
  const plan = buildPlan({ ...SAMPLE_ANSWERS, startMonth: 2, startYear: 2027 });
  const position = planPosition(plan.answers, new Date(2027, 5, 10));
  const first = renderNowInner(plan, { position, viewIndex: 0 });
  assert.ok(first.includes('data-now-step="-1" aria-label="Previous month" disabled'));
  assert.ok(first.includes('data-now-today>Back to today'));
  const last = renderNowInner(plan, { position, viewIndex: 11 });
  assert.ok(last.includes('data-now-step="1" aria-label="Next month" disabled'));
  assert.equal(nowLabel(plan, position, 11), 'Showing February 2028, month 12 of 12');
  assert.equal(nowLabel(plan, position, 40), 'Showing February 2028, month 12 of 12');
});

test('tracker before the plan starts, after year one, and with a guessed year', () => {
  const before = panelOf(trackedPage(new Date(2026, 11, 19)));
  assert.ok(before.includes('Your plan starts in March 2027.'));
  assert.ok(before.includes('Showing March 2027, month 1 of 12'));
  const after = panelOf(trackedPage(new Date(2028, 8, 1)));
  assert.ok(after.includes('Year one is over.'));
  assert.ok(after.includes('Showing February 2028, month 12 of 12'));
  // A plan saved before the year question: the year is guessed and says so.
  const old = renderPlanPage(buildPlan({ ...SAMPLE_ANSWERS, startMonth: 11 }), { today: new Date(2027, 2, 1) });
  const panel = panelOf(old);
  assert.ok(panel.includes('Started December 2026 (year guessed'));
  assert.ok(panel.includes('Wrong year? Use the Edit my answers button at the top.'));
  assert.ok(panel.includes('Showing March 2027, month 4 of 12'));
});

test('unticked earlier tasks are carried into the panel with where they came from', () => {
  const plan = buildPlan({ ...SAMPLE_ANSWERS, startMonth: 2, startYear: 2027 });
  const firstIds = plan.months[0].tasks.map((t) => t.id);
  const page = trackedPage(new Date(2027, 4, 1), { done: { [firstIds[0]]: true } }); // May = month 3
  const panel = panelOf(page);
  assert.ok(panel.includes('Still to do from earlier'));
  assert.ok(panel.includes('From March'));
  assert.ok(panel.includes('From April'));
  assert.ok(!panel.includes(`data-done="${firstIds[0]}"`), 'ticked task is not carried');
  assert.ok(panel.includes(`data-done="${firstIds[1]}"`));
  // Carried safety tasks keep their label.
  assert.ok(panel.includes('Safety first'));
  assert.ok(panel.includes(UNCHECKED_LABEL));
  // Nothing carried in the first month.
  assert.ok(!panelOf(trackedPage(new Date(2027, 2, 1))).includes('Still to do from earlier'));
});

test('the panel never duplicates element ids and has no second note box', () => {
  const page = trackedPage(new Date(2027, 7, 1), { notes: { bed: 'Built it' } });
  const ids = [...page.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
  const dupes = ids.filter((id, i) => ids.indexOf(id) !== i);
  assert.deepEqual(dupes, []);
  const panel = panelOf(page);
  assert.ok(!panel.includes('<textarea'));
  assert.ok(!panel.includes('data-note-toggle'));
  assert.equal(page.split('>Built it</textarea>').length - 1, 1);
});

test('the panel never shows draft article titles', async () => {
  const app = await createApp();
  const plan = buildPlan({ ...SAMPLE_ANSWERS, startMonth: 2, startYear: 2027 });
  for (let viewIndex = 0; viewIndex < 12; viewIndex += 1) {
    const html = renderThisMonth(plan, {
      position: planPosition(plan.answers, new Date(2028, 0, 1)), viewIndex, publicCatalog: app.projection.publicCatalog,
    });
    for (const article of seedArticles) assert.ok(!html.includes(article.title), `${article.id} title leaked`);
    assert.ok(!html.includes('published'.concat(' &middot;')));
  }
});
