/**
 * ASCII cats arrive as pixels, then leave short-lived stardust as they walk.
 * One 20 Hz callback on gsap.ticker; time advances only while visible.
 * No external assets, independent animation loop, or per-frame randomness.
 */
import { hasFinePointer } from './motion-prefs.js';

const BODY = ['        /\\_/\\ ', ' ~_____( o.o )', '  (__________)'];
const LEGS = ['   / \\    / \\', '    |      | '];
const W = 15, H = 4;
const MIRROR = { '(': ')', ')': '(', '/': '\\', '\\': '/' };
const STEP = 1 / 20;
const INTRO_LIFE = 1.2;
const DUST_LIFE = 1.5;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const rand = (a, b) => a + Math.random() * (b - a);
const pad = (s) => s.padEnd(W);
const mirror = (s) => [...pad(s)].reverse().map((c) => MIRROR[c] || c).join('');

export function initHeroAscii({ gsap }) {
  const hero = document.getElementById('hero');
  const canvas = document.querySelector('[data-hero-ascii]');
  if (!hero || !canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const connection = navigator.connection;
  const pointer = { x: -1e4, y: -1e4 };
  let cats = [], dust = [], arrival = [];
  let dustSlot = 0;
  let width = 0, height = 0, cols = 0, rows = 0, cw = 0, ch = 0;
  let mobile = false, ink = '', alphaMax = 0.55;
  let ready = false, disposed = false, visible = false, running = false;
  let motionAllowed = false, intro = true, introTime = 0, sceneTime = 0, lastDraw = 0;

  function readInk() {
    const css = getComputedStyle(document.documentElement);
    ink = css.getPropertyValue('--ink').trim();
    alphaMax = parseFloat(css.getPropertyValue('--ascii-alpha-max')) || 0.55;
  }

  function makeCat() {
    return {
      x: rand(0, Math.max(0, cols - W)), row: 0,
      dir: Math.random() < 0.5 ? 1 : -1, speed: rand(3, 6),
      phase: rand(0.25, 3.75), dist: 0, nextRest: rand(15, 40),
      rest: 0, boost: 0, hop: 0, happy: false,
    };
  }

  function size() {
    const css = getComputedStyle(canvas);
    const oldCols = cols;
    mobile = window.innerWidth < 768;
    ch = parseFloat(css.getPropertyValue(mobile ? '--ascii-cell-sm' : '--ascii-cell')) || 16;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = hero.clientWidth;
    height = hero.clientHeight;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.font = `${Math.round(ch * 0.78)}px ${css.fontFamily}`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    cw = Math.ceil(ctx.measureText('M').width);
    cols = Math.floor(width / cw);
    rows = Math.floor(height / ch);
    const count = mobile ? 3 : 5;
    cats = Array.from({ length: count }, (_, i) => {
      const c = cats[i] || makeCat();
      if (cats[i] && oldCols > W) c.x = c.x / (oldCols - W) * Math.max(0, cols - W);
      c.x = clamp(c.x, 0, Math.max(0, cols - W));
      c.row = clamp(Math.round((i + 0.5) * rows / count) - 2, 0, Math.max(0, rows - H));
      return c;
    });
    // A bounded, reusable pool: clicks cannot grow memory or draw cost.
    dust = Array.from({ length: mobile ? 90 : 180 }, () => ({ life: 0 }));
    dustSlot = 0;
    pointer.x = pointer.y = -1e4;
  }

  function sprite(c, still = false) {
    const eyes = still ? 'o.o' : c.happy ? '^.^' : (sceneTime + c.phase) % 4 < 0.2 ? '-.-' : 'o.o';
    const walking = !still && !c.happy && c.rest <= 0;
    const lines = [BODY[0], BODY[1].replace('o.o', eyes), BODY[2], LEGS[walking ? Math.floor(c.dist) & 1 : 1]];
    return c.dir > 0 ? lines.map(pad) : lines.map(mirror);
  }

  function drawCat(target, c, x, y, still) {
    sprite(c, still).forEach((line, row) => {
      for (let col = 0; col < W; col++) {
        if (line[col] !== ' ') target.fillText(line[col], x + (col + 0.5) * cw, y + (row + 0.5) * ch);
      }
    });
  }

  function prepareArrival() {
    const stamp = document.createElement('canvas');
    stamp.width = W * cw;
    stamp.height = H * ch;
    const mask = stamp.getContext('2d', { willReadFrequently: true });
    if (!mask) { finishArrival(); return; }
    mask.font = ctx.font;
    mask.textBaseline = 'middle';
    mask.textAlign = 'center';
    for (const c of cats) {
      mask.clearRect(0, 0, stamp.width, stamp.height);
      drawCat(mask, c, 0, 0, true);
      const pixels = mask.getImageData(0, 0, stamp.width, stamp.height).data;
      const targets = [];
      for (let y = 0; y < stamp.height; y += 2) {
        for (let x = 0; x < stamp.width; x += 2) {
          if (pixels[(y * stamp.width + x) * 4 + 3] > 64) targets.push({ x, y });
        }
      }
      const stride = Math.max(1, Math.ceil(targets.length / (mobile ? 90 : 140)));
      for (let i = 0; i < targets.length; i += stride) {
        const p = targets[i];
        arrival.push({
          x: Math.round(c.x) * cw + p.x, y: c.row * ch + p.y,
          dx: rand(-80, 80), dy: rand(-40, 40), size: rand(1, 2.5),
        });
      }
    }
  }

  function finishArrival() { intro = false; arrival = []; }

  function emit(c, burst = false) {
    const x = (Math.round(c.x) + (c.dir > 0 ? 4 : W - 5)) * cw;
    const y = (c.row + H - 0.5) * ch;
    const count = burst ? (mobile ? 8 : 12) : 3;
    for (let i = 0; i < count; i++) {
      const p = dust[dustSlot];
      dustSlot = (dustSlot + 1) % dust.length;
      Object.assign(p, {
        x: x + rand(-cw, cw), y: y + rand(-2, 2),
        vx: burst ? rand(-30, 30) : -c.dir * rand(3, 12),
        vy: burst ? rand(-32, -10) : rand(-10, -3),
        size: rand(1, 3), life: DUST_LIFE,
      });
    }
  }

  function update(dt) {
    for (const c of cats) {
      const cx = c.x + W / 2;
      c.hop = Math.max(0, c.hop - dt);
      c.boost = Math.max(0, c.boost - dt);
      c.happy = !c.boost && Math.abs(pointer.x / cw - cx) < 10 && Math.abs(pointer.y / ch - c.row - 1) < 4;
      if (c.happy) { c.dir = pointer.x / cw < cx ? -1 : 1; continue; }
      if (c.rest > 0) { c.rest -= dt; continue; }
      const v = c.speed * (c.boost ? 3 : 1) * dt;
      const before = Math.floor(c.dist / 2);
      c.x += c.dir * v;
      c.dist += v;
      if (c.x < 0 || c.x > cols - W) {
        c.x = clamp(c.x, 0, Math.max(0, cols - W));
        c.dir = -c.dir;
        c.rest = rand(1, 3);
      } else if (c.dist > c.nextRest) {
        c.rest = rand(1.5, 3.5);
        c.nextRest = c.dist + rand(15, 40);
      }
      if (Math.floor(c.dist / 2) !== before && !c.hop && c.rest <= 0) emit(c);
    }
    for (const p of dust) {
      if (p.life <= 0) continue;
      p.life -= dt;
      const dx = p.x - pointer.x, dy = p.y - pointer.y;
      const distance = Math.hypot(dx, dy);
      if (distance > 0 && distance < 65) {
        const force = (1 - distance / 65) * 90 * dt;
        p.vx += dx / distance * force;
        p.vy += dy / distance * force;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= Math.exp(-dt * 1.5);
      p.vy *= Math.exp(-dt * 0.5);
    }
  }

  function draw(still = false) {
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = ink;
    const progress = intro ? clamp(introTime / INTRO_LIFE, 0, 1) : 1;
    const blend = clamp((progress - 0.78) / 0.22, 0, 1);
    if (intro) {
      const remaining = (1 - progress) ** 3;
      ctx.globalAlpha = alphaMax * Math.min(1, progress / 0.15) * (1 - blend);
      for (const p of arrival) {
        ctx.fillRect(p.x + p.dx * remaining, p.y + p.dy * remaining, p.size, p.size);
      }
    }
    for (const p of dust) {
      if (p.life <= 0) continue;
      ctx.globalAlpha = alphaMax * 0.8 * (p.life / DUST_LIFE);
      ctx.fillRect(p.x, p.y, p.size, p.size);
    }
    ctx.globalAlpha = alphaMax * blend;
    for (const c of cats) {
      drawCat(ctx, c, Math.round(c.x) * cw, (c.row - (!still && c.hop > 0 ? 1 : 0)) * ch, still || intro);
    }
    ctx.globalAlpha = 1;
  }

  function tick() {
    const now = gsap.ticker.time;
    if (now - lastDraw < STEP) return;
    const dt = Math.min(now - lastDraw, 0.1);
    lastDraw = now;
    sceneTime += dt;
    if (intro) {
      introTime += dt;
      if (introTime >= INTRO_LIFE) finishArrival();
    } else update(dt);
    draw();
  }

  function stop() {
    if (!running) return;
    running = false;
    gsap.ticker.remove(tick);
    pointer.x = pointer.y = -1e4;
  }

  function sync() {
    if (!ready || disposed) return;
    if (!motionAllowed || connection?.saveData) {
      stop();
      finishArrival();
      dust.forEach((p) => { p.life = 0; });
      draw(true);
    } else if (!visible || document.hidden) stop();
    else if (!running) {
      lastDraw = gsap.ticker.time;
      running = true;
      gsap.ticker.add(tick);
    }
  }

  const mm = gsap.matchMedia();
  mm.add('(prefers-reduced-motion: no-preference)', () => {
    motionAllowed = true;
    sync();
    return () => { motionAllowed = false; sync(); };
  });
  const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); });
  observer.observe(hero);
  document.addEventListener('visibilitychange', sync);
  connection?.addEventListener('change', sync);

  const recolor = () => { readInk(); if (ready) draw(!motionAllowed || connection?.saveData); };
  const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');
  window.addEventListener('themechange', recolor);
  darkQuery.addEventListener('change', recolor);

  const resize = () => {
    if (!ready) return;
    // A resized layout is immediately complete; the arrival never replays.
    finishArrival();
    size();
    draw(!motionAllowed || connection?.saveData);
  };
  const resizeObserver = new ResizeObserver(() => {
    if (hero.clientWidth !== width || hero.clientHeight !== height) resize();
  });
  resizeObserver.observe(hero);
  window.addEventListener('resize', resize, { passive: true });

  const toPoint = (e) => {
    const rect = hero.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };
  const leave = () => { pointer.x = pointer.y = -1e4; };
  const move = (e) => {
    if (running && !intro && hasFinePointer() && e.pointerType !== 'touch') Object.assign(pointer, toPoint(e));
  };
  const click = (e) => {
    if (!running || intro || e.button !== 0 || window.getSelection()?.toString()) return;
    if (e.target.closest('a, button, input, select, textarea, [role="button"], [contenteditable], .hero__text, [data-hero-cat]')) return;
    const p = toPoint(e);
    for (const c of cats) {
      const cx = c.x + W / 2;
      if (Math.abs(p.x / cw - cx) < 12 && Math.abs(p.y / ch - c.row - 1) < 5) {
        c.dir = p.x / cw < cx ? 1 : -1;
        c.hop = 0.3;
        c.boost = 1.2;
        c.rest = 0;
        c.happy = false;
        emit(c, true);
      }
    }
  };
  hero.addEventListener('pointermove', move, { passive: true });
  hero.addEventListener('pointerleave', leave, { passive: true });
  hero.addEventListener('click', click);

  // Wait for actual glyph metrics before sampling. Resizing never restarts this.
  Promise.resolve(document.fonts?.ready).then(() => {
    if (disposed) return;
    readInk();
    size();
    ready = true;
    if (motionAllowed && !connection?.saveData) prepareArrival();
    sync();
  });

  return () => {
    disposed = true;
    stop();
    mm.revert();
    observer.disconnect();
    resizeObserver.disconnect();
    document.removeEventListener('visibilitychange', sync);
    connection?.removeEventListener('change', sync);
    window.removeEventListener('themechange', recolor);
    darkQuery.removeEventListener('change', recolor);
    window.removeEventListener('resize', resize);
    hero.removeEventListener('pointermove', move);
    hero.removeEventListener('pointerleave', leave);
    hero.removeEventListener('click', click);
  };
}
