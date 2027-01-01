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
ok(await $('[...document.querySelectorAll(".section__head, .work__item, .story__chapter, .timeline__item, .writing__item, .contact")].every(e=>+getComputedStyle(e).opacity === 1)'), 'all content visible before scrolling');

// ── filter ────────────────────────────────────────────────────────
await $(`document.querySelector('[data-filter-btn="Website"]').click()`);
await sleep(900);
const filtered = await $(`(()=>{const a=[...document.querySelectorAll(".work__item")];
  return {shown:a.filter(li=>!li.hidden).length, ok:a.filter(li=>!li.hidden).every(li=>li.dataset.category==="Website")}})()`);
ok(filtered.shown === 2 && filtered.ok, `filter Website -> ${filtered.shown} items, categories ${filtered.ok ? 'match' : 'MISMATCH'}`);

ok(await $('(()=>{const cats=new Set([...document.querySelectorAll(".work__item")].map(li=>li.dataset.category));const btns=new Set([...document.querySelectorAll("[data-filter-btn]")].map(b=>b.dataset.filterBtn));btns.delete("all");return cats.size===btns.size&&[...cats].every(c=>btns.has(c))})()'), 'every category has a filter and every filter has work');

await $(`document.querySelector('[data-filter-btn="all"]').click()`);
await sleep(900);
ok(await $('[...document.querySelectorAll(".work__item")].filter(li=>!li.hidden).length === 11'), 'filter all -> 11 items');

ok(await $('[document.querySelector(".story [data-case]"), document.querySelector(".work__item [data-case]")].every(b=>b.dataset.case==="offgrid")'), 'the current job leads the story and the work grid');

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

// ── story ─────────────────────────────────────────────────────────
ok(await $('document.querySelectorAll(".story__chapter").length === 4'), 'story has four chapters');
ok(await $('[...document.querySelectorAll(".story [data-case]")].length === 7 && [...document.querySelectorAll("[data-case]")].every(b=>document.getElementById("case-"+b.dataset.case))'), 'every project button has its dialog');
const walkTo = async (i, at) => {
  await $(`(()=>{const r=document.querySelectorAll(".story__chapter")[${i}].getBoundingClientRect();window.scrollTo({top:scrollY+r.top+r.height*${at}-innerHeight/2,behavior:"instant"})})()`);
  await sleep(300);
  return $('(()=>{const c=document.querySelector("[data-story-cat]"),r=c.getBoundingClientRect(),g=c.parentElement.getBoundingClientRect();return {x:r.x,right:r.right,edge:innerWidth,bottom:Math.round(g.bottom),vh:innerHeight,ch:c.dataset.chapter,text:c.textContent}})()');
};
const w0 = await walkTo(0, 0.3), w1 = await walkTo(1, 0.5), w3 = await walkTo(3, 0.9), wb = await walkTo(1, 0.4);
ok(w0.x < w1.x && w1.x < w3.x && w3.right <= w3.edge, 'scrolling walks the cat along the timeline, inside the page');
ok(w0.text.includes('>_') && w1.text.includes('ETH') && w3.text.includes('╋'), 'each chapter changes what the cat carries');
ok(wb.x < w3.x && wb.text.includes('├─(') && w3.text.includes(')─┤'), 'scrolling back turns the cat around');
ok(w1.bottom === w1.vh, 'the ground stays at the bottom of the viewport');

const mood = () => $('document.querySelector("[data-story-cat]").dataset.mood');
const moodIs = async (wanted, ms = 1500) => { for (let t = 0; t < ms; t += 50) { if (wanted.includes(await mood())) return true; await sleep(50); } return false; };
const pointer = (type, x, y) => cdp.send('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' ? 'none' : 'left', clickCount: type === 'mouseMoved' ? 0 : 1 });
await pointer('mouseMoved', 2, 2);
await $('document.activeElement.blur()');
await walkTo(1, 0.5); await sleep(1200);
await walkTo(2, 0.3);
ok(await moodIs(['happy']) && await moodIs(['calm'], 2500), 'a new chapter makes the cat smile, then it calms down');
const spot = await $('(()=>{const r=document.querySelector("[data-story-cat]").getBoundingClientRect();return {x:r.x+40,y:r.y+30}})()');
await pointer('mouseMoved', spot.x, spot.y);
ok(await moodIs(['happy']), 'pointing at the cat makes it smile');
await $('(()=>{const c=document.querySelector("[data-story-cat]"),g=c.parentElement;window.__hop=[0,0];gsap.ticker.add(window.__hopWatch=()=>{const r=c.getBoundingClientRect(),y=+gsap.getProperty(c,"y");__hop[0]=Math.min(__hop[0],y);__hop[1]=Math.min(__hop[1],r.top-g.getBoundingClientRect().top)})})()');
await pointer('mousePressed', spot.x, spot.y); await pointer('mouseReleased', spot.x, spot.y);
ok(await moodIs(['laugh']), 'clicking the cat makes it laugh');
await sleep(600);
const hop = await $('(gsap.ticker.remove(__hopWatch),__hop)');
ok(hop[0] < -5 && hop[1] >= 0, `the cat hops inside its strip (${hop.map((n) => Math.round(n))})`);
await pointer('mouseMoved', 2, 2);
ok(await moodIs(['calm'], 2500), 'the cat calms down when the pointer leaves');
await $('document.querySelectorAll(".story__chapter")[2].querySelector(".card").focus({focusVisible:true})');
ok(await moodIs(['wow']), 'focusing a project makes its eyes light up');
await walkTo(0, 0.3);
ok(await moodIs(['happy', 'calm']), 'a focused project left off screen stops holding its gaze');
await walkTo(2, 0.3);
await $('document.activeElement.blur()');
ok(await moodIs(['calm']), 'and they dim when focus leaves');
ok(await moodIs(['blink', 'ears', 'tail'], 7500), 'standing still, the cat makes a small move');
await $('void gsap.globalTimeline.timeScale(12)');
const dozed = await moodIs(['sleep'], 4000);
await $('void gsap.globalTimeline.timeScale(1)');
await $('window.scrollBy({top:20,behavior:"instant"})');
ok(dozed && await moodIs(['calm', 'happy']), 'left alone it dozes off, and scrolling wakes it');
await walkTo(3, 1);
ok(await moodIs(['happy']) && await $('+gsap.getProperty("[data-story-cat]","y") <= 0'), 'the end of the story makes it happy');

// ── i18n ──────────────────────────────────────────────────────────
ok(await $('document.documentElement.dataset.lang === "en"'), 'default language is en');
ok(await $(`document.querySelector('[data-nav-link]').textContent`) === 'Story', 'nav shows English by default');
ok(await $(`document.querySelector('.hero__title').textContent`).then((t) => t.includes('Full-Stack')), 'hero title stays an English wordmark');

await $(`document.querySelector('[data-lang-toggle]').click()`);
await sleep(600);
ok(await $('document.documentElement.dataset.lang === "zh"'), 'toggled to zh');
ok(await $('document.documentElement.lang === "zh-Hant-TW"'), '<html lang> updates on toggle');
ok(await $(`document.querySelector('[data-nav-link]').textContent`) === '故事', 'nav switched to Chinese');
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
