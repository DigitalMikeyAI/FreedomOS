/**
 * FreedomOS - Animated topographic contour lines for the landing hero.
 *
 * Ported from the land planner prototype. It draws contour lines (lines of
 * equal height, like on a hiking map) over a few gently drifting "hills",
 * using the marching-squares method on a canvas.
 *
 * Motion rules:
 *   - If the person asks for reduced motion, draw one still picture only.
 *   - Pause while the browser tab is hidden.
 *   - startTopo() returns a stop() function; main.js calls it when the person
 *     leaves the landing page, so nothing keeps running in the background.
 */

/** [x, y, height, spread, phase] of each hill, in screen-width units. */
const HILLS = [
  [0.8, 0.3, 1.0, 0.2, 0],
  [0.62, 0.7, 0.7, 0.16, 1.7],
  [0.95, 0.8, 0.8, 0.22, 3.1],
  [0.35, 0.95, 0.5, 0.18, 4.4],
  [0.18, 0.25, 0.4, 0.15, 5.2],
];

/** Marching-squares lookup: which cell edges each corner pattern connects. */
const SEGMENTS = [
  [], [[3, 2]], [[2, 1]], [[3, 1]], [[0, 1]], [[0, 3], [1, 2]], [[0, 2]], [[0, 3]],
  [[0, 3]], [[0, 2]], [[0, 1], [3, 2]], [[0, 1]], [[3, 1]], [[2, 1]], [[3, 2]], [],
];

const FRAME_MS = 50; // about 20 frames a second is plenty for slow drift

/** Draw one frame at time `t` (milliseconds). */
export function drawTopo(canvas, t, devicePixelRatio = 1) {
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  if (!w || !h) return;
  const dpr = Math.min(devicePixelRatio || 1, 2);
  const W = Math.round(w * dpr);
  const H = Math.round(h * dpr);
  if (canvas.width !== W || canvas.height !== H) {
    canvas.width = W;
    canvas.height = H;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);

  const cs = Math.max(9, Math.round(w / 130));
  const cols = Math.ceil(w / cs) + 1;
  const rows = Math.ceil(h / cs) + 1;
  const ratio = h / w;
  const grid = new Float32Array(cols * rows);
  for (let j = 0; j < rows; j += 1) {
    for (let i = 0; i < cols; i += 1) {
      const x = (i * cs) / w;
      const y = (j * cs) / w;
      let v = 0;
      for (const [hx, hy, ha, hs, hp] of HILLS) {
        const cx = hx + 0.02 * Math.sin(t * 0.00012 + hp);
        const cy = hy * ratio + 0.02 * Math.cos(t * 0.0001 + hp);
        const dx = x - cx;
        const dy = y - cy;
        v += ha * Math.exp(-(dx * dx + dy * dy) / (2 * hs * hs));
      }
      grid[j * cols + i] = v + 0.04 * Math.sin(9 * x + t * 0.0003) * Math.cos(7 * y);
    }
  }

  for (let li = 0; li < 12; li += 1) {
    const level = 0.12 + li * 0.085;
    const major = li % 4 === 0;
    ctx.beginPath();
    for (let j = 0; j < rows - 1; j += 1) {
      for (let i = 0; i < cols - 1; i += 1) {
        const a = grid[j * cols + i];
        const b = grid[j * cols + i + 1];
        const c = grid[(j + 1) * cols + i + 1];
        const d = grid[(j + 1) * cols + i];
        const idx = (a >= level ? 8 : 0) + (b >= level ? 4 : 0) + (c >= level ? 2 : 0) + (d >= level ? 1 : 0);
        if (idx === 0 || idx === 15) continue;
        const x0 = i * cs;
        const y0 = j * cs;
        const point = (edge) => {
          if (edge === 0) return [x0 + (cs * (level - a)) / (b - a), y0];
          if (edge === 1) return [x0 + cs, y0 + (cs * (level - b)) / (c - b)];
          if (edge === 2) return [x0 + (cs * (level - d)) / (c - d), y0 + cs];
          return [x0, y0 + (cs * (level - a)) / (d - a)];
        };
        for (const [e1, e2] of SEGMENTS[idx]) {
          const p1 = point(e1);
          const p2 = point(e2);
          ctx.moveTo(p1[0], p1[1]);
          ctx.lineTo(p2[0], p2[1]);
        }
      }
    }
    ctx.strokeStyle = major ? 'rgba(198,234,107,.8)' : 'rgba(198,234,107,.34)';
    ctx.lineWidth = major ? 2 : 1.2;
    ctx.stroke();
  }
}

/**
 * Start the animation on a canvas.
 * @param {HTMLCanvasElement} canvas
 * @param {Window} [win] the browser window (passed in so tests can fake it)
 * @returns {() => void} stop: removes every listener and cancels the loop
 */
export function startTopo(canvas, win = window) {
  const doc = win.document;
  const reduce = win.matchMedia ? win.matchMedia('(prefers-reduced-motion: reduce)') : { matches: true };
  let running = false;
  let frame = 0;
  let lastDrawn = 0;
  let t = 0;

  const draw = () => drawTopo(canvas, t, win.devicePixelRatio);
  const loop = (ts) => {
    if (!running) return;
    if (ts - lastDrawn > FRAME_MS) {
      lastDrawn = ts;
      t = ts;
      draw();
    }
    frame = win.requestAnimationFrame(loop);
  };
  const play = () => {
    draw();
    if (running || reduce.matches || doc.hidden) return;
    running = true;
    frame = win.requestAnimationFrame(loop);
  };
  const pause = () => {
    running = false;
    win.cancelAnimationFrame(frame);
  };
  const onVisibility = () => (doc.hidden ? pause() : play());
  const onMotionChange = () => (reduce.matches ? pause() : play());

  win.addEventListener('resize', draw);
  doc.addEventListener('visibilitychange', onVisibility);
  reduce.addEventListener?.('change', onMotionChange);
  play();

  return function stop() {
    pause();
    win.removeEventListener('resize', draw);
    doc.removeEventListener('visibilitychange', onVisibility);
    reduce.removeEventListener?.('change', onMotionChange);
  };
}
