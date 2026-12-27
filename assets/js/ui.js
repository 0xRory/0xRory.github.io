/**
 * Discrete UI micro-interactions. Anime.js v4 owns this file; GSAP appears
 * only for Flip (the card -> dialog morph), which Anime.js has no equal for
 * once ScrollTrigger is already on the page.
 *
 * Anime.js has no global reduced-motion switch, so every animate() call here
 * is guarded by reduced() at call time.
 */

import { animate, stagger, utils } from 'animejs';
import { reduced } from './motion-prefs.js';

export function initUI({ gsap, Flip }) {
  workFilter();
  caseDialogs(gsap, Flip);
  videoPlayButtons();
  themeToggle();
}

/* ── work filter ────────────────────────────────────────────────── */

function workFilter() {
  const grid = document.querySelector('[data-work-grid]');
  const buttons = document.querySelectorAll('[data-filter-btn]');
  if (!grid || !buttons.length) return;

  const items = Array.from(grid.children);

  buttons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const want = btn.dataset.filterBtn;
      buttons.forEach((b) => b.classList.toggle('is-active', b === btn));

      const show = items.filter((li) => want === 'all' || li.dataset.category === want);
      const hide = items.filter((li) => !show.includes(li));

      if (reduced()) {
        hide.forEach((li) => { li.hidden = true; });
        show.forEach((li) => { li.hidden = false; utils.set(li, { opacity: 1, scale: 1 }); });
        return;
      }

      if (hide.length) animate(hide, {
        opacity: 0,
        scale: 0.96,
        duration: 220,
        ease: 'outQuad',
        delay: stagger(20),
        onComplete: () => hide.forEach((li) => { li.hidden = true; }),
      });

      show.forEach((li) => { li.hidden = false; });
      if (show.length) animate(show, {
        opacity: [0, 1],
        scale: [0.96, 1],
        duration: 380,
        ease: 'outExpo',
        delay: stagger(35, { from: 'first' }),
      });
    });
  });
}

/* ── case dialogs (GSAP Flip) ───────────────────────────────────── */

function caseDialogs(gsap, Flip) {
  document.querySelectorAll('[data-case]').forEach((trigger) => {
    const dialog = document.getElementById(`case-${trigger.dataset.case}`);
    if (!dialog) return;

    trigger.addEventListener('click', () => {
      const media = trigger.querySelector('[data-flip-id]');
      const state = media && Flip && !reduced() ? Flip.getState(media) : null;

      // Videos carry data-src/data-poster so the four project clips (and
      // their preview frames) are never fetched until a case is opened.
      dialog.querySelectorAll('video[data-src]').forEach((v) => {
        if (!v.src) v.src = v.dataset.src;
        if (v.dataset.poster && !v.poster) v.poster = v.dataset.poster;
      });

      dialog.showModal();

      if (state) {
        Flip.from(state, { duration: 0.6, ease: 'power3.inOut', absolute: true, scale: true });
      }
      if (!reduced()) {
        animate(dialog.querySelector('.case__inner'), {
          opacity: [0, 1], y: [12, 0], duration: 420, ease: 'outExpo',
        });
      }
    });

    dialog.addEventListener('close', () => {
      dialog.querySelectorAll('video').forEach((v) => { v.pause(); v.removeAttribute('src'); v.load(); });
      // .load() resets playback state, so the custom play button belongs
      // back on top for the next time this case is opened.
      dialog.querySelectorAll('.video-play').forEach((btn) => btn.classList.remove('is-hidden'));
    });

    // click on the backdrop closes
    dialog.addEventListener('click', (e) => {
      if (e.target === dialog) dialog.close();
    });
  });
}

/* ── project video play buttons ─────────────────────────────────── */

// The poster-baked play glyph the old vCard template used wasn't a real
// control — clicking the circle drawn into the image did nothing, only the
// native controls bar underneath it actually worked. This replaces it with
// a real <button> that plays the video and then gets out of the way.
function videoPlayButtons() {
  document.querySelectorAll('[data-video-play]').forEach((btn) => {
    const video = btn.previousElementSibling;
    if (!(video instanceof HTMLVideoElement)) return;

    btn.addEventListener('click', () => {
      video.play().catch(() => {});
    });

    const hide = () => btn.classList.add('is-hidden');
    video.addEventListener('play', hide);
    video.addEventListener('playing', hide);
  });
}

/* ── theme toggle ───────────────────────────────────────────────── */

function themeToggle() {
  const btn = document.querySelector('[data-theme-toggle]');
  if (!btn) return;

  const root = document.documentElement;
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)');

  let stored = null;
  try { stored = localStorage.getItem('theme'); } catch { /* private mode */ }
  if (stored === 'light' || stored === 'dark') root.dataset.theme = stored;

  const isDark = () => (root.dataset.theme ? root.dataset.theme === 'dark' : prefersDark.matches);
  const sync = () => btn.setAttribute('aria-pressed', String(isDark()));
  sync();

  btn.addEventListener('click', () => {
    const next = isDark() ? 'light' : 'dark';

    const apply = () => {
      root.dataset.theme = next;
      try { localStorage.setItem('theme', next); } catch { /* ignore */ }
      sync();
      window.dispatchEvent(new CustomEvent('themechange', { detail: { theme: next } }));
    };

    if (reduced()) return apply();

    const wipe = document.createElement('div');
    Object.assign(wipe.style, {
      position: 'fixed', inset: '0', zIndex: 'var(--z-scrim)',
      background: 'var(--ink)', transformOrigin: 'top', pointerEvents: 'none',
    });
    document.body.append(wipe);

    animate(wipe, {
      scaleY: [0, 1],
      duration: 260,
      ease: 'inOutQuart',
      onComplete: () => {
        apply();
        animate(wipe, {
          scaleY: [1, 0],
          transformOrigin: 'bottom',
          duration: 260,
          ease: 'inOutQuart',
          onComplete: () => wipe.remove(),
        });
      },
    });
  });
}
