/*
 * FreedomOS - Pick the colour theme before the page draws.
 *
 * Loaded as a plain (non-module) script in the <head> of index.html, so it
 * runs before anything is shown and the page never flashes the wrong colours.
 * It must give the same answer as resolveTheme() in src/ui/theme.js; a test
 * runs both and compares them.
 *
 * Saved choice ("light" or "dark") wins; otherwise follow the device setting.
 */
(function () {
  var theme = null;
  try {
    theme = window.localStorage.getItem('freedomos-theme');
  } catch (e) {
    theme = null;
  }
  if (theme !== 'light' && theme !== 'dark') {
    var prefersDark = Boolean(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
    theme = prefersDark ? 'dark' : 'light';
  }
  document.documentElement.setAttribute('data-theme', theme);
})();
