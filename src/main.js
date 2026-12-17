/**
 * FreedomOS - Browser entry point.
 *
 * This is the only module that touches the DOM. It builds the App (which
 * validates content on startup), wires hash-based routing and the search box,
 * and renders view descriptors into the main content region. If content fails
 * validation at startup, it shows an error state instead of a blank page.
 */

import { createApp } from './app.js';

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
      `<p><a href="#/" data-route>Return to the library</a></p>`,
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

async function start() {
  const root = document.getElementById('app-content');
  const titleEl = document.querySelector('title');
  const searchForm = document.getElementById('search-form');
  const searchInput = document.getElementById('search-input');
  const skipLink = document.getElementById('skip-link');

  if (!root) return;

  let app;
  try {
    app = await createApp({ origin: location.origin });
  } catch (err) {
    mountError(root, (err && err.message) || String(err));
    return;
  }

  let renderSequence = 0;
  async function render() {
    const sequence = ++renderSequence;
    root.setAttribute('aria-busy', 'true');
    try {
      const view = await app.resolve(location.hash);
      // Repair 3: check sequence BEFORE committing DOM changes
      if (sequence !== renderSequence) return;
      root.innerHTML = view.html;
      if (titleEl) titleEl.textContent = view.title;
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

  root.addEventListener('click', (event) => {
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
