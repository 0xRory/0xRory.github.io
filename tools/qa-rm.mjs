import { CDP, httpJson, sleep } from './cdp.mjs';
const W = Number(process.env.W || 390), H = Number(process.env.H || 844);
const RM = process.env.RM === '1';
const t = (await httpJson(Number(process.env.CDP_PORT), '/json/list')).find(x => x.type === 'page');
const cdp = await new CDP(t.webSocketDebuggerUrl).connect();
const errs = [], warns = [];
cdp.on('Runtime.consoleAPICalled', p => { const s = p.args.map(a=>a.value??a.description??'').join(' ');
  if (p.type==='error') errs.push(s); if (p.type==='warning') warns.push(s); });
cdp.on('Runtime.exceptionThrown', p => errs.push(p.exceptionDetails.text));
await cdp.send('Runtime.enable'); await cdp.send('Network.enable'); await cdp.send('Page.enable');
await cdp.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: W<700?3:1, mobile: W<700 });
if (RM) await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: `
  window.__catStates = [];
  document.addEventListener('DOMContentLoaded', () => {
    const cat = document.querySelector('[data-hero-cat]');
    new MutationObserver(() => __catStates.push(cat.dataset.state)).observe(cat, { attributeFilter: ['data-state'] });
  });
` });
await cdp.send('Page.navigate', { url: process.env.PAGE });
await sleep(3000);
const q = async e => { try { return await cdp.eval(e); } catch (err) { return 'ERR ' + err.message.slice(0,120); } };
const res = [];
const ok = (c,m) => { res.push(c); console.log((c?'PASS  ':'FAIL  ')+m); };

console.log(`--- ${W}x${H}${RM ? '  prefers-reduced-motion: reduce' : ''} ---`);
const of_ = await q('({s:document.documentElement.scrollWidth,c:document.documentElement.clientWidth})');
ok(of_.s <= of_.c + 1, `no horizontal overflow (${of_.s} vs ${of_.c})`);
const nav = await q('(()=>{const n=document.querySelector(".nav__links");return {sw:n.scrollWidth,cw:n.clientWidth}})()');
ok(true, `nav links ${nav.sw}px in ${nav.cw}px ${nav.sw>nav.cw?'(scrolls)':'(fits)'}`);
ok(await q('document.documentElement.classList.contains("js")'), 'boot ran');

// a stored language choice should survive a real navigation, not just an
// in-page toggle — this is the one thing the desktop i18n suite (qa.mjs)
// can't check, since it never reloads.
await q(`localStorage.setItem('lang', 'zh')`);
await cdp.send('Page.navigate', { url: process.env.PAGE });
await sleep(2500);
ok(await q('document.documentElement.dataset.lang === "zh"'), 'stored zh language restored after reload');
ok(await q(`document.querySelector('[data-nav-link]').textContent`) === '故事', 'nav renders in zh immediately after reload');
await q(`localStorage.removeItem('lang')`);

const hidden = await q('[...document.querySelectorAll(".section__head, .story__chapter, .work__item, .timeline__item, .writing__item")].filter(e=>+getComputedStyle(e).opacity<0.9).length');
ok(hidden === 0, `content immediately visible (${hidden} hidden)`);
ok(await q('!document.querySelector("[data-cursor], [data-hero-canvas]")'), 'no custom cursor or portrait animation');
ok(await q('document.querySelector(".hero__fallback").naturalWidth > 0'), 'static portrait loaded');

if (RM) {
  const cv = await q('(()=>{const c=document.querySelector("[data-hero-ascii]");return {w:c.width,h:c.height}})()');
  ok(cv.w > 0 && cv.h > 0, 'cat canvas sized for a static frame');
  ok(await q('__catStates.join()') === 'ready', 'reduced motion skips the transformation');
  const turned = await q(`(()=>{const c=document.querySelector('[data-hero-cat]');const a=c.getAttribute('aria-valuenow');
    c.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight'}));return [c.hidden,a,c.getAttribute('aria-valuenow')].join()})()`);
  ok(turned === 'false,0,15', `3D cat holds still but turns by keyboard (${turned})`);
  await q('window.scrollTo(0,0)'); await sleep(300);
  await q(`document.querySelector('a[href="#contact"]').click()`); await sleep(800);
  const at = async (f) => { await q(`(()=>{const r=document.querySelectorAll(".story__chapter")[1].getBoundingClientRect();window.scrollTo(0,scrollY+r.top+r.height*${f}-innerHeight/2)})()`); await sleep(300);
    return q('(()=>{const c=document.querySelector("[data-story-cat]");return c.dataset.chapter+" "+Math.round(c.getBoundingClientRect().x)})()'); };
  const s1 = await at(0.3), s2 = await at(0.7);
  ok(s1 === s2 && s1.startsWith('1 '), `story cat stands at its chapter instead of walking (${s1} / ${s2})`);
  const still = () => q('(()=>{const c=document.querySelector("[data-story-cat]");return c.textContent+c.style.transform})()');
  const before = await still(); await sleep(6500);
  ok(before === await still(), 'story cat makes no idle moves');
  await q('document.querySelector("[data-story-cat]").click()');
  ok(await q('(()=>{const c=document.querySelector("[data-story-cat]");return c.dataset.mood==="laugh"&&+gsap.getProperty(c,"y")===0&&!gsap.isTweening(c)})()'), 'a tap changes its face without a hop');
  await q(`document.querySelector('a[href="#contact"]').click()`); await sleep(800);
  ok(await q('window.scrollY') > 100, 'anchor still navigates without motion');
}
if (W < 700) {
  const hw = await q('Math.round(document.querySelector(".hero__canvas-wrap").getBoundingClientRect().width)');
  ok(hw <= 288 + 1, `hero canvas capped at 18rem (${hw}px)`);
}
ok(errs.length === 0, `no errors (${errs.length})`); errs.forEach(e=>console.log('      ! '+e.slice(0,140)));
ok(warns.length === 0, `no warnings (${warns.length})`); warns.forEach(e=>console.log('      ! '+e.slice(0,140)));
console.log(`${res.filter(Boolean).length} passed, ${res.filter(r=>!r).length} failed\n`);
cdp.close(); process.exit(res.every(Boolean) ? 0 : 1);
