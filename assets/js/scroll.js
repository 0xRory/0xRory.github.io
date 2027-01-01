/**
 * Everything scroll-coupled. GSAP only — see CLAUDE.md: Anime.js is not
 * allowed anywhere in this file.
 */

const SECTIONS = ['about', 'work', 'resume', 'writing', 'contact'];

export function initScroll({ gsap, ScrollTrigger }) {
  const navLinks = gsap.utils.toArray('[data-nav-link]');
  markCurrentSection(gsap, ScrollTrigger, navLinks);
  smoothAnchors(gsap);
  // Content stays visible from the first paint. Only navigation responds to scroll.
  const mm = gsap.matchMedia();
  mm.add('(prefers-reduced-motion: no-preference)', () => {
    const nav = autoHideNav(gsap, ScrollTrigger);
    return () => { nav?.kill(); gsap.set('[data-nav]', { clearProps: 'transform' }); };
  });
  mm.add('(prefers-reduced-motion: no-preference)', () => storyWalk(gsap, ScrollTrigger, true));
  mm.add('(prefers-reduced-motion: reduce)', () => storyWalk(gsap, ScrollTrigger, false));
  return mm;
}

/* ── story cat ──────────────────────────────────────────────────── */

// The sign the cat carries in its mouth, one label per chapter, 5 characters each.
const LOADS = [' >_  ', ' ETH ', ' (•) ', '  ╋  '];
// Eyes, mouth, ears, tail up, and what floats beside the head.
const MOODS = {
  calm: ['o   o', '^'],
  happy: ['^   ^', 'w', '/\\', true],
  laugh: ['>   <', 'w', '/\\', true],
  wow: ['*   *', 'o'],
  blink: ['-   -', '^'],
  ears: ['o   o', '^', '/|'],
  tail: ['o   o', '^', '/\\', true],
  sleep: ['-   -', '.', '/\\', false, 'z Z'],
};
const FEET = ['──(_)─(_)', '─(_)───(_)'];
const MIRROR = { '(': ')', ')': '(', '<': '>', '>': '<', '/': '\\', '\\': '/', '╭': '╮', '╮': '╭', '╰': '╯', '╯': '╰', '┤': '├' };
const mirror = (line) => [...line].reverse().map((c) => MIRROR[c] || c).join('');

function drawCat(dir, step, load, mood) {
  const [eyes, mouth, ear = '/\\', tailUp, air = ''] = MOODS[mood];
  const lines = [
    `  ${ear}_____${mirror(ear)}   ${air}`,
    ` (  ${eyes}  ) ╭─────╮`,
    ` (  = ${mouth} =  )─┤#####│`, // '#' marks the sign's label
    `${tailUp ? '╭' : ' '} \\_______/  ╰─────╯`,
    `${tailUp ? '╰' : '~'}${FEET[step]}`,
  ].map((line) => line.padEnd(20));
  return (dir > 0 ? lines : lines.map(mirror)).join('\n').replace('#####', load);
}

/**
 * Scroll position walks the cat along the story's timeline. Standing still it
 * makes a small move every few seconds, then dozes off; it smiles at visitors,
 * new chapters and the end of the story. Without `walk` (reduced motion) only
 * the face answers the visitor.
 */
function storyWalk(gsap, ScrollTrigger, walk) {
  const list = document.querySelector('[data-story]');
  const cat = document.querySelector('[data-story-cat]');
  if (!list || !cat) return;
  const chapters = [...list.children];
  const years = [...cat.nextElementSibling.children];
  const now = {}, timers = {};
  let dir = 1, step = 1, chapter = -1, drawn = '', finished = false, hop;

  // Closing a case returns focus to its card, so a focused card only counts
  // for keyboard users and while it is still on screen.
  function cardInFocus() {
    const r = now.card?.matches(':focus-visible') && now.card.getBoundingClientRect();
    return r && r.bottom > 0 && r.top < window.innerHeight;
  }

  function paint() {
    const mood = now.burst || ((now.cardHover || cardInFocus()) && 'wow') || (now.hover && 'happy')
      || now.greet || now.quirk || (now.asleep ? 'sleep' : 'calm');
    const key = `${chapter} ${dir} ${step} ${mood}`;
    if (key === drawn) return;
    drawn = key;
    cat.textContent = drawCat(dir, step, LOADS[chapter], mood);
    cat.dataset.chapter = chapter;
    cat.dataset.mood = mood;
  }

  function later(name, seconds, fn) {
    timers[name]?.kill();
    timers[name] = gsap.delayedCall(seconds, fn);
  }
  function flash(name, mood, seconds) {
    now[name] = mood;
    later(name, seconds, () => { now[name] = null; paint(); });
    paint();
  }
  function jump(times) {
    if (!walk) return;
    hop?.kill();
    hop = gsap.fromTo(cat, { y: 0 }, { y: -10, duration: 0.14, ease: 'power2.out', yoyo: true, repeat: times * 2 - 1 });
  }

  function fidget() {
    later('fidget', gsap.utils.random(3, 6), () => {
      flash('quirk', gsap.utils.random(['blink', 'blink', 'tail', 'ears']), 0.3);
      fidget();
    });
  }
  function wake() {
    now.asleep = false;
    if (walk && ScrollTrigger.isInViewport(list)) {
      fidget();
      later('doze', 20, () => { timers.fidget.kill(); now.asleep = true; paint(); });
    }
    paint();
  }
  function rest() {
    timers.fidget?.kill();
    timers.doze?.kill();
  }

  function move({ direction }) {
    const mid = window.innerHeight / 2;
    // Chapters walked so far: 0 at the first chapter, chapters.length at the end.
    const walked = chapters.reduce((sum, el) => {
      const r = el.getBoundingClientRect();
      return sum + gsap.utils.clamp(0, 1, (mid - r.top) / r.height);
    }, 0);
    const before = chapter;
    chapter = Math.min(chapters.length - 1, Math.floor(walked));
    const track = cat.parentElement.querySelector('.story__years').clientWidth;
    const x = Math.min((walk ? walked : chapter) / chapters.length * track, track - cat.offsetWidth);
    if (walk) {
      if (direction) dir = direction;
      step = Math.floor(x / 12) & 1;
    }
    if (chapter !== before) {
      years.forEach((y, i) => y.classList.toggle('is-current', i === chapter));
      if (walk && before >= 0) flash('greet', 'happy', 1);
    }
    const left = chapters.length - walked;
    if (walk && !finished && left < 0.05) {
      finished = true;
      flash('burst', 'happy', 1.2);
      jump(2);
    } else if (left > 0.1) finished = false;
    paint();
    gsap.set(cat, { x });
  }

  move({ direction: 1 });
  const st = ScrollTrigger.create({
    trigger: list, start: 'top bottom', end: 'bottom top', onRefresh: move,
    onUpdate: (self) => { move(self); wake(); },
    onToggle: (self) => { if (self.isActive) wake(); else rest(); },
  });
  wake();

  const listeners = new AbortController();
  const on = (el, type, fn) => el.addEventListener(type, fn, { signal: listeners.signal });
  const set = (name, value) => { now[name] = value; wake(); };
  // A touch has no "leave", so hover moods are for the mouse; a tap still laughs.
  on(cat, 'pointerenter', (e) => { if (e.pointerType !== 'touch') set('hover', true); });
  on(cat, 'pointerleave', () => set('hover', false));
  on(cat, 'click', () => { wake(); flash('burst', 'laugh', 0.9); jump(1); });
  on(list, 'pointerover', (e) => { if (e.pointerType !== 'touch') set('cardHover', !!e.target.closest('.card')); });
  on(list, 'pointerleave', () => set('cardHover', false));
  on(list, 'focusin', (e) => set('card', e.target.closest('.card')));
  on(list, 'focusout', () => set('card', null));

  return () => {
    listeners.abort();
    st.kill();
    hop?.kill();
    Object.values(timers).forEach((t) => t.kill());
    gsap.set(cat, { y: 0 });
  };
}

/* ── nav ────────────────────────────────────────────────────────── */

function markCurrentSection(gsap, ScrollTrigger, navLinks) {
  const byHash = new Map(navLinks.map((a) => [a.getAttribute('href').slice(1), a]));

  SECTIONS.forEach((id) => {
    const el = document.getElementById(id);
    const link = byHash.get(id);
    if (!el || !link) return;

    ScrollTrigger.create({
      trigger: el,
      start: 'top 45%',
      end: 'bottom 45%',
      onToggle: ({ isActive }) => {
        link.classList.toggle('is-current', isActive);
        if (isActive) link.setAttribute('aria-current', 'true');
        else link.removeAttribute('aria-current');
      },
    });
  });
}

function autoHideNav(gsap, ScrollTrigger) {
  const nav = document.querySelector('[data-nav]');
  if (!nav) return null;

  const to = gsap.quickTo(nav, 'yPercent', { duration: 0.25, ease: 'power3.out' });

  return ScrollTrigger.create({
    start: 'top -120',
    end: 'max',
    onUpdate: ({ direction }) => {
      // never hide it while a dialog is open — it holds the only visible close
      if (document.querySelector('dialog[open]')) return to(0);
      to(direction === 1 ? -100 : 0);
    },
    onLeaveBack: () => to(0),
  });
}

/* ── anchors ────────────────────────────────────────────────────── */

function smoothAnchors(gsap) {
  document.querySelectorAll('a[href^="#"]').forEach((a) => {
    a.addEventListener('click', (e) => {
      const id = a.getAttribute('href').slice(1);
      const target = id ? document.getElementById(id) : document.body;
      if (!target) return;
      e.preventDefault();
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        target.scrollIntoView();
      } else {
        gsap.to(window, {
          duration: 0.8,
          ease: 'power3.inOut',
          // No autoKill: it cancels the tween the moment it thinks the user
          // scrolled, and the nav's own ScrollTrigger updates look exactly
          // like that. Verified: with autoKill the click never scrolls.
          scrollTo: { y: target, offsetY: 72 },
        });
      }
      history.replaceState(null, '', id ? `#${id}` : location.pathname);
    });
  });
}
