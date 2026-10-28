/**
 * Hero ASCII cats.
 *
 * A few ASCII cats wander the hero on a monospace character grid, in --ink
 * only. Each walks its own row with a two-frame leg cycle, sits for a while
 * at the edges (and now and then mid-walk), blinks, and leaves '.' paw prints
 * that fade. A fine pointer nearby makes a cat stop and look at it (^.^);
 * a click/tap makes nearby cats hop and scurry away.
 * Grid-on-canvas idea borrowed from stackedlol/ascii-sharks (MIT); no code copied.
 *
 * The grid refreshes at 20 Hz, not 60: cheaper, and it reads as a terminal
 * redraw rather than video. Randomness only at seed time and at discrete
 * decisions (how long to sit) — never per frame.
 *
 * Per-frame work goes through gsap.ticker and is removed when the hero is
 * off-screen or the tab is hidden. Reduced motion / saveData: one static frame.
 */

import { reduced, onMotionPrefChange, hasFinePointer } from './motion-prefs.js';

// Facing right. Rows are padded to W; legs is the 4th row, two walk frames.
const BODY = [
  '        /\\_/\\ ',
  ' ~_____( o.o )',
  '  (__________)',
];
const LEGS = ['   / \\    / \\', '    |      | '];
const W = 15;
const H = 4;
const MIRROR = { '(': ')', ')': '(', '/': '\\', '\\': '/' };
const STEP = 1 / 20;           // grid refresh interval, s
const PRINT_LIFE = 3;          // s
const MAX_PRINTS = 80;

const pad = (s) => s.padEnd(W);
const mirror = (s) => [...pad(s)].reverse().map((c) => MIRROR[c] || c).join('');
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const rand = (a, b) => a + Math.random() * (b - a);

export function initHeroAscii({ gsap }) {
  const hero = document.getElementById('hero');
  const canvas = document.querySelector('[data-hero-ascii]');
  if (!hero || !canvas) return;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const saveData = navigator.connection?.saveData === true;
  const state = { alpha: 0 };
  const pointer = { col: -1e4, row: -1e4 };
  let cats = [];
  let prints = [];
  let cols = 0;
  let rows = 0;
  let cw = 0;
  let ch = 0;
  let alphaMax = 0.45;
  let ink = '#000';
  let running = false;
  let visible = true;
  let lastDraw = 0;

  const readInk = () => {
    const css = getComputedStyle(document.documentElement);
    ink = css.getPropertyValue('--ink').trim() || ink;
    alphaMax = parseFloat(css.getPropertyValue('--ascii-alpha-max')) || alphaMax;
  };

  /* ── setup ────────────────────────────────────────────────────── */

  function size() {
    const css = getComputedStyle(canvas);
    const mobile = window.innerWidth < 768;
    const cell = parseFloat(css.getPropertyValue(mobile ? '--ascii-cell-sm' : '--ascii-cell')) || 16;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = hero.clientWidth;
    const h = hero.clientHeight;

    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.font = `${Math.round(cell * 0.78)}px ${css.fontFamily}`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    // Columns match the font's advance, so the art isn't letter-spaced apart.
    cw = Math.ceil(ctx.measureText('M').width);
    ch = cell;
    cols = Math.floor(w / cw);
    rows = Math.floor(h / ch);
    seed(mobile ? 3 : 5);
  }

  // One cat per lane, lanes spread evenly down the hero.
  function seed(n) {
    prints = [];
    cats = Array.from({ length: n }, (_, i) => ({
      x: rand(0, Math.max(1, cols - W)),
      row: clamp(Math.round(((i + 0.5) * rows) / n) - 2, 0, Math.max(0, rows - H)),
      dir: Math.random() < 0.5 ? 1 : -1,
      speed: rand(3, 6),                 // cells/s
      phase: rand(0, 4),
      dist: 0,
      nextRest: rand(15, 40),
      rest: 0,
      boost: 0,
      hop: 0,
      happy: false,
    }));
  }

  /* ── behaviour ────────────────────────────────────────────────── */

  function update(dt, t) {
    for (const c of cats) {
      const cx = c.x + W / 2;
      c.hop = Math.max(0, c.hop - dt);
      c.boost = Math.max(0, c.boost - dt);
      c.happy = !c.boost && Math.abs(pointer.col - cx) < 10 && Math.abs(pointer.row - c.row - 1) < 4;

      if (c.happy) { c.dir = pointer.col < cx ? -1 : 1; continue; }
      if (c.rest > 0) { c.rest -= dt; continue; }

      const v = c.speed * (c.boost ? 3 : 1) * dt;
      const before = Math.floor(c.dist / 2);
      c.x += c.dir * v;
      c.dist += v;

      if (c.x < 0 || c.x > cols - W) {
        c.x = clamp(c.x, 0, cols - W);
        c.dir = -c.dir;
        c.rest = rand(1, 3);
      } else if (c.dist > c.nextRest) {
        c.rest = rand(1.5, 3.5);
        c.nextRest = c.dist + rand(15, 40);
      }

      // a paw print under the back leg every two cells
      if (Math.floor(c.dist / 2) !== before && !c.hop) {
        prints.push({ col: Math.round(c.x) + (c.dir > 0 ? 4 : W - 5), row: c.row + H - 1, t });
        if (prints.length > MAX_PRINTS) prints.shift();
      }
    }
    while (prints.length && t - prints[0].t > PRINT_LIFE) prints.shift();
  }

  function sprite(c, t, still) {
    const eyes = c.happy ? '^.^' : (t + c.phase) % 4 < 0.2 ? '-.-' : 'o.o';
    const walking = !still && !c.happy && c.rest <= 0;
    const lines = [BODY[0], BODY[1].replace('o.o', eyes), BODY[2], LEGS[walking ? Math.floor(c.dist) & 1 : 1]];
    return c.dir > 0 ? lines.map(pad) : lines.map(mirror);
  }

  /* ── the frame ────────────────────────────────────────────────── */

  function draw(t, still = false) {
    ctx.clearRect(0, 0, cols * cw + cw, rows * ch + ch);
    ctx.fillStyle = ink;

    for (const p of prints) {
      ctx.globalAlpha = (1 - (t - p.t) / PRINT_LIFE) * 0.5 * alphaMax * state.alpha;
      ctx.fillText('.', p.col * cw + cw / 2, p.row * ch + ch / 2);
    }

    ctx.globalAlpha = alphaMax * state.alpha;
    for (const c of cats) {
      const x0 = Math.round(c.x);
      const y0 = c.row - (c.hop > 0 ? 1 : 0);
      sprite(c, t, still).forEach((line, r) => {
        for (let i = 0; i < W; i++) {
          if (line[i] !== ' ') ctx.fillText(line[i], (x0 + i) * cw + cw / 2, (y0 + r) * ch + ch / 2);
        }
      });
    }
    ctx.globalAlpha = 1;
  }

  const tick = () => {
    const t = gsap.ticker.time;
    if (t - lastDraw < STEP) return;
    const dt = Math.min(t - lastDraw, 0.25);   // a stalled tab doesn't teleport the cats
    lastDraw = t;
    update(dt, t);
    draw(t);
  };

  const drawStatic = () => { state.alpha = 1; prints = []; draw(1, true); };

  /* ── lifecycle ────────────────────────────────────────────────── */

  function start() {
    if (running || !visible || document.hidden || reduced() || saveData) return;
    running = true;
    lastDraw = gsap.ticker.time;
    gsap.ticker.add(tick);
  }

  function stop() {
    if (!running) return;
    running = false;
    gsap.ticker.remove(tick);
  }

  readInk();
  size();

  if (reduced() || saveData) {
    drawStatic();
  } else {
    // steps() is the on-brand ease: the cats "boot" in quantised frames.
    gsap.to(state, { alpha: 1, duration: 1.2, ease: 'steps(8)', delay: 0.3 });
    start();
  }

  // Canvas text can't trigger a webfont load; re-measure once the mono face is in.
  document.fonts?.ready.then(() => { size(); if (!running) drawStatic(); });

  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    visible ? start() : stop();
  }).observe(hero);
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));

  /* ── reactions ────────────────────────────────────────────────── */

  const toCell = (e) => {
    const rect = hero.getBoundingClientRect();
    return { col: (e.clientX - rect.left) / cw, row: (e.clientY - rect.top) / ch };
  };

  if (hasFinePointer()) {
    hero.addEventListener('pointermove', (e) => Object.assign(pointer, toCell(e)), { passive: true });
    hero.addEventListener('pointerleave', () => { pointer.col = pointer.row = -1e4; }, { passive: true });
  }

  hero.addEventListener('pointerdown', (e) => {
    if (!running) return;
    const p = toCell(e);
    for (const c of cats) {
      const cx = c.x + W / 2;
      if (Math.abs(p.col - cx) < 12 && Math.abs(p.row - c.row - 1) < 5) {
        c.dir = p.col < cx ? 1 : -1;
        c.hop = 0.3;
        c.boost = 1.2;
        c.rest = 0;
      }
    }
  }, { passive: true });

  const recolor = () => { readInk(); if (!running) drawStatic(); };
  window.addEventListener('themechange', recolor);
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', recolor);

  let resizeTimer;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => { size(); if (!running) drawStatic(); }, 180);
  }, { passive: true });

  onMotionPrefChange((isReduced) => {
    if (isReduced) { stop(); drawStatic(); }
    else start();
  });
}
