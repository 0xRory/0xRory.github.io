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

// The crate on the cat's back, one label per chapter, 5 characters each.
const LOADS = [' >_  ', ' ETH ', ' (•) ', '  ╋  '];
// '#' marks the crate's label; the last line is the two leg positions.
const CAT = ['  ╭─────╮ /\\_/\\ ', '  │#####│( o.o )', '╮╭┴─────┴─ >^< ╮', '╰┤             │'];
const LEGS = [' ╰─┬┬──────┬┬──╯', ' ╰┬──┬─────┬──┬╯'];
const MIRROR = { '(': ')', ')': '(', '<': '>', '>': '<', '/': '\\', '\\': '/', '╭': '╮', '╮': '╭', '╰': '╯', '╯': '╰', '┤': '├' };
const mirror = (line) => [...line].reverse().map((c) => MIRROR[c] || c).join('');

function drawCat(dir, step, load) {
  const lines = [...CAT, LEGS[step]];
  return (dir > 0 ? lines : lines.map(mirror)).join('\n').replace('#####', load);
}

/** Scroll position walks the cat along the story's timeline; no scroll, no motion. */
function storyWalk(gsap, ScrollTrigger, walk) {
  const list = document.querySelector('[data-story]');
  const cat = document.querySelector('[data-story-cat]');
  if (!list || !cat) return;
  const chapters = [...list.children];
  const years = [...cat.nextElementSibling.children];
  let dir = 1, drawn = '';

  function draw({ direction }) {
    const mid = window.innerHeight / 2;
    // Chapters walked so far: 0 at the first chapter, chapters.length at the end.
    const walked = chapters.reduce((sum, el) => {
      const r = el.getBoundingClientRect();
      return sum + gsap.utils.clamp(0, 1, (mid - r.top) / r.height);
    }, 0);
    const chapter = Math.min(chapters.length - 1, Math.floor(walked));
    const track = cat.parentElement.querySelector('.story__years').clientWidth;
    const x = Math.min((walk ? walked : chapter) / chapters.length * track, track - cat.offsetWidth);
    if (walk && direction) dir = direction;
    const step = walk ? Math.floor(x / 12) & 1 : 1;

    const key = `${chapter} ${dir} ${step}`;
    if (key !== drawn) {
      drawn = key;
      cat.textContent = drawCat(dir, step, LOADS[chapter]);
      cat.dataset.chapter = chapter;
      years.forEach((y, i) => y.classList.toggle('is-current', i === chapter));
    }
    gsap.set(cat, { x });
  }

  draw({ direction: 1 });
  const st = ScrollTrigger.create({ trigger: list, start: 'top bottom', end: 'bottom top', onUpdate: draw, onRefresh: draw });
  return () => st.kill();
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
