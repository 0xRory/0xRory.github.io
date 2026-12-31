import { CDP, httpJson, sleep } from './cdp.mjs';

const PORT = Number(process.env.CDP_PORT || 9333);
const URL_ = process.env.PAGE || 'http://localhost:8777/';
const W = Number(process.env.W || 1280);
const H = Number(process.env.H || 900);

const log = [];
const results = [];
const ok = (cond, msg) => { results.push(cond); log.push((cond ? 'PASS  ' : 'FAIL  ') + msg); };

const targets = await httpJson(PORT, '/json/list');
const page = targets.find((t) => t.type === 'page');
const cdp = await new CDP(page.webSocketDebuggerUrl).connect();

const consoleErrors = [];
const pageErrors = [];
cdp.on('Runtime.consoleAPICalled', (p) => {
  if (p.type === 'error' || p.type === 'warning') {
    consoleErrors.push(p.type + ': ' + p.args.map((a) => a.value ?? a.description ?? '').join(' '));
  }
});
cdp.on('Runtime.exceptionThrown', (p) => pageErrors.push(p.exceptionDetails.text + ' ' + (p.exceptionDetails.exception?.description || '')));
const failedRequests = [];
cdp.on('Network.loadingFailed', (p) => failedRequests.push(p.errorText));
const requests = [];
cdp.on('Network.requestWillBeSent', (p) => requests.push(p.request.url));

await cdp.send('Runtime.enable');
await cdp.send('Network.enable');
await cdp.send('Page.enable');
await cdp.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: W < 700 });

await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: `
  window.__catStates = [];
  document.addEventListener('DOMContentLoaded', () => {
    const cat = document.querySelector('[data-hero-cat]');
    new MutationObserver(() => __catStates.push(cat.dataset.state)).observe(cat, { attributeFilter: ['data-state'] });
  });
` });
await cdp.send('Page.navigate', { url: URL_ });
await sleep(3500);

const $ = async (expr) => cdp.eval(expr);

// ── boot ──────────────────────────────────────────────────────────
ok(await $('typeof window.gsap === "object" || typeof window.gsap === "function"'), 'GSAP loaded');
ok(await $('!!window.ScrollTrigger && !!window.Flip && !!window.ScrollToPlugin'), 'all three GSAP plugins on window');
ok(await $('document.documentElement.classList.contains("js")'), 'boot ran');
ok(await $('!!document.querySelector(".hero__title .line") || !!document.querySelector(".hero__title")'), 'hero title present');

ok(await $('(()=>{const img=document.querySelector(".hero__fallback");return img.complete && img.naturalWidth > 0})()'), 'static portrait loaded');
const cv = await $('(()=>{const c=document.querySelector("[data-hero-ascii]");return c?{w:c.width,h:c.height}:null})()');
ok(cv && cv.w > 0 && cv.h > 0, 'cat canvas sized');
ok(await $('!document.querySelector("[data-hero-canvas], [data-cursor], [data-count-to]")'), 'old decorative canvases, cursor and counters removed');

// The transformation takes 2.6s after load; wait for it, but not forever.
for (let i = 0; i < 40 && await $('document.querySelector("[data-hero-cat]").dataset.state !== "ready"'); i++) await sleep(200);
ok(await $('__catStates.join()') === 'morphing,ready', 'portrait transforms into the 3D cat once');

// ── 3D cat ────────────────────────────────────────────────────────
const catBox = await $('(()=>{const c=document.querySelector("[data-hero-cat]"),r=c.getBoundingClientRect();return {hidden:c.hidden,x:r.x+r.width/2,y:r.y+r.height/2}})()');
ok(!catBox.hidden && await $('document.querySelector(".hero__canvas-wrap").classList.contains("is-3d")'), '3D cat replaces the portrait');
const catYaw = () => $('+document.querySelector("[data-hero-cat]").getAttribute("aria-valuenow")');
const mouse = (type, x) => cdp.send('Input.dispatchMouseEvent', { type, x, y: catBox.y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 });
await mouse('mousePressed', catBox.x);
await mouse('mouseMoved', catBox.x + 60);
await mouse('mouseMoved', catBox.x + 120);
await sleep(300);
ok(await catYaw() > 45, `dragging turns the 3D cat (${await catYaw()}deg)`);
await mouse('mouseReleased', catBox.x + 120);

ok(/^20\d\d$/.test(await $('document.querySelector("[data-year]")?.textContent || ""')), 'footer year rendered');
const third = requests.filter((u) => !u.startsWith(URL_.replace(/\/$/, '')) && !u.startsWith('data:') && !u.startsWith('blob:'));
ok(third.length === 0, `zero third-party requests (${third.length})`);
ok(!requests.some((u) => u.endsWith('.mp4')), 'no .mp4 fetched on load');
ok(await $('[...document.querySelectorAll("video")].every(v=>!v.getAttribute("src"))'), 'no video has an eager src');

// Content is readable without waiting for scrolling or a reveal animation.
ok(await $('[...document.querySelectorAll(".section__head, .work__item, .about__bio, .timeline__item, .writing__item, .contact")].every(e=>+getComputedStyle(e).opacity === 1)'), 'all content visible before scrolling');

// ── filter ────────────────────────────────────────────────────────
await $(`document.querySelector('[data-filter-btn="Website"]').click()`);
await sleep(900);
const filtered = await $(`(()=>{const a=[...document.querySelectorAll(".work__item")];
  return {shown:a.filter(li=>!li.hidden).length, ok:a.filter(li=>!li.hidden).every(li=>li.dataset.category==="Website")}})()`);
ok(filtered.shown === 2 && filtered.ok, `filter Website -> ${filtered.shown} items, categories ${filtered.ok ? 'match' : 'MISMATCH'}`);

await $(`document.querySelector('[data-filter-btn="all"]').click()`);
await sleep(900);
ok(await $('[...document.querySelectorAll(".work__item")].filter(li=>!li.hidden).length === 11'), 'filter all -> 11 items');

// ── dialog + Flip ─────────────────────────────────────────────────
await $(`document.querySelector('[data-case="csbs"]').focus()`);
await $(`document.querySelector('[data-case="csbs"]').click()`);
await sleep(1200);
ok(await $('document.getElementById("case-csbs").open'), 'case dialog opened');
ok(await $('!!document.querySelector("#case-csbs video")?.src'), 'dialog video src hydrated on open');
ok(!requests.some((u) => u.endsWith('.mp4')), 'preload="none" holds: still no mp4 bytes even with src set');
ok(await $('document.getElementById("case-csbs").contains(document.activeElement)'), 'dialog receives keyboard focus');
await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
await sleep(600);
ok(await $('!document.getElementById("case-csbs").open'), 'case dialog closed');
ok(await $('document.activeElement === document.querySelector(\'[data-case="csbs"]\')'), 'Escape restores focus to the project');
ok(await $('!document.querySelector("#case-csbs video").getAttribute("src")'), 'dialog video src released on close');

// ── theme ─────────────────────────────────────────────────────────
const before = await $('document.documentElement.dataset.theme || "(system)"');
await $('document.querySelector("[data-theme-toggle]").click()');
await sleep(1400);
const after = await $('document.documentElement.dataset.theme || "(none)"');
ok(after !== before && after !== '(none)', `theme toggled ${before} -> ${after}`);
ok(await $('!!localStorage.getItem("theme")'), 'theme persisted to localStorage');

// ── anchor scroll + nav sync ──────────────────────────────────────
await $('window.scrollTo(0,0)'); await sleep(400);
await $(`document.querySelector('a[href="#resume"]').click()`);
await sleep(1800);
const y = await $('Math.round(window.scrollY)');
ok(y > 100, `anchor scrolled (scrollY=${y})`);
await sleep(700);
ok(await $(`document.querySelector('a[href="#resume"]').classList.contains("is-current")`), 'nav marks current section');

// ── i18n ──────────────────────────────────────────────────────────
ok(await $('document.documentElement.dataset.lang === "en"'), 'default language is en');
ok(await $(`document.querySelector('[data-nav-link]').textContent`) === 'Work', 'nav shows English by default');
ok(await $(`document.querySelector('.hero__title').textContent`).then((t) => t.includes('Full-Stack')), 'hero title stays an English wordmark');

await $(`document.querySelector('[data-lang-toggle]').click()`);
await sleep(600);
ok(await $('document.documentElement.dataset.lang === "zh"'), 'toggled to zh');
ok(await $('document.documentElement.lang === "zh-Hant-TW"'), '<html lang> updates on toggle');
ok(await $(`document.querySelector('[data-nav-link]').textContent`) === '作品', 'nav switched to Chinese');
ok(await $(`document.querySelector('.hero__title').textContent`).then((t) => t.includes('Full-Stack')), 'hero title unchanged after toggle (still English wordmark)');
ok(await $(`localStorage.getItem('lang')`) === 'zh', 'language choice persisted to localStorage');

// csbs is one of the six case studies whose only copy used to be Chinese —
// confirms the dictionary, not stale inline HTML, is what's showing.
await $(`document.querySelector('[data-case="csbs"]').click()`);
await sleep(700);
const csbsZh = await $(`document.querySelector('#case-csbs .case__spec').textContent`);
ok(csbsZh.includes('社區'), 'a legacy Chinese-only case study renders its zh translation');
await $('document.getElementById("case-csbs").close()');

await $(`document.querySelector('[data-lang-toggle]').click()`);
await sleep(600);
ok(await $('document.documentElement.dataset.lang === "en"'), 'toggled back to en');
await $(`document.querySelector('[data-case="csbs"]').click()`);
await sleep(700);
const csbsEn = await $(`document.querySelector('#case-csbs .case__spec').textContent`);
ok(csbsEn.includes('SBT DApp') && !csbsEn.includes('社區'), 'same case study renders its en translation after toggling back');
await $('document.getElementById("case-csbs").close()');

// ── layout ────────────────────────────────────────────────────────
const of_ = await $('({s:document.documentElement.scrollWidth,c:document.documentElement.clientWidth})');
ok(of_.s <= of_.c + 1, `no horizontal overflow (${of_.s} vs ${of_.c})`);

// ── errors ────────────────────────────────────────────────────────
ok(pageErrors.length === 0, `no uncaught exceptions (${pageErrors.length})`);
pageErrors.forEach((e) => log.push('      ! ' + e.slice(0, 160)));
ok(consoleErrors.length === 0, `no console errors/warnings (${consoleErrors.length})`);
consoleErrors.forEach((e) => log.push('      ! ' + e.slice(0, 160)));
ok(failedRequests.length === 0, `no failed requests (${failedRequests.length})`);
failedRequests.forEach((e) => log.push('      ! ' + e));

console.log(log.join('\n'));
console.log(`\n${results.filter(Boolean).length} passed, ${results.filter((r) => !r).length} failed`);
cdp.close();
process.exit(results.every(Boolean) ? 0 : 1);
