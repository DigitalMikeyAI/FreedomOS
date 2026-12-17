/** In-memory, loopback-only editorial preview controls. */

export function isLoopbackOrigin(origin) {
  try {
    const url = new URL(origin);
    return (
      (url.protocol === 'http:' || url.protocol === 'https:') &&
      ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
    );
  } catch {
    return false;
  }
}

export class PreviewSession {
  constructor(origin) {
    this.available = isLoopbackOrigin(origin);
    this.active = false;
  }

  activate() {
    if (!this.available) return false;
    this.active = true;
    return true;
  }

  exit() {
    this.active = false;
  }
}
