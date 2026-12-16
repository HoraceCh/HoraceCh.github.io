
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, headless: true });
const origin = process.env.PLOTTER_ORIGIN || 'http://127.0.0.1:4321';
const state = page => page.evaluate(() => {
  const art = document.querySelector('.plotter-art');
  return { y: scrollY, top: art.getBoundingClientRect().top,
    trace: parseFloat(art.querySelector('[data-trace]').getAttribute('stroke-dasharray') || '1000'),
    pose: art.querySelector('[data-shoulder]').getAttribute('transform') };
});
async function swipe(cdp, page, x, start, end) {
  await cdp.send('Input.dispatchTouchEvent', { type:'touchStart', touchPoints:[{ x, y:start }] });
  for (let i=1; i<=12; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type:'touchMove', touchPoints:[{ x, y:start+(end-start)*i/12 }] });
    await page.waitForTimeout(27);
  }
  await cdp.send('Input.dispatchTouchEvent', { type:'touchEnd', touchPoints:[] });
  await page.waitForTimeout(230);
}
try {
  for (const [width, height] of [[320,480],[360,560],[390,600],[390,844],[740,360],[844,390]]) {
    const context = await browser.newContext({ viewport:{width,height}, isMobile:true, hasTouch:true });
    const page = await context.newPage();
    const cdp = await context.newCDPSession(page);
    await page.goto(origin);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForFunction(() => !document.querySelector('[data-study]').hidden);
    const atStart = await state(page);
    assert.ok(atStart.trace < 120, "the mobile drawing starts near the beginning");
    const x = Math.round(width*.7);
    const bottom = Math.round(height*.80);
    const mid = bottom - Math.min(115, Math.round(height*.22));
    await swipe(cdp,page,x,bottom,mid);
    let drawn = await state(page);
    for(let i=0;i<3 && drawn.trace<=atStart.trace+8;i++){
      await swipe(cdp,page,x,bottom,mid);
      drawn=await state(page);
    }
    assert.ok(drawn.y > atStart.y + 20, 'the touch moved the document');
    assert.ok(drawn.trace > atStart.trace + 8 && drawn.pose !== atStart.pose,
      `${width}x${height}: upward swipe on the display must draw, not just scroll; ${JSON.stringify({atStart,drawn})}`);
    await swipe(cdp,page,x,mid,bottom);
    let reversed = await state(page);
    for(let i=0;i<3 && reversed.trace>=drawn.trace-8;i++){
      await swipe(cdp,page,x,mid,bottom);
      reversed=await state(page);
    }
    assert.ok(reversed.trace < drawn.trace-8, `${width}x${height}: down swipe reverses the drawing`);
    console.log(width,height,[atStart,drawn,reversed].map(s=>[s.y,s.trace]));
    await page.locator('.plotter-cue a').click();
    assert.equal(new URL(page.url()).hash,'#recent-news');
    assert.ok(await page.locator('#recent-news').evaluate(e=>e.getBoundingClientRect().top < innerHeight));
    await context.close();
  }
  const page = await browser.newPage({ viewport:{width:320,height:480}, isMobile:true,hasTouch:true,reducedMotion:'reduce' });
  await page.goto(origin);
  await page.waitForFunction(() => !document.querySelector('[data-study]').hidden);
  const still = await state(page);
  await page.evaluate(()=>window.scrollTo(0,250));
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const after = await state(page);
  assert.equal(still.trace,1000);
  assert.equal(still.trace,after.trace);
  assert.equal(still.pose,after.pose);
  await page.close();
} finally {
  await browser.close();
}
