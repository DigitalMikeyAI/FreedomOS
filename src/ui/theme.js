/**
 * FreedomOS - Light and dark theme.
 *
 * The page's colours come from tokens in styles.css; setting
 * data-theme="dark" on <html> swaps them all. theme-boot.js picks the first
 * theme before the page draws; this module runs the header button.
 *
 * Rules:
 *   - A choice the person made (saved on this device) always wins.
 *   - With no saved choice, follow the device's own light/dark setting,
 *     including when it changes while the page is open.
 */

export const THEME_KEY = 'freedomos-theme';
export const THEMES = Object.freeze(['light', 'dark']);

/** The saved choice, or null if there is none (or it is not a real theme). */
export function readSavedTheme(storage) {
  try {
    const value = storage?.getItem(THEME_KEY);
    return THEMES.includes(value) ? value : null;
  } catch {
    return null;
  }
}

/** Saved choice first, otherwise the device setting. */
export function resolveTheme(saved, systemPrefersDark) {
  if (THEMES.includes(saved)) return saved;
  return systemPrefersDark ? 'dark' : 'light';
}

/** The theme a button press switches to. */
export function otherTheme(theme) {
  return theme === 'dark' ? 'light' : 'dark';
}

/** Remember the choice. Returns false if the browser refused. */
export function saveTheme(storage, theme) {
  if (!THEMES.includes(theme)) return false;
  try {
    storage.setItem(THEME_KEY, theme);
    return true;
  } catch {
    return false;
  }
}

/**
 * Wire the header button.
 * @param {{button:HTMLButtonElement, root:HTMLElement, storage:Storage|null, media:MediaQueryList|null}} deps
 *   media is matchMedia('(prefers-color-scheme: dark)')
 * @returns {{apply:(theme:string)=>void, current:()=>string}}
 */
export function initThemeToggle({ button, root, storage, media }) {
  const apply = (theme) => {
    root.setAttribute('data-theme', theme);
    button.setAttribute('aria-pressed', String(theme === 'dark'));
    button.setAttribute('title', theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
  };
  const current = () => (root.getAttribute('data-theme') === 'dark' ? 'dark' : 'light');

  apply(resolveTheme(readSavedTheme(storage), Boolean(media?.matches)));
  button.hidden = false;

  button.addEventListener('click', () => {
    const next = otherTheme(current());
    apply(next);
    saveTheme(storage, next);
  });
  media?.addEventListener?.('change', (event) => {
    if (!readSavedTheme(storage)) apply(event.matches ? 'dark' : 'light');
  });

  return { apply, current };
}
