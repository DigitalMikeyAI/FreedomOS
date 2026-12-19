/**
 * FreedomOS - Browser entry point.
 *
 * This is the only module that touches the DOM. It builds the App (which
 * validates content on startup), wires hash-based routing and the search box,
 * and renders view descriptors into the main content region. If content fails
 * validation at startup, it shows an error state instead of a blank page.
 */

import { createApp } from './app.js';
import { buildPlan } from './plan/schedule.js';
import { STEPS, checkStep } from './plan/questions.js';
import { cleanAnswers, loadStore, saveStore } from './plan/storage.js';
import { clampIndex, planPosition } from './plan/tracker.js';
import { nowLabel, renderNoPlan, renderNowInner, renderPlanPage, renderQuestionStep } from './ui/planner-render.js';
import { startTopo } from './ui/topo.js';
import { initThemeToggle } from './ui/theme.js';

function mountError(root, message) {
  root.innerHTML =
    `<div class="error-state"><h1>FreedomOS failed to start</h1>` +
    `<p>The library content could not be loaded.</p>` +
    `<pre class="error-detail"></pre></div>`;
  const pre = root.querySelector('.error-detail');
  if (pre) pre.textContent = message; // textContent => safe, no HTML injection
}

function runtimeErrorView() {
  return {
    title: 'Unable to open page \u2014 Freedom Library',
    html: [
      `<div class="error-state">`,
      `<h1>Unable to open this page</h1>`,
      `<p>The requested library view could not be displayed.</p>`,
      `<p><a href="#/library" data-route>Return to the library</a></p>`,
      `</div>`,
    ].join(''),
  };
}

/** Focus main content without changing the application route. */
export function activateSkipLink(event, root) {
  event.preventDefault();
  root.focus({ preventScroll: false });
}

/** Render one route and always clear the busy state, even on failure. */
export async function renderRoute(app, root, titleEl, hash) {
  root.setAttribute('aria-busy', 'true');
  try {
    const view = await app.resolve(hash);
    root.innerHTML = view.html;
    if (titleEl) titleEl.textContent = view.title;
    return view;
  } catch {
    const view = runtimeErrorView();
    root.innerHTML = view.html;
    if (titleEl) titleEl.textContent = view.title;
    return view;
  } finally {
    root.setAttribute('aria-busy', 'false');
  }
}

/** localStorage, or null if the browser blocks it (some privacy modes do). */
function browserStorage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/**
 * Land planner wiring: the questionnaire, the person's plan, the sample plan's
 * tick boxes and the hero animation. All HTML comes from planner-render.js;
 * this only reacts to clicks and typing and saves to this device.
 */
function createPlanner(app, root) {
  const storage = browserStorage();
  const store = loadStore(storage);
  const save = () => saveStore(storage, store);
  let stopTopo = null;
  let quiz = null; // { mount, step, draft } while #/start is open
  let tracker = null; // { plan, position, viewIndex } while #/plan is open; not saved

  function applyMax(form) {
    for (const group of form.querySelectorAll('.choices[data-max]')) {
      const max = Number(group.dataset.max);
      if (!max) continue;
      const boxes = [...group.querySelectorAll('input[type="checkbox"]')];
      const picked = boxes.filter((b) => b.checked).length;
      for (const box of boxes) box.disabled = !box.checked && picked >= max;
    }
  }

  function showStep(problems = null, moveFocus = true) {
    quiz.mount.innerHTML = renderQuestionStep(quiz.step, quiz.draft, problems);
    if (!moveFocus) return;
    if (problems) {
      quiz.mount.querySelector('[data-step-error]')?.focus();
    } else {
      window.scrollTo(0, 0);
      quiz.mount.querySelector('[data-step-heading]')?.focus();
    }
  }

  function showPlan(mount) {
    if (!store.answers) {
      mount.innerHTML = renderNoPlan();
      return;
    }
    const today = new Date();
    const plan = buildPlan(store.answers);
    const position = planPosition(plan.answers, today);
    tracker = { plan, position, viewIndex: position.shownIndex };
    mount.innerHTML = renderPlanPage(plan, {
      done: store.done,
      notes: store.notes,
      publicCatalog: app.projection.publicCatalog, // never the editorial catalog
      today,
    });
  }

  /** Step the "This month" panel to another plan month. Only the panel changes. */
  function showTrackerMonth(panel, viewIndex, pressed) {
    tracker.viewIndex = clampIndex(viewIndex);
    const inner = panel.querySelector('[data-now-inner]');
    const label = panel.querySelector('[data-now-label]');
    if (!inner || !label) return;
    inner.innerHTML = renderNowInner(tracker.plan, {
      position: tracker.position,
      viewIndex: tracker.viewIndex,
      done: store.done,
      publicCatalog: app.projection.publicCatalog, // never the editorial catalog
    });
    label.textContent = nowLabel(tracker.plan, tracker.position, tracker.viewIndex);
    // Keep keyboard focus on the same button; if it is now disabled (or gone,
    // like "Back to today"), put focus on the month line instead.
    const again = pressed ? inner.querySelector(pressed) : null;
    if (again && !again.disabled) again.focus();
    else label.focus();
  }

  function refreshCount(container) {
    const boxes = [...container.querySelectorAll('input[data-done]')];
    const done = boxes.filter((b) => b.checked).length;
    const count = container.querySelector('[data-plan-count]');
    const bar = container.querySelector('[data-plan-bar]');
    if (count) count.textContent = `${done} of ${boxes.length} done`;
    if (bar) bar.style.width = `${boxes.length ? Math.round((100 * done) / boxes.length) : 0}%`;
  }

  return {
    /** Called just before a new view replaces the page. */
    unmount() {
      stopTopo?.();
      stopTopo = null;
      quiz = null;
      tracker = null;
    },

    /** Called just after a new view is on the page. */
    mount() {
      const canvas = root.querySelector('[data-topo]');
      if (canvas) stopTopo = startTopo(canvas);
      const resume = root.querySelector('[data-resume]');
      if (resume) resume.hidden = !store.answers;
      const mount = root.querySelector('[data-planner-mount]');
      if (mount?.dataset.plannerMount === 'start') {
        const draft = structuredClone(store.answers ?? {});
        if (!Number.isInteger(draft.startMonth)) draft.startMonth = new Date().getMonth();
        if (!Number.isInteger(draft.startYear)) draft.startYear = new Date().getFullYear();
        quiz = { mount, step: 0, draft };
        showStep(null, false);
      } else if (mount?.dataset.plannerMount === 'plan') {
        showPlan(mount);
      }
    },

    onChange(event) {
      const el = event.target;
      const form = el.closest?.('[data-questionnaire]');
      if (form && quiz && el.name) {
        const id = el.name;
        if (el.tagName === 'SELECT') {
          quiz.draft[id] = id === 'startMonth' || id === 'startYear' ? Number(el.value) : el.value;
        } else if (el.type === 'checkbox') {
          const picked = new Set(quiz.draft[id] ?? []);
          if (el.checked) picked.add(el.value);
          else picked.delete(el.value);
          quiz.draft[id] = [...picked];
          applyMax(form);
        } else {
          quiz.draft[id] = el.value;
        }
        return;
      }
      if (el.matches?.('input[data-done]')) {
        // Sam's sample plan: ticks are for trying it out and are not saved.
        const sample = el.closest('[data-plan="sample"]');
        if (sample) {
          el.closest('.task')?.classList.toggle('is-done', el.checked);
          refreshCount(sample);
          return;
        }
        // The person's own plan. One task can show twice (in "This month"
        // and in the whole year), so every copy is kept in step.
        const page = el.closest('[data-planner-mount="plan"]');
        if (!page) return;
        const id = el.dataset.done;
        if (el.checked) store.done[id] = true;
        else delete store.done[id];
        save();
        for (const box of page.querySelectorAll('input[data-done]')) {
          if (box.dataset.done !== id) continue;
          box.checked = el.checked;
          box.closest('.task')?.classList.toggle('is-done', el.checked);
        }
        const year = page.querySelector('[data-plan="mine"]');
        if (year) refreshCount(year);
      }
    },

    onInput(event) {
      const el = event.target;
      if (!el.matches?.('textarea[data-note]') || !el.closest('[data-plan="mine"]')) return;
      const id = el.dataset.note;
      if (el.value.trim()) store.notes[id] = el.value;
      else delete store.notes[id];
      save();
      const button = el.closest('.task')?.querySelector('[data-note-toggle]');
      if (button) button.textContent = el.value.trim() ? 'Edit note' : 'Add a note';
    },

    onClick(event) {
      const target = event.target;
      const toggle = target.closest?.('[data-note-toggle]');
      if (toggle) {
        const box = document.getElementById(toggle.getAttribute('aria-controls'));
        if (!box) return;
        box.hidden = !box.hidden;
        toggle.setAttribute('aria-expanded', String(!box.hidden));
        if (!box.hidden) box.querySelector('textarea')?.focus();
        return;
      }
      const panel = target.closest?.('[data-now]');
      if (panel && tracker) {
        const step = target.closest('[data-now-step]');
        if (step && !step.disabled) {
          const dir = Number(step.dataset.nowStep);
          showTrackerMonth(panel, tracker.viewIndex + dir, `[data-now-step="${dir}"]`);
          return;
        }
        if (target.closest('[data-now-today]')) {
          showTrackerMonth(panel, tracker.position.shownIndex, null);
          return;
        }
      }
      if (target.closest?.('[data-step-back]') && quiz) {
        quiz.step = Math.max(0, quiz.step - 1);
        showStep();
        return;
      }
      const scroll = target.closest?.('[data-scroll-to]');
      if (scroll) {
        const section = document.getElementById(scroll.dataset.scrollTo);
        if (!section) return;
        const smooth = !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        section.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto' });
        section.focus({ preventScroll: true });
      }
    },

    onSubmit(event) {
      const form = event.target.closest?.('[data-questionnaire]');
      if (!form || !quiz) return;
      event.preventDefault();
      const problems = checkStep(quiz.step, quiz.draft);
      if (problems.missing.length || problems.tooMany.length) {
        showStep(problems);
        return;
      }
      if (quiz.step < STEPS.length - 1) {
        quiz.step += 1;
        showStep();
        return;
      }
      store.answers = cleanAnswers(quiz.draft);
      save();
      location.hash = '#/plan';
    },
  };
}

async function start() {
  const root = document.getElementById('app-content');
  const titleEl = document.querySelector('title');
  const searchForm = document.getElementById('search-form');
  const searchInput = document.getElementById('search-input');
  const skipLink = document.getElementById('skip-link');

  const themeButton = document.getElementById('theme-toggle');
  if (themeButton) {
    initThemeToggle({
      button: themeButton,
      root: document.documentElement,
      storage: browserStorage(),
      media: window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null,
    });
  }

  if (!root) return;

  let app;
  try {
    app = await createApp({ origin: location.origin });
  } catch (err) {
    mountError(root, (err && err.message) || String(err));
    return;
  }

  const planner = createPlanner(app, root);

  let renderSequence = 0;
  async function render() {
    const sequence = ++renderSequence;
    root.setAttribute('aria-busy', 'true');
    try {
      const view = await app.resolve(location.hash);
      // Repair 3: check sequence BEFORE committing DOM changes
      if (sequence !== renderSequence) return;
      planner.unmount();
      root.innerHTML = view.html;
      if (titleEl) titleEl.textContent = view.title;
      planner.mount();
      if (sequence !== renderSequence) return;
      root.setAttribute('aria-busy', 'false');
      root.focus({ preventScroll: false });
      window.scrollTo(0, 0);
    } catch {
      if (sequence !== renderSequence) return;
      root.setAttribute('aria-busy', 'false');
    }
  }

  // Hash routing: the browser updates location.hash on anchor clicks with
  // href="#/..." , and we re-render on hashchange. No history library needed.
  window.addEventListener('hashchange', render);

  if (skipLink) {
    skipLink.addEventListener('click', (event) => activateSkipLink(event, root));
  }

  if (searchForm && searchInput) {
    searchForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const q = searchInput.value.trim();
      location.hash = `#/search?q=${encodeURIComponent(q)}`;
    });
  }

  root.addEventListener('change', (event) => planner.onChange(event));
  root.addEventListener('input', (event) => planner.onInput(event));
  root.addEventListener('submit', (event) => planner.onSubmit(event));
  root.addEventListener('click', (event) => {
    planner.onClick(event);
    const action = event.target?.closest?.('[data-preview-action]')?.dataset?.previewAction;
    if (action === 'activate' && app.activatePreview()) render();
    if (action === 'exit') {
      app.exitPreview();
      render();
    }
  });

  // Initial render.
  if (!location.hash) location.hash = '#/';
  else render();
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
}
