/**
 * Everything scroll-coupled. GSAP only — see CLAUDE.md: Anime.js is not
 * allowed anywhere in this file.
 */

const SECTIONS = ['work', 'about', 'resume', 'writing', 'contact'];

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
  return mm;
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
