/**
 * FreedomOS - Land planner screens (pure, DOM-free HTML builders).
 *
 * Data in, HTML text out, like render.js. Every piece of text passes through
 * escapeHtml. Lesson labels come ONLY from lessonStatus() with the PUBLIC
 * catalog, so a draft article's title can never appear in a plan.
 *
 * Task wording comes from the plan rules (src/plan/rules.js) and has not been
 * source-checked yet. Safety tasks therefore carry a visible
 * "Not yet source-checked" label (owner decision, 2026-12-19).
 */

import { escapeHtml } from '../library/safe-text.js';
import { MONTHS, MONTHS_LONG, frostStatus, seasonOf } from '../plan/calendar.js';
import { lessonStatus } from '../plan/lessons.js';
import { OPTIONS, STEPS, labelFor, normalizeAnswers, yearChoices } from '../plan/questions.js';
import { PLAN_MONTHS, clampIndex, monthBadges, monthView, planPosition, yearOfIndex } from '../plan/tracker.js';

const USDA_ZONE_MAP = 'https://planthardiness.ars.usda.gov/';
const zoneMapLink = `<a href="${USDA_ZONE_MAP}" target="_blank" rel="noopener noreferrer">USDA zone map</a>`;

const FROST_TEXT = Object.freeze({ frozen: 'ground frozen', free: 'frost-free', risk: 'frost possible' });
const EFFORT_WORD = Object.freeze({ 0: 'no time', 1: 'small', 2: 'medium', 3: 'big' });

export const UNCHECKED_LABEL = 'Not yet source-checked';

export const PLANNER_DISCLAIMER =
  'Plans come from simple rules and are a starting point, not professional advice. Task wording has not been source-checked yet. Frost months are typical for each zone; your local extension office knows your real dates.';

/** Short chips that sum up a person's answers. */
export function renderRecap(rawAnswers) {
  const a = normalizeAnswers(rawAnswers);
  const items = [
    `Zone ${a.zone}${a.assumedZone ? ' (assumed)' : ''}`,
    labelFor('acres', a.acres),
    labelFor('tenure', a.tenure),
    ...a.water.map((w) => labelFor('water', w)),
    a.goals.map((g) => labelFor('goals', g)).join(', '),
    labelFor('experience', a.experience),
    `${labelFor('hours', a.hours)} a week`,
  ].filter(Boolean);
  return `<div class="recap">${items.map((x) => `<span>${escapeHtml(x)}</span>`).join('')}</div>`;
}

/** The lesson pill for one task, from the public catalog only. */
export function renderLessonPill(lessonId, publicCatalog = null) {
  if (!lessonId) return '';
  const s = lessonStatus(lessonId, publicCatalog);
  if (s.status === 'published') {
    return `<a class="pill published" href="#/article/${encodeURIComponent(s.slug)}">${escapeHtml(s.label)} &middot; published</a>`;
  }
  const word = s.status === 'review' ? 'in review' : 'planned';
  return `<span class="pill ${s.status}">${escapeHtml(s.label)} &middot; ${word}</span>`;
}

/**
 * One task row.
 * @param {object} task from buildPlan()
 * @param {{prefix:string, done?:boolean, note?:string, interactive?:boolean, publicCatalog?:object|null}} opts
 *   interactive: notes can be added (the person's own plan, not the sample)
 */
export function renderTask(task, { prefix, done = false, note = '', interactive = false, publicCatalog = null }) {
  const key = `${prefix}${task.id}`;
  const checkId = escapeHtml(`done-${key}`);
  const load = Number(task.load) || 0;
  const dots = [1, 2, 3].map((i) => `<i class="${i <= load ? 'on' : ''}"></i>`).join('');
  const safety =
    task.kind === 'safety'
      ? `<span class="tag-safe mono">Safety first</span><span class="tag-unchecked mono">${UNCHECKED_LABEL}</span>`
      : '';
  const effort = load
    ? `<span class="dots" role="img" aria-label="Effort: ${EFFORT_WORD[load] ?? 'big'}">${dots}</span>`
    : '';
  const canNote = interactive && task.kind !== 'care';
  const hasNote = typeof note === 'string' && note.trim() !== '';
  const boxId = escapeHtml(`note-box-${key}`);
  const noteButton = canNote
    ? `<button type="button" class="linkbtn" data-note-toggle aria-controls="${boxId}" aria-expanded="${hasNote}">${hasNote ? 'Edit note' : 'Add a note'}</button>`
    : '';
  const noteBox = canNote
    ? `<div class="notebox" id="${boxId}"${hasNote ? '' : ' hidden'}><label class="visually-hidden" for="${escapeHtml(`note-${key}`)}">Your note for: ${escapeHtml(task.title)}</label><textarea id="${escapeHtml(`note-${key}`)}" data-note="${escapeHtml(task.id)}" rows="3" placeholder="What happened? What would you change?">${escapeHtml(note)}</textarea></div>`
    : '';
  return [
    `<div class="task${done ? ' is-done' : ''}">`,
    `<input type="checkbox" id="${checkId}" data-done="${escapeHtml(task.id)}"${done ? ' checked' : ''}>`,
    `<div>`,
    `<label class="ttitle" for="${checkId}">${escapeHtml(task.title)}</label>`,
    `<p class="twhy">${escapeHtml(task.why)}</p>`,
    (task.notes ?? []).map((n) => `<p class="tnote">${escapeHtml(n)}</p>`).join(''),
    `<div class="tmeta">${safety}${renderLessonPill(task.lesson, publicCatalog)}${effort}${noteButton}</div>`,
    noteBox,
    `</div></div>`,
  ].join('');
}

/**
 * A whole plan: recap, warnings, frost strip, progress, months, year two.
 * @param {object} plan from buildPlan()
 * @param {{prefix:string, kind:'sample'|'mine', done?:object, notes?:object, interactive?:boolean, publicCatalog?:object|null}} opts
 */
export function renderPlan(plan, { prefix, kind, done = {}, notes = {}, interactive = false, publicCatalog = null }) {
  const { answers: a, months, deferred, banners, lastFrost, firstFrost } = plan;
  const allTasks = months.flatMap((m) => m.tasks);
  const doneCount = allTasks.filter((t) => done[t.id] === true).length;
  const percent = allTasks.length ? Math.round((100 * doneCount) / allTasks.length) : 0;

  const bannerHtml = banners
    .map(
      (b) =>
        `<div class="banner"><b>${escapeHtml(b.heading)}</b> ${escapeHtml(b.text)}${b.zoneLink ? ` ${zoneMapLink}` : ''}</div>`,
    )
    .join('');

  const cells = months
    .map((slot) => {
      const status = frostStatus(a.zone, slot.month);
      const n = slot.tasks.length;
      return `<div class="cell ${status}" title="${escapeHtml(`${MONTHS_LONG[slot.month]}: ${FROST_TEXT[status]}`)}">${MONTHS[slot.month]}<small>${n} task${n === 1 ? '' : 's'}</small></div>`;
    })
    .join('');

  const monthHtml = months
    .map((slot) => {
      const season = seasonOf(slot.month);
      const badges = monthBadges(a.zone, slot.month, lastFrost, firstFrost);
      const headingId = escapeHtml(`${prefix}m${slot.index}`);
      const body = slot.tasks.length
        ? slot.tasks
            .map((t) =>
              renderTask(t, { prefix, done: done[t.id] === true, note: notes[t.id] ?? '', interactive, publicCatalog }),
            )
            .join('')
        : '<p class="rest">A rest month. Nothing needed.</p>';
      return [
        `<section class="month" aria-labelledby="${headingId}">`,
        `<div class="tab ${season}"><h3 id="${headingId}"><span class="visually-hidden">${MONTHS_LONG[slot.month]}</span><b aria-hidden="true">${MONTHS[slot.month]}</b></h3><small>${season}</small></div>`,
        `<div>${badges.length ? `<div class="badges">${badges.map((x) => `<span class="month-badge mono">${escapeHtml(x)}</span>`).join('')}</div>` : ''}${body}</div>`,
        `</section>`,
      ].join('');
    })
    .join('');

  const later = deferred.length
    ? `<div class="later"><h3>Looking ahead to year two</h3><ul>${deferred.map((d) => `<li><b>${escapeHtml(d.title)}.</b> ${escapeHtml(d.why)}</li>`).join('')}</ul></div>`
    : '';

  const lessonIds = [...new Set(allTasks.map((t) => t.lesson).filter(Boolean))];
  const counts = { published: 0, review: 0, planned: 0 };
  for (const id of lessonIds) counts[lessonStatus(id, publicCatalog).status] += 1;

  return [
    `<div class="plan" data-plan="${kind === 'mine' ? 'mine' : 'sample'}">`,
    renderRecap(a),
    bannerHtml,
    `<div class="stripbox"><p class="mono">Your year, starting ${MONTHS_LONG[a.startMonth]}</p>`,
    `<div class="strip">${cells}</div>`,
    `<div class="legend"><span><i class="frozen"></i>Ground frozen</span><span><i class="risk"></i>Frost possible</span><span><i class="free"></i>Frost-free</span></div></div>`,
    `<div class="stripbox"><p class="mono" data-plan-count aria-live="polite">${doneCount} of ${allTasks.length} done</p>`,
    `<div class="progress" aria-hidden="true"><span data-plan-bar style="width:${percent}%"></span></div></div>`,
    `<div class="months">${monthHtml}</div>`,
    later,
    `<p class="hint lesson-count">Lessons: ${counts.published} published, ${counts.review} in review, ${counts.planned} planned. Nothing here is published guidance until each lesson passes its source checks.</p>`,
    `</div>`,
  ].join('');
}

/**
 * The landing page.
 * @param {{samplePlan:object, publicCatalog:object|null, librarySection:string}} opts
 *   librarySection is HTML already built by the app from the reader projection
 */
export function renderLanding({ samplePlan, publicCatalog = null, librarySection = '' }) {
  return [
    `<div class="planner planner-landing">`,
    `<header class="topo-hero">`,
    `<canvas class="topo" data-topo aria-hidden="true"></canvas>`,
    `<div class="hero-inner">`,
    `<p class="eyebrow mono">Land planner</p>`,
    `<h1>Your land has a plan <em>in it.</em></h1>`,
    `<p class="lede">Tell us about your property, your goals and how much time you have. Get a first-year plan, month by month, with lessons you can trust.</p>`,
    `<div class="cta-row">`,
    `<a class="btn btn-sun" href="#/start">Map my first year</a>`,
    `<button type="button" class="btn btn-ghost" data-scroll-to="sample">See a sample plan</button>`,
    `<a class="btn btn-ghost" href="#/plan" data-resume hidden>Continue my plan</a>`,
    `</div>`,
    `<ul class="proof mono"><li>5-minute questionnaire</li><li>A task list for every month</li><li>Frost dates built in</li></ul>`,
    `</div></header>`,

    `<section class="section" aria-labelledby="how-heading">`,
    `<p class="kicker mono">How it works</p>`,
    `<h2 id="how-heading">From bare ground to a working year.</h2>`,
    `<div class="steps3">`,
    `<div><p class="mono">Describe</p><h3>Your land and your life</h3><p>Zone, acreage, water, problems you already know about, your goals, and the hours you really have each week.</p></div>`,
    `<div><p class="mono">Plan</p><h3>A year laid out by season</h3><p>Observation first, then soil, then beds. Digging safety and testing come before the fun parts, in the right month for your zone.</p></div>`,
    `<div><p class="mono">Work</p><h3>Check it off, keep notes</h3><p>Tick tasks as you finish them and jot what you learned. Your plan stays on this device.</p></div>`,
    `</div></section>`,

    `<section class="section section-surface" id="sample" tabindex="-1" aria-labelledby="sample-heading">`,
    `<p class="kicker mono">Sample plan</p>`,
    `<h2 id="sample-heading">Meet Sam.</h2>`,
    `<p class="sub">Sam has a flat acre and a half with well water, has never gardened, and wants vegetables and a few chickens. Here is the plan the rules built. Tick things off to try it; nothing is saved.</p>`,
    renderPlan(samplePlan, { prefix: 'sam-', kind: 'sample', publicCatalog }),
    `</section>`,

    `<section class="section trust" aria-labelledby="trust-heading">`,
    `<p class="kicker mono">Why you can lean on it</p>`,
    `<h2 id="trust-heading">Advice you can trace.</h2>`,
    `<div class="trust-grid">`,
    `<div><h3>Checked against real sources</h3><p>Lessons are checked against university extension offices and government agencies, read by a person, not whatever a chatbot made up.</p></div>`,
    `<div><h3>Unchecked stays labeled</h3><p>A lesson shows as &ldquo;in review&rdquo; until every claim in it has a verified source. Nothing pretends to be finished.</p></div>`,
    `<div><h3>Safety goes first</h3><p>Utility lines, soil contamination, water and animals get their own steps before the planting does.</p></div>`,
    `</div></section>`,

    `<section class="section landing-library" aria-label="Freedom Library">`,
    librarySection,
    `</section>`,

    `<p class="planner-foot">${escapeHtml(PLANNER_DISCLAIMER)}</p>`,
    `</div>`,
  ].join('');
}

function renderQuestion(q, draft, today) {
  if (q.type === 'select') {
    const current = String(draft[q.id] ?? '');
    const choices = q.yearChoices ? yearChoices(today, draft[q.id]) : q.choices;
    const options = choices
      .map(([v, label]) => `<option value="${escapeHtml(v)}"${current === v ? ' selected' : ''}>${escapeHtml(label)}</option>`)
      .join('');
    const hint = q.hint ? `<p class="hint" id="q-${q.id}-hint">${escapeHtml(q.hint)} ${zoneMapLink}</p>` : '';
    return `<div class="q"><label class="q-label" for="q-${q.id}">${escapeHtml(q.label)}</label>${hint}<select id="q-${q.id}" name="${q.id}"${q.hint ? ` aria-describedby="q-${q.id}-hint"` : ''}>${options}</select></div>`;
  }
  const multi = q.type === 'multi';
  const current = draft[q.id] ?? (multi ? [] : '');
  const picked = multi ? (Array.isArray(current) ? current : []) : [];
  const full = multi && q.max && picked.length >= q.max;
  const choices = OPTIONS[q.id]
    .map(([v, label]) => {
      const on = multi ? picked.includes(v) : current === v;
      const id = `q-${q.id}-${v.replace(/[^a-z0-9-]/gi, 'p')}`;
      return `<label class="choice"><input type="${multi ? 'checkbox' : 'radio'}" id="${escapeHtml(id)}" name="${q.id}" value="${escapeHtml(v)}"${on ? ' checked' : ''}${full && !on ? ' disabled' : ''}><span>${escapeHtml(label)}</span></label>`;
    })
    .join('');
  const hint = q.hint ? `<p class="hint">${escapeHtml(q.hint)}</p>` : '';
  const required = q.required ? ' <span class="req">(required)</span>' : '';
  return `<fieldset class="q"><legend>${escapeHtml(q.label)}${required}</legend>${hint}<div class="choices" data-max="${q.max ?? ''}">${choices}</div></fieldset>`;
}

/** The words shown when a step cannot move on yet. */
export function problemMessage(stepIndex, problems) {
  const parts = [];
  if (problems?.missing?.length) {
    parts.push(`Please answer: ${problems.missing.map((l) => l.replace('?', '')).join(', ')}.`);
  }
  for (const label of problems?.tooMany ?? []) {
    const q = STEPS[stepIndex].questions.find((x) => x.label === label);
    parts.push(`Pick no more than ${q?.max ?? 'the allowed number'} for: ${label.replace('?', '')}.`);
  }
  return parts.join(' ');
}

/**
 * One questionnaire step.
 * @param {number} stepIndex 0..3
 * @param {object} draft answers so far
 * @param {{missing:string[], tooMany:string[]}|null} [problems] from checkStep()
 * @param {{today?: Date}} [options] `today` sets the years offered for "Starting year"
 */
export function renderQuestionStep(stepIndex, draft = {}, problems = null, { today = new Date() } = {}) {
  const step = STEPS[stepIndex];
  if (!step) throw new RangeError(`No questionnaire step ${stepIndex}`);
  const isLast = stepIndex === STEPS.length - 1;
  const message = problemMessage(stepIndex, problems);
  return [
    `<div class="planner"><div class="page">`,
    `<p class="kicker mono">Step ${stepIndex + 1} of ${STEPS.length}</p>`,
    `<h1 tabindex="-1" data-step-heading>${escapeHtml(step.title)}</h1>`,
    `<p class="sub">${escapeHtml(step.blurb)}</p>`,
    `<div class="seg" aria-hidden="true">${STEPS.map((_, i) => `<span class="${i <= stepIndex ? 'on' : ''}"></span>`).join('')}</div>`,
    `<form class="panel" data-questionnaire novalidate>`,
    step.questions.map((q) => renderQuestion(q, draft, today)).join(''),
    message ? `<p class="err" role="alert" tabindex="-1" data-step-error>${escapeHtml(message)}</p>` : '',
    `<div class="nav-row">`,
    stepIndex > 0 ? `<button type="button" class="btn btn-line" data-step-back>Back</button>` : `<a class="btn btn-line" href="#/">Back home</a>`,
    `<button type="submit" class="btn btn-sun">${isLast ? 'Build my plan' : 'Next'}</button>`,
    `</div></form></div></div>`,
  ].join('');
}

const FROST_LABEL = Object.freeze({ frozen: 'Ground frozen', free: 'Frost-free', risk: 'Frost possible' });

/** "December 2026" for plan month `index`. */
function monthName(plan, startYear, index) {
  const at = clampIndex(index);
  return `${MONTHS_LONG[plan.months[at].month]} ${yearOfIndex(plan.answers.startMonth, startYear, at)}`;
}

/** The words in the tracker's live line, e.g. "Showing June 2027, month 4 of 12". */
export function nowLabel(plan, position, viewIndex) {
  const at = clampIndex(viewIndex);
  return `Showing ${monthName(plan, position.startYear, at)}, month ${at + 1} of ${PLAN_MONTHS}`;
}

/**
 * The part of the "This month" panel that changes when the person steps
 * between months: the buttons, the month itself and carried tasks.
 * @param {object} plan from buildPlan()
 * @param {{position:object, viewIndex:number, done?:object, publicCatalog?:object|null}} opts
 *   position from planPosition(); viewIndex is the plan month on screen
 */
export function renderNowInner(plan, { position, viewIndex, done = {}, publicCatalog = null }) {
  const view = monthView(plan, viewIndex, done);
  const at = view.index;
  const taskOpts = (prefix, task) => ({ prefix, done: done[task.id] === true, publicCatalog });
  const prev = at > 0 ? `Previous month: ${monthName(plan, position.startYear, at - 1)}` : 'Previous month';
  const next = at < PLAN_MONTHS - 1 ? `Next month: ${monthName(plan, position.startYear, at + 1)}` : 'Next month';
  const nav = [
    `<div class="now-nav">`,
    `<button type="button" class="btn btn-line" data-now-step="-1" aria-label="${escapeHtml(prev)}"${at === 0 ? ' disabled' : ''}>Previous</button>`,
    `<button type="button" class="btn btn-line" data-now-step="1" aria-label="${escapeHtml(next)}"${at === PLAN_MONTHS - 1 ? ' disabled' : ''}>Next</button>`,
    at !== position.shownIndex ? `<button type="button" class="btn btn-line" data-now-today>Back to today</button>` : '',
    `</div>`,
  ].join('');
  const body = view.tasks.length
    ? view.tasks.map((t) => renderTask(t, taskOpts('now-', t))).join('')
    : '<p class="rest">A rest month. Nothing needed.</p>';
  const chips = [`<span class="frost-chip ${view.frost} mono">${FROST_LABEL[view.frost]}</span>`]
    .concat(view.badges.filter((b) => b !== 'Ground frozen').map((b) => `<span class="month-badge mono">${escapeHtml(b)}</span>`))
    .join('');
  const month = [
    `<section class="month now-month" aria-labelledby="now-month-heading">`,
    `<div class="tab ${view.season}"><h3 id="now-month-heading"><span class="visually-hidden">${MONTHS_LONG[view.month]}</span><b aria-hidden="true">${MONTHS[view.month]}</b></h3><small>${view.season}</small></div>`,
    `<div><div class="badges">${chips}</div>${body}</div>`,
    `</section>`,
  ].join('');
  const carried = view.carried.length
    ? [
        `<section class="carried" aria-labelledby="carried-heading">`,
        `<h3 id="carried-heading">Still to do from earlier</h3>`,
        `<p class="hint">Not ticked yet, so they are shown again here. Your plan itself does not change.</p>`,
        view.carried
          .map(({ task, fromMonth }) => `<div class="carried-item"><p class="from mono">From ${MONTHS_LONG[fromMonth]}</p>${renderTask(task, taskOpts('was-', task))}</div>`)
          .join(''),
        `</section>`,
      ].join('')
    : '';
  return nav + month + carried;
}

/**
 * The season tracker's "This month" panel at the top of the plan page.
 * Ticking here ticks the same task in the full year (src/main.js keeps them
 * in step). Notes are only edited in the full year, so a note has one box.
 * @param {object} plan from buildPlan()
 * @param {{position:object, viewIndex?:number, done?:object, publicCatalog?:object|null}} opts
 */
export function renderThisMonth(plan, { position, viewIndex = position.shownIndex, done = {}, publicCatalog = null }) {
  const startName = monthName(plan, position.startYear, 0);
  const status = {
    before: `Your plan starts in ${startName}. Here is your first month, so you can get ready.`,
    during: 'Here is where you are in your plan today.',
    after: 'Year one is over. Here is your last month; anything not ticked is listed below it.',
  }[position.phase];
  const started = position.assumedYear
    ? `Started ${startName} (year guessed, because this plan was saved before we asked). Wrong year? Use the Edit my answers button at the top.`
    : `Started ${startName}.`;
  return [
    `<section class="now" data-now aria-labelledby="now-heading">`,
    `<p class="kicker mono">Season tracker</p>`,
    `<h2 id="now-heading">This month</h2>`,
    `<p class="sub">${escapeHtml(`${status} ${started}`)}</p>`,
    `<p class="now-label mono" data-now-label tabindex="-1" aria-live="polite">${escapeHtml(nowLabel(plan, position, viewIndex))}</p>`,
    `<div data-now-inner>${renderNowInner(plan, { position, viewIndex, done, publicCatalog })}</div>`,
    `</section>`,
  ].join('');
}

/**
 * The person's own plan page.
 * @param {{done?:object, notes?:object, publicCatalog?:object|null, today?:Date}} [opts]
 *   today decides which month the season tracker opens on
 */
export function renderPlanPage(plan, { done = {}, notes = {}, publicCatalog = null, today = new Date() } = {}) {
  const position = planPosition(plan.answers, today);
  return [
    `<div class="planner"><div class="page">`,
    `<div class="page-actions"><a class="btn btn-line" href="#/start">Edit my answers</a></div>`,
    `<p class="kicker mono">Your plan</p>`,
    `<h1>Your first year.</h1>`,
    `<p class="sub">Built from your answers by simple rules. Tick tasks off and add notes as you go. Everything is saved on this device only.</p>`,
    renderThisMonth(plan, { position, done, publicCatalog }),
    `<h2 class="year-heading">The whole year</h2>`,
    renderPlan(plan, { prefix: 'my-', kind: 'mine', done, notes, interactive: true, publicCatalog }),
    `<p class="planner-foot">${escapeHtml(PLANNER_DISCLAIMER)}</p>`,
    `</div></div>`,
  ].join('');
}

/** Shown at #/plan before the person has answered the questionnaire. */
export function renderNoPlan() {
  return [
    `<div class="planner"><div class="page">`,
    `<p class="kicker mono">Your plan</p>`,
    `<h1>No plan yet.</h1>`,
    `<p class="sub">Answer a few questions about your land, goals and time, and your first-year plan appears here.</p>`,
    `<div class="cta-row"><a class="btn btn-sun" href="#/start">Map my first year</a></div>`,
    `</div></div>`,
  ].join('');
}
