import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin = process.env.PLOTTER_ORIGIN || 'http://127.0.0.1:4321';
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH, headless: true,
  ignoreDefaultArgs: ['--hide-scrollbars', '--disable-back-forward-cache'],
  args: ['--disable-features=OverlayScrollbar,FluentOverlayScrollbar'],
});
const controls = [
  '.hc-header__brand', '.hc-header__search', '.hc-header .theme-toggle', '.hc-header summary',
];
const capture = (selectors) => selectors.map(selector => {
  const { x,y,width,height } = document.querySelector(selector).getBoundingClientRect();
  return [x,y,width,height];
});
let transitions = 0, stableFrames = 0;

try {
  // Before hydration, a 65px Menu label (e.g. a wider system fallback)
  // must fit the very same 270px classic-scrollbar rail as the enhanced one.
  const first = await browser.newPage({viewport:{width:270,height:570},javaScriptEnabled:false});
  try {
    await first.goto(origin+'/');
    await first.locator('.hc-header summary').evaluate(el=>{el.style.minInlineSize='65px';});
    assert.ok(await first.evaluate(()=>innerWidth>document.documentElement.clientWidth),'Use a classic scrollbar');
    const before = await first.evaluate(capture,controls);
    assert.ok(before.every(([,y,w,h])=>y===before[0][1]&&w>=44&&h>=44),'Wide fallback Menu must remain on the same SSR row');
    await first.evaluate(()=>document.querySelector('[data-header]').setAttribute('data-enhanced',''));
    assert.deepEqual(await first.evaluate(capture,controls),before,'Hydration must not move any of the four controls');
  } finally { await first.close(); }

  for (const [width,height,touch,scheme] of [
    [270,570,false,'light'], [280,570,false,'light'], [300,220,false,'dark'],
    [320,568,false,'dark'], [390,844,false,'light'], [280,570,true,'dark'], [667,325,true,'light'],
  ]) {
    const page = await browser.newPage({viewport:{width,height},hasTouch:touch,isMobile:touch,colorScheme:scheme});
    page.setDefaultTimeout(6500);
    const name = width + '×' + height + ' ' + (touch?'touch':'classic scrollbar') + ' ' + scheme;
    try {
      await page.addInitScript(selectors => {
        if (window !== window.top) return;
        const state = () => {
          const header = document.querySelector('.hc-header'), bar = document.querySelector('.hc-header__bar');
          if (!header || !bar || !selectors.every(s => document.querySelector(s))) return null;
          const style = getComputedStyle(bar);
          return {
            at:performance.now(), geometry:selectors.map(s => {
              const { x,y,width,height } = document.querySelector(s).getBoundingClientRect();
              return [x,y,width,height];
            }),
            enhanced:header.hasAttribute('data-enhanced'), radius:style.borderRadius,
            backdrop:style.backdropFilter, bg:style.backgroundColor,
          };
        };
        const now = window.__navigationFrames = {ready:null, revealed:null, frames:[], attempted:false};
        let animationFrame;
        const sample = () => {
          const frame = state();
          if (frame) { now.revealed ??= frame; now.frames.push(frame); }
          if (now.frames.length < 12) animationFrame=requestAnimationFrame(sample);
        };
        document.addEventListener('DOMContentLoaded', () => {
          if (!animationFrame) animationFrame=requestAnimationFrame(sample);
        });
        addEventListener('pagereveal', event => {
          now.ready = null;
          now.frames = [];
          now.revealed = state();
          cancelAnimationFrame(animationFrame);
          animationFrame=requestAnimationFrame(sample);
          if (!event.viewTransition) return;
          now.attempted=true;
          event.viewTransition.ready.then(() => {
            const el = document.documentElement;
            const style = selector => getComputedStyle(el, selector);
            now.ready = {
              ...state(),
              previous:style('::view-transition-old(root)').display,
              current:style('::view-transition-new(root)').display,
              main:style('::view-transition-new(site-main)').animationName,
            };
          }, () => {});
        });
      }, controls);
      await page.goto(origin + '/about/');
      await page.locator('[data-header][data-enhanced]').waitFor();
      const detectedGutter = await page.evaluate(() => innerWidth-document.documentElement.clientWidth);
      if (!touch) assert.ok(detectedGutter > 0, name + ' did not run with the classic gutter');
      await page.waitForLoadState('load');
      await page.waitForFunction(() => window.__navigationFrames?.frames.length===12);
      const baseline = await page.evaluate(capture, controls);
      let observed=0;
      assert.ok(baseline.every(([,y,w,h])=>y===baseline[0][1]&&w>=44&&h>=44),name+' controls must share row and ≥44px targets');
      const activate = async selector => {
        const target = page.locator(selector).first();
        if(touch) await target.tap();else await target.click();
      };
      for (const [selector,destination,menu] of [
        ['.hc-header__brand','/',false],
        ['.hc-header__panel a[href="/notes/"]','/notes/',true],
        ['.hc-header__panel a[href="/projects/"]','/projects/',true],
        ['.hc-header__panel a[href="/about/"]','/about/',true],
      ]) {
        if(menu) await activate('.hc-header summary');
        await Promise.all([page.waitForURL(url=>url.pathname===destination,{waitUntil:'commit'}),activate(selector)]);
        const evolved = await page.waitForFunction(() => {
          const a=window.__navigationFrames;
          return a?.frames.length===12&&a;
        },null,{timeout:6500});
        const result = await evolved.jsonValue();
        const label = name+' → '+destination;
        assert.ok(!result.attempted||result.ready,label+' the started native transition must become ready');
        if(result.ready){
          assert.equal(result.ready.previous,'none',label+' no double Frost ring');
          assert.notEqual(result.ready.current,'none',label+' keep incoming header visible');
          assert.equal(result.ready.main,'site-main-enter',label+' main animation remains native');
          observed++;
          transitions++;
        }
        for (const frame of [result.revealed,result.ready,...result.frames].filter(Boolean)) {
          assert.deepEqual(frame.geometry,baseline,label+' first paint cannot wrap or move targets');
          if(result.attempted) assert.equal(frame.radius,'22px',label+' same Frost radius from first paint');
          stableFrames++;
        }
        await page.locator('[data-header][data-enhanced]').waitFor();
      }
      assert.ok(observed>=2,name+' did not observe enough browser-managed transitions: '+observed);
    } finally { await page.close(); }
  }
  for (const [width,touch] of [[270,false],[280,false],[280,true]]) {
    const page=await browser.newPage({viewport:{width,height:570},javaScriptEnabled:false,hasTouch:touch,isMobile:touch});
    try {
      await page.goto(origin+'/');
      const boxes=await page.evaluate(capture,controls);
      assert.ok(boxes.every(([,y,w,h])=>y===boxes[0][1]&&w>=44&&h>=44),'Closed no-JS controls must fit');
      const summary=page.locator('.hc-header summary');
      if(touch) await summary.tap();else await summary.click();
      const notes=page.locator('.hc-header__panel a[href="/notes/"]');
      await notes.waitFor();
      if(touch) await notes.tap();else await notes.click();
      await page.waitForURL(origin+'/notes/');
    } finally { await page.close(); }
  }
  console.log(transitions+' native navigation transitions, '+stableFrames+' stationary first/animation frames, and three native no-JS menu checks passed');
} finally { await browser.close(); }
