/**
 * Tests for the light/dark theme: the saved choice, the device default, the
 * header button, and that the early boot script agrees with theme.js.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

import {
  THEME_KEY,
  initThemeToggle,
  otherTheme,
  readSavedTheme,
  resolveTheme,
  saveTheme,
} from '../src/ui/theme.js';

const memoryStorage = (initial = {}) => {
  const map = new Map(Object.entries(initial));
  return { getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)), map };
};
const blockedStorage = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };

const fakeElement = () => {
  const attrs = new Map();
  const listeners = {};
  return {
    hidden: true,
    attrs,
    setAttribute: (k, v) => attrs.set(k, String(v)),
    getAttribute: (k) => (attrs.has(k) ? attrs.get(k) : null),
    addEventListener: (type, fn) => { listeners[type] = fn; },
    fire: (type, event = {}) => listeners[type]?.(event),
  };
};
const fakeMedia = (matches) => {
  const media = fakeElement();
  media.matches = matches;
  return media;
};

test('a saved choice wins; otherwise the device setting decides', () => {
  assert.equal(resolveTheme('light', true), 'light');
  assert.equal(resolveTheme('dark', false), 'dark');
  assert.equal(resolveTheme(null, true), 'dark');
  assert.equal(resolveTheme(null, false), 'light');
  assert.equal(resolveTheme('purple', true), 'dark');
  assert.equal(otherTheme('dark'), 'light');
  assert.equal(otherTheme('light'), 'dark');
});

test('only real theme names are read or saved', () => {
  assert.equal(readSavedTheme(memoryStorage({ [THEME_KEY]: 'dark' })), 'dark');
  assert.equal(readSavedTheme(memoryStorage({ [THEME_KEY]: '<script>' })), null);
  assert.equal(readSavedTheme(memoryStorage()), null);
  assert.equal(readSavedTheme(blockedStorage), null);
  assert.equal(readSavedTheme(null), null);
  const storage = memoryStorage();
  assert.equal(saveTheme(storage, 'nope'), false);
  assert.equal(saveTheme(storage, 'light'), true);
  assert.equal(storage.map.get(THEME_KEY), 'light');
  assert.equal(saveTheme(blockedStorage, 'dark'), false);
});

test('the button switches the theme, says if dark is on, and remembers', () => {
  const button = fakeElement();
  const root = fakeElement();
  const storage = memoryStorage();
  initThemeToggle({ button, root, storage, media: fakeMedia(false) });
  assert.equal(button.hidden, false);
  assert.equal(root.getAttribute('data-theme'), 'light');
  assert.equal(button.getAttribute('aria-pressed'), 'false');
  button.fire('click');
  assert.equal(root.getAttribute('data-theme'), 'dark');
  assert.equal(button.getAttribute('aria-pressed'), 'true');
  assert.equal(button.getAttribute('title'), 'Switch to light mode');
  assert.equal(storage.map.get(THEME_KEY), 'dark');
  button.fire('click');
  assert.equal(root.getAttribute('data-theme'), 'light');
  assert.equal(storage.map.get(THEME_KEY), 'light');
});

test('device changes are followed only until the person picks a theme', () => {
  const button = fakeElement();
  const root = fakeElement();
  const media = fakeMedia(false);
  const storage = memoryStorage();
  initThemeToggle({ button, root, storage, media });
  media.fire('change', { matches: true });
  assert.equal(root.getAttribute('data-theme'), 'dark');
  button.fire('click'); // person chooses light
  media.fire('change', { matches: true });
  assert.equal(root.getAttribute('data-theme'), 'light');
});

test('the button still works when storage is blocked', () => {
  const button = fakeElement();
  const root = fakeElement();
  initThemeToggle({ button, root, storage: blockedStorage, media: null });
  button.fire('click');
  assert.equal(root.getAttribute('data-theme'), 'dark');
});

test('the early boot script agrees with resolveTheme in every case', () => {
  const code = readFileSync(new URL('../src/ui/theme-boot.js', import.meta.url), 'utf8');
  for (const saved of [null, 'light', 'dark', 'junk']) {
    for (const prefersDark of [false, true]) {
      const html = fakeElement();
      const storage = saved === null ? memoryStorage() : memoryStorage({ [THEME_KEY]: saved });
      vm.runInNewContext(code, {
        window: { localStorage: storage, matchMedia: () => ({ matches: prefersDark }) },
        document: { documentElement: html },
      });
      assert.equal(html.getAttribute('data-theme'), resolveTheme(saved, prefersDark), `${saved} ${prefersDark}`);
    }
  }
  const html = fakeElement();
  vm.runInNewContext(code, { window: { get localStorage() { throw new Error('blocked'); } }, document: { documentElement: html } });
  assert.equal(html.getAttribute('data-theme'), 'light');
});
