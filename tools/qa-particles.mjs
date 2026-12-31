// Observe real Canvas paints through CDP; no production-only test hooks.
import { mkdir, writeFile } from 'node:fs/promises';
import { CDP, httpJson, sleep } from './cdp.mjs';
const port = Number(process.env.CDP_PORT || 9333);
const url = process.env.PAGE || 'http://localhost:8777/';
const page = (await httpJson(port, '/json/list')).find(t => t.type === 'page');
const cdp = await new CDP(page.webSocketDebuggerUrl).connect();
const results = [], errors = [];
const ok = (value, message) => { results.push(!!value); console.log(`${value ? 'PASS' : 'FAIL'}  ${message}`); };
cdp.on('Runtime.exceptionThrown', p => errors.push(p.exceptionDetails.text));
cdp.on('Runtime.consoleAPICalled', p => {
  if (['error', 'warning'].includes(p.type)) errors.push(p.args.map(a => a.value ?? a.description).join(' '));
});
await cdp.send('Runtime.enable');
await cdp.send('Page.enable');
const { identifier } = await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: `
  window.__catPaint = { count: 0, frames: [], frame: null };
  const state = window.__catPaint;
  const proto = CanvasRenderingContext2D.prototype;
  for (const name of ['clearRect', 'fillRect', 'fillText']) {
    const original = proto[name];
    proto[name] = function (...args) {
      if (this.canvas.matches('[data-hero-ascii]')) {
        if (name === 'clearRect') {
          if (state.frame) { state.frames.push(state.frame); if (state.frames.length > 100) state.frames.shift(); }
          state.count++;
          state.frame = { rects: 0, glyphs: [], alpha: 0, ink: '' };
        } else if (state.frame && name === 'fillRect' && this.globalAlpha > 0) state.frame.rects++;
        else if (state.frame && name === 'fillText' && this.globalAlpha > 0) {
          state.frame.glyphs.push(args.slice(0, 3));
          state.frame.alpha = this.globalAlpha;
          state.frame.ink = this.fillStyle;
        }
      }
      return original.apply(this, args);
    };
  }
` });
const q = expression => cdp.eval(expression);
const media = value => cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value }] });
const viewport = (width, height = 900) => cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: width < 768 ? 3 : 1, mobile: width < 768 });
const latest = () => q('window.__catPaint.frame');
const count = () => q('window.__catPaint.count');
const scroll = y => q(`window.scrollTo({top:${y},behavior:'instant'})`);
const shotDir = process.env.SCREENSHOTS;
if (shotDir) await mkdir(shotDir, { recursive: true });
async function screenshot(name) {
  if (!shotDir) return;
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' });
  await writeFile(`${shotDir}/${name}.png`, Buffer.from(data, 'base64'));
}

try {
  await media('no-preference');
  await viewport(1440);
  await cdp.send('Page.navigate', { url });
  await sleep(2300);
  ok(await q('window.__catPaint.frames.some(f=>f.rects > 180 && f.glyphs.length === 0)'), 'arrival paints sampled pixels before cat glyphs');
  ok((await latest()).glyphs.length > 100, 'arrival completes into ASCII cats');
  ok(await q('new Set(window.__catPaint.frame.glyphs.map(g=>g[2])).size === 20'), 'desktop has five four-row cats');
  await sleep(700);
  ok(await q('window.__catPaint.frames.slice(-10).some(f=>f.rects > 0 && f.rects <= 180)'), 'walking cats leave bounded stardust');
  await screenshot('desktop-light');

  // Aim near the first cat using its actual rendered glyphs.
  await q(`(()=>{
    const hero=document.getElementById('hero'), box=hero.getBoundingClientRect();
    const glyphs=window.__catPaint.frame.glyphs, firstY=Math.min(...glyphs.map(g=>g[2]));
    const row=glyphs.filter(g=>g[2]===firstY);
    window.__catPoint={x:row.reduce((s,g)=>s+g[1],0)/row.length,y:firstY+16};
    hero.dispatchEvent(new PointerEvent('pointermove',{bubbles:true,pointerType:'mouse',clientX:box.left+__catPoint.x,clientY:box.top+__catPoint.y}));
  })()`);
  await sleep(180);
  ok(await q("window.__catPaint.frame.glyphs.map(g=>g[0]).join('').includes('^.^')"), 'nearby cat looks at the pointer');
  const firstCatY = Math.min(...(await latest()).glyphs.map(g => g[2]));
  await q(`(()=>{const hero=document.getElementById('hero'),r=hero.getBoundingClientRect();hero.dispatchEvent(new MouseEvent('click',{bubbles:true,clientX:r.left+__catPoint.x,clientY:r.top+__catPoint.y}));})()`);
  await sleep(80);
  const burstFrame = await latest();
  // Existing dust can expire in this same frame: a net-count comparison flakes.
  ok(burstFrame.rects > 0 && Math.min(...burstFrame.glyphs.map(g => g[2])) < firstCatY, 'blank-space click makes the cat hop with stardust');
  await q("document.getElementById('hero').dispatchEvent(new PointerEvent('pointerleave'))");

  // Content and controls must not trigger a burst, even at cat coordinates.
  const ignored = await q(`(async()=>{
    const hero=document.getElementById('hero'),r=hero.getBoundingClientRect();
    let unchanged=true;
    for(const target of [document.querySelector('.hero__lede'),document.querySelector('.hero__actions a')]) {
      const block=e=>e.preventDefault(); target.addEventListener('click',block);
      const before=__catPaint.frame.rects;
      target.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,clientX:r.left+__catPoint.x,clientY:r.top+__catPoint.y}));
      target.removeEventListener('click',block);
      await new Promise(resolve=>setTimeout(resolve,70));
      unchanged=unchanged && __catPaint.frame.rects <= before+6;
    }
    return unchanged;
  })()`);
  ok(ignored, 'text and controls do not emit particle bursts');

  await sleep(900); // the hero button clicked above is still scrolling the page (0.8s)
  await scroll(2200); await sleep(700);
  const offscreen = await count(); await sleep(400);
  ok(await count() === offscreen, 'offscreen canvas stops painting');
  await scroll(0); await sleep(600);
  ok(await count() > offscreen && (await latest()).glyphs.length > 100, 'returning resumes cats without replaying arrival');

  // visibilitychange is tested independently of IntersectionObserver.
  await q("Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'))");
  const hiddenCount = await count(); await sleep(400);
  ok(await count() === hiddenCount, 'hidden tab stops painting');
  await q("delete document.hidden;document.dispatchEvent(new Event('visibilitychange'))");
  await sleep(200);
  ok(await count() > hiddenCount, 'visible tab resumes painting');

  await media('reduce'); await sleep(250);
  const reducedCount = await count(); await sleep(400);
  ok(await count() === reducedCount && (await latest()).rects === 0 && (await latest()).glyphs.length > 100, 'live reduced-motion change clears particles and freezes cats');
  const lightInk = (await latest()).ink;
  await q("document.querySelector('[data-theme-toggle]').click()"); await sleep(150);
  ok((await latest()).ink !== lightInk, 'static cats recolor when theme changes');
  await screenshot('desktop-dark-reduced');
  await media('no-preference'); await sleep(200);
  ok(await count() > reducedCount && (await latest()).glyphs.length > 100 && (await latest()).rects <= 180, 'motion resumes without a second arrival');

  for (const width of [375, 768, 1440]) {
    await viewport(width, width === 375 ? 844 : 900);
    await scroll(0); await sleep(250);
    const cap = width < 768 ? 90 : 180;
    ok((await latest()).glyphs.length > 0 && (await latest()).rects <= cap, `${width}px resize keeps cats and skips arrival`);
    ok(await q(`document.querySelector('[data-hero-ascii]').width <= document.getElementById('hero').clientWidth * 2 + 1`), `${width}px canvas respects DPR cap`);
    ok(await q(`+getComputedStyle(document.querySelector('.hero__canvas-wrap')).zIndex > +getComputedStyle(document.querySelector('[data-hero-ascii]')).zIndex`), `${width}px portrait stays above the cat background`);
    for (const lang of ['en', 'zh']) {
      await q(`if(document.documentElement.dataset.lang !== '${lang}') document.querySelector('[data-lang-toggle]').click()`);
      for (const theme of ['light', 'dark']) {
        await q(`if((document.documentElement.dataset.theme || 'light') !== '${theme}') document.querySelector('[data-theme-toggle]').click()`);
        await sleep(650);
        ok(await q('document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1'), `${width}px ${lang}/${theme} has no horizontal overflow`);
        await screenshot(`${width}-${lang}-${theme}`);
      }
    }
    if (width === 375) ok(await q('new Set(window.__catPaint.frame.glyphs.map(g=>g[2])).size === 12'), 'mobile has three four-row cats');
  }

  // A fresh reduced-motion load must never draw an animated particle frame.
  await media('reduce');
  await cdp.send('Page.navigate', { url }); await sleep(600);
  const initialStatic = await count(); await sleep(350);
  ok(initialStatic > 0 && await count() === initialStatic && (await latest()).rects === 0, 'reduced-motion page load paints static cats only');

  // saveData is emulated at the browser boundary, not through application code.
  const saveDataScript = await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: `
    Object.defineProperty(navigator,'connection',{configurable:true,value:Object.assign(new EventTarget(),{saveData:true})});
  ` });
  await media('no-preference');
  await cdp.send('Page.navigate', { url }); await sleep(650);
  const savingCount = await count(); await sleep(300);
  ok(savingCount > 0 && await count() === savingCount && (await latest()).rects === 0, 'saveData loads static cats without particles');
  await cdp.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: saveDataScript.identifier });

  const noCanvas = await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: `
    const getContext=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(...args) {
      return this.matches('[data-hero-ascii]') ? null : getContext.apply(this,args);
    };
  ` });
  await cdp.send('Page.navigate', { url }); await sleep(650);
  ok(await q('document.querySelector(".hero__fallback").naturalWidth > 0 && document.querySelectorAll(".work__item").length === 11'), 'canvas failure preserves portrait and projects');
  const beforeLang = await q('document.documentElement.dataset.lang');
  await q("document.querySelector('[data-lang-toggle]').click()");
  ok(await q('document.documentElement.dataset.lang') !== beforeLang, 'controls remain available when canvas is unavailable');
  await cdp.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: noCanvas.identifier });

  // No-JS visitors can still see the portrait and every project.
  await cdp.send('Emulation.setScriptExecutionDisabled', { value: true });
  await cdp.send('Page.navigate', { url }); await sleep(350);
  await cdp.send('Emulation.setScriptExecutionDisabled', { value: false });
  ok(await q('[...document.querySelectorAll(".work__item")].length === 11 && [...document.querySelectorAll(".work__item")].every(e=>+getComputedStyle(e).opacity===1)'), 'all 11 projects visible without JavaScript');
  ok(await q('document.querySelector(".hero__fallback").naturalWidth > 0'), 'portrait visible without JavaScript');
  ok(errors.length === 0, `no browser errors/warnings (${errors.length})`);
  errors.forEach(e => console.log(e));
} finally {
  await cdp.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
  await cdp.send('Emulation.setScriptExecutionDisabled', { value: false });
  await media('no-preference');
  cdp.close();
}
console.log(`${results.filter(Boolean).length} passed, ${results.filter(v=>!v).length} failed`);
process.exit(results.every(Boolean) ? 0 : 1);
