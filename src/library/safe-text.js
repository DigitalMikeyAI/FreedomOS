/**
 * FreedomOS - Safe text utilities.
 *
 * All article content is plain text held in structured blocks. Before any text
 * reaches the DOM via innerHTML (or is embedded in server-rendered markup), it
 * must be escaped. These helpers are the single source of truth for escaping so
 * rendering code never concatenates untrusted strings into markup unescaped.
 */

const HTML_ESCAPES = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

/**
 * Escape a string for safe inclusion in HTML text or attribute context.
 * Non-string input is coerced to an empty string to avoid leaking `undefined`
 * or `[object Object]` into the UI.
 *
 * @param {unknown} value
 * @returns {string}
 */
export function escapeHtml(value) {
  if (value === null || value === undefined) return '';
  const str = typeof value === 'string' ? value : String(value);
  return str.replace(/[&<>"']/g, (ch) => HTML_ESCAPES[ch]);
}

/**
 * Validate that a URL is safe to use as an href. Only http(s) and mailto are
 * permitted; anything else (javascript:, data:, etc.) returns null so callers
 * can omit the link. Prevents script-URL injection via source references.
 *
 * @param {unknown} url
 * @returns {string|null} the escaped, safe URL or null when unsafe
 */
export function safeHref(url) {
  if (typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (trimmed === '') return null;
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }
  const allowed = ['http:', 'https:', 'mailto:'];
  if (!allowed.includes(parsed.protocol)) return null;
  return escapeHtml(parsed.href);
}
